import type { BodyType } from "@/lib/types";
import { cn } from "@/lib/cn";

// Studio AI preview stand-in (PRD §13.2): a clean SVG silhouette tinted by the car's colour.
// No scraped or copyrighted images. L11: in-transit units are labelled "Placeholder image".

const BODY: Record<BodyType, { body: string; glass: string }> = {
  sedan: {
    body: "M18 88 L22 70 Q26 62 40 60 L72 58 L96 40 Q102 36 112 36 L150 36 Q160 36 168 42 L188 58 L212 62 Q224 64 224 76 L224 88 Z",
    glass: "M80 58 L100 43 Q104 40 112 40 L128 40 L128 58 Z M134 40 L150 40 Q158 40 164 45 L180 58 L134 58 Z",
  },
  suv: {
    body: "M16 88 L16 64 Q18 56 30 54 L56 52 L70 32 Q74 28 84 28 L178 28 Q188 28 194 36 L206 52 L218 56 Q226 58 226 70 L226 88 Z",
    glass: "M62 52 L74 35 Q77 32 84 32 L124 32 L124 52 Z M130 32 L172 32 Q182 32 187 38 L198 52 L130 52 Z",
  },
  truck: {
    body: "M14 88 L14 62 Q16 56 26 54 L52 52 L64 32 Q68 28 76 28 L120 28 Q126 28 128 34 L130 52 L228 52 L228 88 Z",
    glass: "M58 52 L68 35 Q71 32 77 32 L94 32 L94 52 Z M99 32 L118 32 Q123 32 124 37 L125 52 L99 52 Z",
  },
  coupe: {
    body: "M18 88 L22 72 Q26 64 42 62 L80 58 L108 42 Q114 38 124 38 L150 40 Q160 42 172 52 L210 62 Q224 66 224 78 L224 88 Z",
    glass: "M88 58 L110 45 Q115 42 124 42 L140 43 L140 58 Z M146 43 L150 43 Q158 45 166 52 L172 58 L146 58 Z",
  },
  hatchback: {
    body: "M20 88 L22 70 Q26 62 40 60 L70 58 L92 38 Q98 34 108 34 L168 34 Q176 34 182 42 L196 62 Q214 64 216 76 L216 88 Z",
    glass: "M78 58 L95 41 Q99 38 108 38 L132 38 L132 58 Z M138 38 L166 38 Q173 38 177 44 L186 58 L138 58 Z",
  },
  minivan: {
    body: "M16 88 L16 60 Q18 52 30 50 L60 46 L78 26 Q82 22 92 22 L196 22 Q212 22 216 36 L224 62 Q226 66 226 74 L226 88 Z",
    glass: "M68 46 L82 29 Q85 26 92 26 L128 26 L128 46 Z M134 26 L166 26 L166 46 L134 46 Z M172 26 L196 26 Q208 26 211 36 L214 46 L172 46 Z",
  },
};

export function CarImage({
  body, colorHex, label, alt, variant = "side", className, showLabel = true,
}: {
  body: BodyType; colorHex: string; label?: string; alt: string; variant?: "side" | "flip" | "close"; className?: string; showLabel?: boolean;
}) {
  const shape = BODY[body];
  const transform = variant === "flip" ? "translate(240 0) scale(-1 1)" : variant === "close" ? "translate(-48 -30) scale(1.4)" : undefined;
  const placeholder = label === "Placeholder image";
  return (
    <div className={cn("relative overflow-hidden bg-gradient-to-b from-[#f3eeff] to-[#faf9fd]", className)} role="img" aria-label={`${alt}. ${label ?? "Studio AI preview"}`}>
      <svg viewBox="0 0 240 120" className="h-full w-full" aria-hidden="true">
        <ellipse cx="120" cy="100" rx="98" ry="6" fill="#000" opacity="0.08" />
        <g transform={transform} opacity={placeholder ? 0.45 : 1}>
          <path d={shape.body} fill={colorHex} stroke="rgba(0,0,0,.18)" strokeWidth="1" />
          <path d={shape.glass} fill="#dfe6f2" opacity="0.85" />
          <path d="M30 76 L214 76" stroke="rgba(255,255,255,.25)" strokeWidth="2" />
          {[62, 178].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy="88" r="17" fill="#1d1f24" />
              <circle cx={cx} cy="88" r="8" fill="#c9ccd3" />
            </g>
          ))}
        </g>
      </svg>
      {showLabel && label && (
        <span className={cn("absolute left-2 top-2 rounded-pill px-2 py-0.5 text-[10.5px] font-medium", placeholder ? "bg-warning-soft text-[#b54708]" : "bg-white/85 text-brand")}>
          {label}
        </span>
      )}
    </div>
  );
}
