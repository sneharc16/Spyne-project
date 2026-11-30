import { Hammer } from "lucide-react";

export function EmptyState({ title, body }: { title: string; body?: string }) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      <span className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-pill bg-brand-soft text-brand">
        <Hammer size={20} aria-hidden="true" />
      </span>
      <h2 className="h3">{title}</h2>
      {body && <p className="mt-1.5 max-w-[420px] text-muted">{body}</p>}
    </div>
  );
}
