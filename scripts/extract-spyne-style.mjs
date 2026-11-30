// Step 0 (PRD §0): extract Spyne's live design language into docs/spyne-tokens.json.
// Usage: node scripts/extract-spyne-style.mjs
// Screenshots go to docs/reference/ (git-ignored; reference only, never shipped).
//
// NOTE: the PRD says `npx playwright install chromium`. If a Chromium is already
// installed elsewhere (e.g. a CI image), set PLAYWRIGHT_CHROMIUM_PATH to reuse it.
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const PAGES = [
  { name: "home", url: "https://www.spyne.ai/" },
  { name: "conversational-ai", url: "https://www.spyne.ai/conversational-ai" },
];
const WIDTHS = [1440, 390];
const OUT_DIR = path.resolve("docs");
const REF_DIR = path.join(OUT_DIR, "reference");

// Runs in the page. Finds each target element by heuristics and reads computed styles.
function probe() {
  const PROPS = [
    "fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing",
    "color", "backgroundColor", "backgroundImage", "borderRadius",
    "border", "boxShadow", "padding", "textTransform",
  ];
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
  };
  const read = (el) => {
    if (!el) return null;
    const s = getComputedStyle(el);
    const o = { tag: el.tagName.toLowerCase(), text: (el.textContent || "").trim().slice(0, 40) };
    for (const p of PROPS) o[p] = s[p];
    return o;
  };
  const first = (sel, pred = () => true) =>
    [...document.querySelectorAll(sel)].find((el) => visible(el) && pred(el)) || null;

  const ctaRe = /book a demo|get started|request a demo|talk to|try/i;
  const cta = first("a,button", (el) => ctaRe.test(el.textContent || ""));

  // Card: a visible element with radius + (shadow or border) + light background, of card-ish size.
  const card = first("div,article,li", (el) => {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return parseFloat(s.borderRadius) >= 8 && r.width > 200 && r.width < 700 && r.height > 120 &&
      (s.boxShadow !== "none" || s.borderStyle !== "none") && s.backgroundColor !== "rgba(0, 0, 0, 0)";
  });
  // Pill: short text, fully rounded.
  const pill = first("span,div,a,p", (el) => {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return r.height > 16 && r.height < 44 && r.width < 260 &&
      parseFloat(s.borderRadius) >= r.height / 2 - 1 && s.backgroundColor !== "rgba(0, 0, 0, 0)" &&
      (el.textContent || "").trim().length > 1 && (el.textContent || "").trim().length < 30;
  });

  const rootVars = {};
  for (const sheet of [...document.styleSheets]) {
    let rules;
    try { rules = sheet.cssRules; } catch { continue; }
    for (const rule of [...(rules || [])]) {
      if (rule.selectorText && /(^|,)\s*:root\b/.test(rule.selectorText)) {
        for (const name of [...rule.style]) {
          if (name.startsWith("--")) rootVars[name] = rule.style.getPropertyValue(name).trim();
        }
      }
    }
  }
  // Also resolve computed values for anything declared on :root.
  const cs = getComputedStyle(document.documentElement);
  for (const k of Object.keys(rootVars)) rootVars[k] = cs.getPropertyValue(k).trim() || rootVars[k];

  return {
    elements: {
      body: read(document.body),
      h1: read(first("h1")),
      h2: read(first("h2")),
      p: read(first("p", (el) => (el.textContent || "").trim().length > 40)),
      primaryCta: read(cta),
      card: read(card),
      nav: read(first("nav,header")),
      pill: read(pill),
      footer: read(first("footer")),
    },
    rootVars,
  };
}

async function main() {
  await mkdir(REF_DIR, { recursive: true });
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined;
  const browser = await chromium.launch({ executablePath });
  const result = { extractedAt: new Date().toISOString(), pages: {} };
  try {
    for (const pg of PAGES) {
      result.pages[pg.name] = { url: pg.url, viewports: {} };
      for (const width of WIDTHS) {
        const ctx = await browser.newContext({ viewport: { width, height: 900 } });
        const page = await ctx.newPage();
        try {
          await page.goto(pg.url, { waitUntil: "networkidle", timeout: 60_000 });
        } catch {
          await page.goto(pg.url, { waitUntil: "domcontentloaded", timeout: 60_000 });
          await page.waitForTimeout(4000);
        }
        result.pages[pg.name].viewports[width] = await page.evaluate(probe);
        await page.screenshot({ path: path.join(REF_DIR, `${pg.name}-${width}.png`), fullPage: true });
        await ctx.close();
        console.log(`ok  ${pg.name} @ ${width}px`);
      }
    }
  } finally {
    await browser.close();
  }
  await writeFile(path.join(OUT_DIR, "spyne-tokens.json"), JSON.stringify(result, null, 2));
  console.log("wrote docs/spyne-tokens.json");
}

main().catch((err) => {
  console.error("Extraction failed; fall back to PRD §9 tokens.\n", err);
  process.exit(1);
});
