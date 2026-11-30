import Link from "next/link";

// Product wordmark (PRD §0.3): "Baton" + caption. Original mark; no Spyne logo.
// `id` keeps SVG gradient ids unique: mobile and desktop copies are both in the DOM.
export function Wordmark({ id = "bt" }: { id?: string }) {
  return (
    <Link href="/" className="flex items-center gap-2.5 min-h-[44px]" aria-label="Baton home">
      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#4600F2" />
            <stop offset="0.55" stopColor="#8B5CF6" />
            <stop offset="1" stopColor="#EC6AB8" />
          </linearGradient>
        </defs>
        <rect width="28" height="28" rx="9" fill={`url(#${id})`} />
        <path d="M8 20 L20 8" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        <circle cx="20" cy="8" r="2.6" fill="#fff" />
      </svg>
      <span className="flex flex-col leading-none">
        <span className="text-[17px] font-semibold tracking-tight text-ink">Baton</span>
        <span className="text-[10.5px] text-muted mt-0.5">a concept for Spyne Dealer OS</span>
      </span>
    </Link>
  );
}
