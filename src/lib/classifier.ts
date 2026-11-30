import { detectOptOut, findPaymentTerms } from "./guard";

// Reply classifier (PRD §12.4). Rules run first; STOP and payment rules short-circuit and never reach
// the LLM. With no API key the keyword rules below are the whole classifier ("Demo mode").

export const INTENTS = [
  "interested", "vehicle_question", "price_objection", "payment_question", "trade_in",
  "bought_elsewhere", "wrong_person", "stop", "other",
] as const;
export type Intent = (typeof INTENTS)[number];

const PAYMENT_ASK = /\b(monthly|a month|per month|\/\s?mo\b|payments?|apr|interest rate|financ\w*|down payment|lease (it|this|deal))\b/i;

/** Rules that must never be delegated to a model. */
export function shortCircuit(text: string): Intent | null {
  if (detectOptOut(text)) return "stop";
  if (PAYMENT_ASK.test(text) || findPaymentTerms(text)) return "payment_question";
  return null;
}

const RULES: [Intent, RegExp][] = [
  ["trade_in", /\btrade[\s-]?in\b|\btrade (my|in)\b|what('?s| is) my (car|truck) worth/i],
  ["bought_elsewhere", /\b(already )?(bought|purchased|got) (one|a car|a truck|something)\b|\bwent with\b|\bno longer (looking|in the market)\b/i],
  ["wrong_person", /\bwrong (number|person)\b|\bwho is this\b|\bnot (me|my name)\b/i],
  ["price_objection", /\btoo (high|much|expensive)\b|\bbest price\b|\bdiscount\b|\bcome down\b|\bcheaper\b|\bnegotiat\w*|\bdo (any )?better\b|\blower (the )?price\b/i],
  ["interested", /\btest drive\b|\bcome (in|see|by)\b|\bsee it\b|\bstill available\b|\bstill have\b|\bschedule\b|\bappointment\b|\bwhen can\b|\b(saturday|sunday|monday|tuesday|wednesday|thursday|friday|tomorrow|today)\b/i],
  ["vehicle_question", /\b(miles?|mileage|accidents?|owners?|service|records?|carfax|history|features?|leather|awd|4x4|tow|warranty|color|seats?|trim)\b/i],
  ["interested", /\b(yes|yeah|interested|sounds good|love (it|to)|i'?m in)\b/i],
];

export function classifyByRules(text: string): Intent {
  const s = shortCircuit(text);
  if (s) return s;
  for (const [intent, re] of RULES) if (re.test(text)) return intent;
  return "other";
}

/** Client helper: rules first, then the server route (LLM when configured, rules otherwise). */
export async function classifyReply(text: string): Promise<{ intent: Intent; source: "rules" | "llm" }> {
  const s = shortCircuit(text);
  if (s) return { intent: s, source: "rules" };
  try {
    const res = await fetch("/api/classify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
    if (res.ok) {
      const j = (await res.json()) as { intent: Intent; source: "rules" | "llm" };
      if ((INTENTS as readonly string[]).includes(j.intent)) return j;
    }
  } catch {
    /* offline: fall through */
  }
  return { intent: classifyByRules(text), source: "rules" };
}
