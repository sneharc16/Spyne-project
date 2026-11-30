"use client";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";

/** "Demo mode" when no model key is configured: every LLM call uses its deterministic fallback (PRD §12.4). */
export function DemoModeBadge() {
  const [mode, setMode] = useState<"live" | "demo" | null>(null);
  useEffect(() => {
    fetch("/api/classify").then((r) => r.json()).then((j: { mode: "live" | "demo" }) => setMode(j.mode)).catch(() => setMode("demo"));
  }, []);
  if (!mode) return null;
  return mode === "demo"
    ? <Badge tone="warning" title="No AI key configured: deterministic fallbacks are used for every AI call.">Demo mode</Badge>
    : <Badge tone="success" title="AI explanations and reply classification are live.">AI live</Badge>;
}
