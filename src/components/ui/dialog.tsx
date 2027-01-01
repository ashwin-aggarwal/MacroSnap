"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";

/** Accessible modal built on the native <dialog>. With `holdsWork`, a stray click outside does not throw away what was typed. */
export function Dialog({ open, onClose, title, children, wide = false, holdsWork = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean; holdsWork?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // Closing by removal does not give the keyboard its place back, so do it here.
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement;
    return () => {
      setTimeout(() => {
        if (document.activeElement === document.body && before instanceof HTMLElement && before.isConnected) before.focus();
      });
    };
  }, [open]);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current && !holdsWork) onClose();
      }}
      className={`sheet m-auto w-[calc(100vw-2rem)] ${wide ? "max-w-3xl" : "max-w-lg"} scroll-pb-24 p-0 text-ink backdrop:bg-ink/40`}
    >
      <div className="p-4 sm:p-5">
        <div className="mb-3 flex items-start justify-between gap-4">
          <h2 id={titleId} className="min-w-0 font-hand text-xl font-semibold [overflow-wrap:anywhere]">{title}</h2>
          <button type="button" className="btn btn-ghost min-h-11 min-w-11 shrink-0 !text-xl" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
