import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { INTENTS, classifyByRules, type Intent } from "../classifier";
import { explainTemplate, isSafeExplanation } from "../explain";
import type { ReasonCode } from "../types";

// The only two LLM calls in Baton (PRD §12.4). Both are optional: with no key the deterministic
// fallbacks run and the header shows "Demo mode". Prices, payments and rankings never come from here.
//
// NOTE: the PRD names the Vercel AI SDK. Calls go through the official Anthropic SDK instead,
// which is the supported way to call Claude; AI_PROVIDER still selects the provider, and another
// provider can be added behind the same two functions without touching callers.
// Model: the PRD asks for "any cheap fast model", so the default is Claude Haiku 5.5 at low effort.

const MODEL = process.env.AI_MODEL || "claude-haiku-5-5";

function client(): Anthropic | null {
  const provider = (process.env.AI_PROVIDER || "anthropic").toLowerCase();
  if (provider !== "anthropic") return null;
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) return null;
  return new Anthropic({ timeout: 8_000, maxRetries: 1 });
}

export function llmMode(): "live" | "demo" {
  return client() ? "live" : "demo";
}

function textOf(r: Anthropic.Message): string | null {
  if (r.stop_reason === "refusal") return null;
  const b = r.content.find((x): x is Anthropic.TextBlock => x.type === "text");
  return b?.text.trim() ?? null;
}

const ExplainOut = z.string().trim().refine(isSafeExplanation, "must be ≤18 words with no digits or $");

export async function explainMatch(reasons: ReasonCode[], unitSummaryWithoutNumbers: string): Promise<{ text: string; source: "llm" | "template" }> {
  const fallback = { text: explainTemplate(reasons), source: "template" as const };
  const c = client();
  if (!c) return fallback;
  try {
    const r = await c.messages.create({
      model: MODEL,
      max_tokens: 256,
      output_config: { effort: "low" },
      system:
        "You write one plain-English sentence for a car dealership's BDC rep explaining why a past customer fits a specific used car. At most 18 words. Never write digits, prices, payments, the $ sign or spelled-out amounts. Use only the reasons given. Reply with the sentence only.",
      messages: [{ role: "user", content: `Car: ${unitSummaryWithoutNumbers}\nMatch reasons: ${reasons.join(", ")}` }],
    });
    const parsed = ExplainOut.safeParse(textOf(r) ?? "");
    return parsed.success ? { text: parsed.data, source: "llm" } : fallback;
  } catch {
    return fallback;
  }
}

const IntentOut = z.enum(INTENTS);

export async function classifyReplyServer(text: string): Promise<{ intent: Intent; source: "llm" | "rules" }> {
  const rules = classifyByRules(text);
  // Rules first: STOP and payment never reach the model.
  if (rules === "stop" || rules === "payment_question") return { intent: rules, source: "rules" };
  const c = client();
  if (!c) return { intent: rules, source: "rules" };
  try {
    const r = await c.messages.create({
      model: MODEL,
      max_tokens: 256,
      output_config: {
        effort: "low",
        format: {
          type: "json_schema",
          schema: { type: "object", properties: { intent: { type: "string", enum: [...INTENTS] } }, required: ["intent"], additionalProperties: false },
        },
      },
      system: "Classify a car shopper's text reply to a dealership into exactly one intent.",
      messages: [{ role: "user", content: text.slice(0, 1000) }],
    });
    const raw = textOf(r);
    const parsed = raw ? IntentOut.safeParse((JSON.parse(raw) as { intent?: unknown }).intent) : null;
    return parsed?.success ? { intent: parsed.data, source: "llm" } : { intent: rules, source: "rules" };
  } catch {
    return { intent: rules, source: "rules" };
  }
}
