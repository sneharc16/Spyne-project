import { NextResponse } from "next/server";
import { z } from "zod";
import { explainMatch } from "@/lib/server/llm";

const Body = z.object({
  reasons: z.array(z.enum(["BODY_MATCH", "MAKE_MODEL_MATCH", "BUDGET_FIT", "BUDGET_NEAR", "YEAR_FIT", "MILES_FIT", "LEASE_ENDING", "RECENT_INQUIRY"])).max(8),
  // Digit-free summary only (e.g. "Toyota RAV4 XLE, SUV"): numbers never go to the model.
  unitSummary: z.string().max(120).refine((s) => !/[\d$]/.test(s)),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid body" }, { status: 400 });
  return NextResponse.json(await explainMatch(parsed.data.reasons, parsed.data.unitSummary));
}
