import type { ReasonCode } from "./types";

// "Why this buyer" line (PRD §12.4). The template is the deterministic fallback and is digit-free.
const PHRASE: Record<ReasonCode, string> = {
  BODY_MATCH: "the body style they want",
  MAKE_MODEL_MATCH: "the make they shopped",
  BUDGET_FIT: "a price inside their budget",
  BUDGET_NEAR: "a price near their budget",
  YEAR_FIT: "a model year they accept",
  MILES_FIT: "mileage under their limit",
  LEASE_ENDING: "their lease ending soon",
  RECENT_INQUIRY: "their recent shopping",
};

export function explainTemplate(reasons: ReasonCode[]): string {
  const parts = reasons.slice(0, 3).map((r) => PHRASE[r]);
  if (parts.length === 0) return "Fits what this buyer told you they want.";
  const joined = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  return `Fits on ${joined}.`;
}

/** Output rule for any LLM explanation: ≤ 18 words, no digits, no "$". */
export function isSafeExplanation(text: string): boolean {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return words.length > 0 && words.length <= 18 && !/[\d$]/.test(text);
}
