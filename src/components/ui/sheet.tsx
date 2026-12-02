"use client";
import * as React from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

// Sheet (PRD §9): bottom sheet on mobile (drag the handle down to dismiss), side panel on tablet/desktop.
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
  const [dragY, setDragY] = React.useState(0);
  const startY = React.useRef<number | null>(null);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      setDragY(0);
    };
  }, [open, onClose]);

  if (!open) return null;
  const drag = {
    onTouchStart: (e: React.TouchEvent) => { startY.current = e.touches[0]!.clientY; },
    onTouchMove: (e: React.TouchEvent) => { if (startY.current !== null) setDragY(Math.max(0, e.touches[0]!.clientY - startY.current)); },
    onTouchEnd: () => { if (dragY > 110) onClose(); setDragY(0); startY.current = null; },
  };
  // Portal to <body>: an animated (transformed) ancestor would otherwise trap position:fixed inside it.
  return createPortal(
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="Close" className="anim-fade-in absolute inset-0 bg-black/35 backdrop-blur-[2px]" onClick={onClose} />
      <div
        style={dragY ? { transform: `translateY(${dragY}px)`, transition: "none" } : undefined}
        className={cn(
          "anim-sheet-up absolute flex flex-col bg-surface shadow-[0_-12px_40px_rgba(16,24,40,0.18)] transition-transform",
          "inset-x-0 bottom-0 max-h-[90dvh] rounded-t-[28px]",
          "md:inset-y-0 md:right-0 md:left-auto md:bottom-auto md:h-full md:max-h-none md:w-[480px] md:rounded-none md:rounded-l-[28px]",
          className,
        )}
      >
        <div className="relative flex items-center justify-between px-4 pb-2 pt-4 md:px-5 md:pt-5" {...drag}>
          <span className="absolute left-1/2 top-2 h-1.5 w-11 -translate-x-1/2 rounded-pill bg-line md:hidden" aria-hidden="true" />
          <h2 className="h3 mt-1 truncate md:mt-0">{title}</h2>
          <button onClick={onClose} className="tap -mr-2 inline-flex shrink-0 items-center justify-center rounded-pill hover:bg-chip" aria-label="Close">
            <X size={20} />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:px-5 md:pb-6">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
