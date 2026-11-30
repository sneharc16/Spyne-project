import { NextResponse } from "next/server";
import { z } from "zod";
import { classifyReplyServer, llmMode } from "@/lib/server/llm";

export const dynamic = "force-dynamic";

const Body = z.object({ text: z.string().min(1).max(1000) });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid body" }, { status: 400 });
  return NextResponse.json(await classifyReplyServer(parsed.data.text));
}

/** Lets the header show "Demo mode" when no model key is configured. */
export async function GET() {
  return NextResponse.json({ mode: llmMode() });
}
