"use client";
import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

// Sheet (PRD §9): bottom sheet on mobile, right side panel on desktop.
export function Sheet({
  open,
  onClose,
  title,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="Close" className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div
        className={cn(
          "absolute bg-surface shadow-card flex flex-col",
          "inset-x-0 bottom-0 max-h-[88vh] rounded-t-[24px]",
          "md:inset-y-0 md:right-0 md:left-auto md:bottom-auto md:h-full md:max-h-none md:w-[440px] md:rounded-none md:rounded-l-[24px]",
          className,
        )}
      >
        <div className="flex items-center justify-between px-4 pt-3 pb-2 md:px-5 md:pt-5">
          <div className="mx-auto mb-1 h-1.5 w-10 rounded-pill bg-line md:hidden absolute left-1/2 -translate-x-1/2 top-2" />
          <h2 className="h3 mt-2 md:mt-0">{title}</h2>
          <button onClick={onClose} className="tap -mr-2 inline-flex items-center justify-center rounded-pill hover:bg-chip" aria-label="Close">
            <X size={20} />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:px-5 md:pb-6">{children}</div>
      </div>
    </div>
  );
}
