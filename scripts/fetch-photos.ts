// Fetches real, openly licensed car photos from Wikimedia Commons (Redesign R1).
// Usage: npm run photos            (fetch + write public/cars and src/data/photos.ts)
//        npm run photos -- --sheet (also write a contact sheet for human review)
//
// Only CC0 / public domain / CC BY / CC BY-SA images are used (no NC, no ND). Every photo keeps its
// author, license and source link, which the UI shows. These are representative photos of each MODEL,
// not of the exact VIN, and the UI says so (L11 honest media).

import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const UA = "BatonPrototype/1.0 (car demo image fetcher)";
const API = "https://commons.wikimedia.org/w/api.php";

// Model → model-year range to match (the generation shown in the app).
export const MODELS: [string, string, number, number][] = [
  ["BMW", "X3", 2018, 2021], ["Chevrolet", "Equinox", 2018, 2021], ["Chevrolet", "Silverado 1500", 2019, 2022], ["Chevrolet", "Tahoe", 2021, 2023],
  ["Chrysler", "Pacifica", 2017, 2020], ["Ford", "Bronco Sport", 2021, 2023], ["Ford", "Escape", 2020, 2022], ["Ford", "Explorer", 2020, 2022],
  ["Ford", "F-150", 2018, 2022], ["Ford", "Maverick", 2022, 2024], ["GMC", "Sierra 1500", 2019, 2022], ["Honda", "Accord", 2018, 2022],
  ["Honda", "CR-V", 2017, 2022], ["Honda", "Civic", 2022, 2024], ["Honda", "Pilot", 2019, 2022], ["Hyundai", "Elantra", 2021, 2023],
  ["Hyundai", "Kona", 2018, 2021], ["Hyundai", "Santa Fe", 2019, 2023], ["Hyundai", "Tucson", 2022, 2024], ["Jeep", "Grand Cherokee", 2014, 2021],
  ["Jeep", "Wrangler", 2018, 2023], ["Kia", "Forte", 2019, 2022], ["Kia", "Sorento", 2021, 2023], ["Kia", "Sportage", 2020, 2023],
  ["Kia", "Telluride", 2020, 2023], ["Mazda", "CX-30", 2020, 2023], ["Mazda", "CX-5", 2017, 2023], ["Mini", "Cooper", 2014, 2020],
  ["Nissan", "370Z", 2013, 2020], ["Nissan", "Altima", 2019, 2022], ["Nissan", "Rogue", 2021, 2023], ["Ram", "1500", 2019, 2022],
  ["Subaru", "Crosstrek", 2021, 2023], ["Subaru", "Forester", 2019, 2021], ["Subaru", "Outback", 2018, 2021], ["Tesla", "Model 3", 2018, 2022],
  ["Tesla", "Model Y", 2020, 2023], ["Toyota", "4Runner", 2014, 2023], ["Toyota", "Camry", 2018, 2023], ["Toyota", "Highlander", 2020, 2023],
  ["Toyota", "Prius", 2016, 2022], ["Toyota", "RAV4", 2019, 2023], ["Toyota", "Tacoma", 2016, 2023],
];

const ALLOWED_LICENSE = /^(CC0|Public domain|PD.*|CC BY(-SA)? \d\.\d.*|CC BY(-SA)? \d\.\d)$/i;
// Whole words only: a bare "toy" used to reject every "Toyota".
const REJECT = /\b(engine|interior|dashboard|dash|cockpit|seats?|trunk|boot|wheels?|tires?|tyres?|badge|emblem|logo|crash|wreck|accident|police|taxi|cab|medallion|rally|race|racing|nascar|concept|prototype|museum|show|salon|expo|iaa|nyias|laias|siam|messe|fascia|giro|tc-p|first gen|second gen|1st gen|2nd gen|3rd gen|ambulance|fire|military|modified|tuned|lifted|drift|parade|toy|diecast|scale|lego|camo|camouflage|factory|assembly|interieur|innenraum|motor|gearbox|key|screen|display|night)\b|production line/i;
// Performance / special trims misrepresent an ordinary used car of the model.
const SPECIAL_TRIM = /(type[ _-]?r\b|elantra n\b|\bn line\b|x3 m\b|m competition|raptor|trd pro|\btrx\b|\bsrt\b|trackhawk|shelby|nismo|diplomatic)/i;
const HTML = /<[^>]+>/g;

interface Candidate { title: string; width: number; height: number; thumb: string; thumbW: number; thumbH: number; license: string; licenseUrl: string; author: string; source: string; score: number }

/** Polite GET: Wikimedia rate-limits bursts, so back off on 429/503 (honouring Retry-After). */
async function politeFetch(url: string): Promise<Response> {
  for (let attempt = 0; attempt < 6; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, { headers: { "User-Agent": UA } });
    } catch (e) {
      // Dropped connections (ECONNRESET etc.) happen on long runs: back off and retry.
      const wait = 5000 * 2 ** attempt;
      console.warn(`  network error (${(e as Error).message}), retrying in ${Math.round(wait / 1000)}s`);
      await sleep(wait);
      continue;
    }
    if (res.status !== 429 && res.status !== 503) return res;
    const wait = Number(res.headers.get("retry-after")) * 1000 || 5000 * 2 ** attempt;
    console.warn(`  ${res.status}, waiting ${Math.round(wait / 1000)}s`);
    await sleep(wait);
  }
  throw new Error(`gave up after retries: ${url}`);
}

async function search(q: string): Promise<Candidate[]> {
  const url = `${API}?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=40&gsrsearch=${encodeURIComponent(q)}&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1600`;
  const res = await politeFetch(url);
  if (!res.ok) throw new Error(`search ${res.status}`);
  const data = (await res.json()) as { query?: { pages: Record<string, { title: string; imageinfo?: Record<string, unknown>[] }> } };
  const out: Candidate[] = [];
  for (const p of Object.values(data.query?.pages ?? {})) {
    const ii = p.imageinfo?.[0] as Record<string, any> | undefined;
    if (!ii || !/jpeg|png/.test(ii.mime)) continue;
    const m = ii.extmetadata ?? {};
    const license = String(m.LicenseShortName?.value ?? "").trim();
    if (!ALLOWED_LICENSE.test(license) || /NC|ND/.test(license)) continue;
    out.push({
      // Thumbnails (thumb.wikimedia.org) at ~1600px: originals are heavily rate-limited for downloads.
      title: p.title.replace(/^File:/, ""), width: ii.width, height: ii.height, thumb: ii.thumburl, thumbW: ii.thumbwidth, thumbH: ii.thumbheight,
      license, licenseUrl: String(m.LicenseUrl?.value ?? ""), source: ii.descriptionurl,
      author: String(m.Artist?.value ?? "").replace(HTML, "").replace(/\s+/g, " ").trim() || "Wikimedia Commons contributor", score: 0,
    });
  }
  return out;
}

function score(c: Candidate, make: string, model: string, y0: number, y1: number): number {
  const t = c.title;
  const ratio = c.width / c.height;
  if (REJECT.test(t) || SPECIAL_TRIM.test(t) || ratio < 1.25 || ratio > 2.4 || c.width < 1600 || c.width > 8000) return -99;
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!norm(t).includes(norm(model))) return -99;
  let s = 0;
  // Model year: a year at the start of the title ("2021 Toyota RAV4 ..."). Dates such as "04-13-2021" or
  // "3.7.22" are when the photo was taken, not the model year, so they're stripped before looking.
  const undated = t.replace(/\b\d{1,2}[-./]\d{1,2}[-./](19|20)?\d{2}\b/g, " ").replace(/\b(19|20)\d{2}[-./]\d{1,2}[-./]\d{1,2}\b/g, " ");
  const lead = undated.match(/^\s*((?:19|20)\d{2})\b/);
  const years = lead ? [Number(lead[1])] : (undated.match(/\b(19|20)\d{2}\b/g) ?? []).map(Number);
  // Every photo must state a model year inside the generation the app shows (no slack): undated or
  // out-of-range shots kept slipping in as the wrong generation (2024 Santa Fe, first-gen Pilot).
  if (years.length === 0 || years.some((y) => y < y0 || y > y1)) return -99;
  if (years.some((y) => y >= y0 - 1 && y <= y1 + 1)) s += 4;
  if (years.length && years.every((y) => y < y0 - 2 || y > y1 + 2)) s -= 8;
  if (years.length === 0) s -= 2; // unknown year: usable, but ranked below dated shots
  if (/front|vorne|avant|\bfl\b|left front|front left|front right|3\/4/i.test(t)) s += 3;
  if (/rear|hinten|arrière|heck/i.test(t)) s += 1;
  if (norm(t).includes(norm(make))) s += 1;
  if (c.width >= 3000) s += 1;
  if (/mercurysable|mariordo|vauxford|eurovisionnim|damian|kevauto|rudolf stricker|mr\.choppers|michael gil/i.test(c.author)) s += 2;
  return s;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface PhotoMeta { src: string; width: number; height: number; blur: string; author: string; license: string; licenseUrl: string; sourceUrl: string; title: string }

async function main() {
  const overridesPath = path.join(ROOT, "scripts/photo-overrides.json");
  const overrides: { exclude: string[]; prefer: Record<string, string[]>; queries?: Record<string, string[]> } = existsSync(overridesPath)
    ? JSON.parse(readFileSync(overridesPath, "utf8")) : { exclude: [], prefer: {} };
  const result: Record<string, PhotoMeta[]> = {};
  for (const [make, model, y0, y1] of MODELS) {
    const key = `${make}|${model}`;
    const mid = Math.round((y0 + y1) / 2);
    // Resumable: each model's metadata is saved as soon as it's done; reruns skip finished models.
    const metaPath = path.join(ROOT, "public/cars", slug(key), "meta.json");
    if (existsSync(metaPath) && !process.argv.includes("--force")) {
      result[key] = JSON.parse(readFileSync(metaPath, "utf8")) as PhotoMeta[];
      console.log(`${key.padEnd(26)} cached · ${result[key]!.length}`);
      continue;
    }
    const seen = new Map<string, Candidate>();
    // Extra, human-chosen queries come first for models where the generic search finds little.
    const extra = (overrides.queries?.[key] ?? []).map((q) => `${q} filetype:bitmap`);
    for (const q of [...extra, `"${make} ${model}" ${mid} filetype:bitmap`, `"${make} ${model}" filetype:bitmap`]) {
      for (const c of await search(q)) if (!seen.has(c.title)) seen.set(c.title, c);
      await sleep(1500);
    }
    const preferred = overrides.prefer[key] ?? [];
    const ranked = [...seen.values()]
      .filter((c) => !overrides.exclude.includes(c.title))
      .map((c) => ({ ...c, score: preferred.includes(c.title) ? 100 - preferred.indexOf(c.title) : score(c, make, model, y0, y1) }))
      .filter((c) => c.score > 0)
      .sort((a, b) => b.score - a.score);
    // Cover: best front-ish shot. Second: the best remaining shot from a different file (often rear/side).
    const picks = ranked.slice(0, 2);
    const dir = path.join(ROOT, "public/cars", slug(key));
    mkdirSync(dir, { recursive: true });
    result[key] = [];
    for (const [i, c] of picks.entries()) {
      const res = await politeFetch(c.thumb);
      if (!res.ok) throw new Error(`download ${res.status} ${c.title}`);
      const buf = Buffer.from(await res.arrayBuffer());
      const img = sharp(buf).rotate().resize({ width: 1600, withoutEnlargement: true });
      const out = await img.webp({ quality: 72 }).toBuffer({ resolveWithObject: true });
      writeFileSync(path.join(dir, `${i + 1}.webp`), out.data);
      const blur = await sharp(buf).resize({ width: 20 }).webp({ quality: 40 }).toBuffer();
      result[key]!.push({
        src: `/cars/${slug(key)}/${i + 1}.webp`, width: out.info.width, height: out.info.height,
        blur: `data:image/webp;base64,${blur.toString("base64")}`,
        author: c.author.slice(0, 80), license: c.license, licenseUrl: c.licenseUrl, sourceUrl: c.source, title: c.title,
      });
      await sleep(1000);
    }
    writeFileSync(metaPath, JSON.stringify(result[key], null, 2));
    console.log(`${key.padEnd(26)} ${picks.length} · ${picks.map((p) => `[${p.score}] ${p.title.slice(0, 60)}`).join("  ||  ") || "NONE"}`);
  }

  writeFileSync(
    path.join(ROOT, "src/data/photos.ts"),
    `// GENERATED by scripts/fetch-photos.ts (npm run photos). Do not edit by hand.
// Real photographs from Wikimedia Commons under open licenses (CC0 / PD / CC BY / CC BY-SA).
// Representative photos of each model, not of the exact vehicle; the UI labels them that way.

export interface CarPhoto { src: string; width: number; height: number; blur: string; author: string; license: string; licenseUrl: string; sourceUrl: string; title: string }

export const PHOTOS: Record<string, CarPhoto[]> = ${JSON.stringify(result, null, 2)};
`,
  );
  const credits = Object.entries(result).flatMap(([k, ps]) => ps.map((p) => `| ${k.replace("|", " ")} | [${p.title}](${p.sourceUrl}) | ${p.author} | ${p.licenseUrl ? `[${p.license}](${p.licenseUrl})` : p.license} |`));
  writeFileSync(path.join(ROOT, "public/cars/CREDITS.md"), `# Car photo credits\n\nAll photos are from Wikimedia Commons, resized and converted to WebP. They are representative photos of each model, not of a specific vehicle in the demo.\n\n| Model | Source file | Author | License |\n|---|---|---|---|\n${credits.join("\n")}\n`);

  if (process.argv.includes("--sheet")) {
    const cells = Object.entries(result).map(([k, ps]) => `<div><b>${k}</b><br>${ps.map((p) => `<img src="${ROOT}/public${p.src}" title="${p.title}"><small>${p.title}</small>`).join("")}</div>`);
    writeFileSync(process.env.SHEET_OUT ?? path.join(ROOT, "photo-sheet.html"), `<html><body style="font:12px sans-serif;display:grid;grid-template-columns:repeat(4,1fr);gap:8px">${cells.join("")}<style>img{width:100%;display:block}small{display:block;color:#666}</style></body></html>`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
