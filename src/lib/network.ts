// Network-level lift from the pooled holdout (PRD §11.7). Sold-unit lift is only honest at network
// scale, so per-rooftop lift is never shown. Simulated, seeded and deterministic.

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface LiftResult {
  rooftops: number;
  contacted: { n: number; bought: number; rate: number };
  holdout: { n: number; bought: number; rate: number };
  diff: number; // contacted − holdout, as a proportion
  ci: [number, number]; // 95% CI of diff (normal approximation)
  significant: boolean;
}

/** Two-proportion difference with a 95% normal-approximation CI. */
export function liftCI(b1: number, n1: number, b2: number, n2: number) {
  const p1 = b1 / n1;
  const p2 = b2 / n2;
  const se = Math.sqrt((p1 * (1 - p1)) / n1 + (p2 * (1 - p2)) / n2);
  const diff = p1 - p2;
  const ci: [number, number] = [diff - 1.96 * se, diff + 1.96 * se];
  return { p1, p2, diff, ci, significant: ci[0] > 0 || ci[1] < 0 };
}

/** Simulated pooled holdout across N rooftops (true rates are assumptions, not results). */
export function simulateNetwork(rooftops = 40, seed = 1123, trueContacted = 0.024, trueHoldout = 0.018): LiftResult {
  const rand = mulberry32(seed);
  let n1 = 0, b1 = 0, n2 = 0, b2 = 0;
  for (let r = 0; r < rooftops; r++) {
    const matched = 70 + Math.floor(rand() * 40); // matched buyers per rooftop per week
    for (let i = 0; i < matched; i++) {
      const holdout = rand() < 0.15;
      const bought = rand() < (holdout ? trueHoldout : trueContacted);
      if (holdout) { n2++; if (bought) b2++; } else { n1++; if (bought) b1++; }
    }
  }
  const s = liftCI(b1, n1, b2, n2);
  return { rooftops, contacted: { n: n1, bought: b1, rate: s.p1 }, holdout: { n: n2, bought: b2, rate: s.p2 }, diff: s.diff, ci: s.ci, significant: s.significant };
}
