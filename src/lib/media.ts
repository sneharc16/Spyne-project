import type { MediaQuality, Unit } from "./types";
import { MEDIA } from "./policy";

// Studio reshoot flag (Build 2, docs/extensions.md §2C). Advice next to the decision, never a change to it:
// the lift from a reshoot is an estimate, not a measured number.

export function mediaScore(m: MediaQuality): number {
  return Math.round(Math.min(m.photoCount / MEDIA.targetPhotos, 1) * 40 + (m.hasInterior ? 20 : 0) + (m.has360 ? 15 : 0) + (m.consistentBackground ? 25 : 0));
}

export function mediaGaps(m: MediaQuality): string[] {
  const g: string[] = [];
  if (m.photoCount < MEDIA.targetPhotos) g.push(`${m.photoCount} of ${MEDIA.targetPhotos} photos`);
  if (!m.hasInterior) g.push("no interior shots");
  if (!m.has360) g.push("no 360° spin");
  if (!m.consistentBackground) g.push("mixed backgrounds");
  return g;
}

/** Median 7-day VDP views per body type across available units (the segment benchmark). */
export function segmentViews(units: Unit[]): Map<Unit["body"], number> {
  const by = new Map<Unit["body"], number[]>();
  for (const u of units) if (u.status === "available" && u.vdpViews7d !== undefined) by.set(u.body, [...(by.get(u.body) ?? []), u.vdpViews7d]);
  const out = new Map<Unit["body"], number>();
  for (const [b, xs] of by) {
    const s = [...xs].sort((a, c) => a - c);
    out.set(b, s[Math.floor(s.length / 2)]!);
  }
  return out;
}

export interface ReshootAdvice {
  score: number;
  gaps: string[];
  views: number;
  segmentMedian: number;
  reasons: string[]; // why the response looks weak
}

export function reshootAdvice(args: {
  unit: Unit; days: number; nextCutInDays: number | null; contacted: number; engaged: number; segmentMedian: number | undefined;
}): ReshootAdvice | null {
  const { unit, days, nextCutInDays, contacted, engaged, segmentMedian } = args;
  const m = unit.mediaQuality;
  if (!m || unit.status !== "available" || days < 30 || unit.reshootRequestedAt) return null;
  const score = mediaScore(m);
  if (score >= MEDIA.reshootBelow) return null;
  if (nextCutInDays === null || nextCutInDays > MEDIA.cutWithinDays) return null;
  const reasons: string[] = [];
  const views = unit.vdpViews7d ?? 0;
  if (segmentMedian !== undefined && views < segmentMedian) reasons.push(`${views} listing views this week vs ${segmentMedian} for similar ${unit.body === "suv" ? "SUVs" : `${unit.body}s`}`);
  if (contacted >= MEDIA.contactedWithoutReply && engaged === 0) reasons.push(`${contacted} buyers contacted, none replied`);
  if (reasons.length === 0) return null;
  return { score, gaps: mediaGaps(m), views, segmentMedian: segmentMedian ?? 0, reasons };
}
