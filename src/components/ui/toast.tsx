"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

export interface ToastAction {
  label: string;
  onClick: () => void | Promise<void>;
}

interface Toast {
  id: number;
  message: string;
  tone: "info" | "success" | "error";
  action?: ToastAction;
}

interface ToastContextValue {
  toast: (message: string, opts?: { tone?: Toast["tone"]; action?: ToastAction; durationMs?: number }) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const counter = useRef(0);
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback<ToastContextValue["toast"]>(
    (message, opts) => {
      const id = ++counter.current;
      setToasts((t) => [...t.slice(-3), { id, message, tone: opts?.tone ?? "info", action: opts?.action }]);
      window.setTimeout(() => dismiss(id), opts?.durationMs ?? (opts?.action ? 8000 : 4000));
    },
    [dismiss],
  );
  // Shown again for each message, so it sits above a dialog that opened in the meantime.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el?.showPopover) return;
    if (el.matches(":popover-open")) el.hidePopover();
    if (toasts.length) el.showPopover();
  }, [toasts]);
  const value = useMemo(() => ({ toast }), [toast]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div ref={box} popover="manual" aria-live="polite" className="toasts pointer-events-none fixed inset-x-0 top-auto m-0 w-full max-w-none border-0 bg-transparent p-0 text-ink bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] z-50 flex-col items-center gap-2 px-4 sm:bottom-6">
        {toasts.map((t) => (
          <div key={t.id} role="status" className={`pointer-events-auto sheet flex max-w-md items-center gap-3 px-3 py-2 font-sans text-sm ${t.tone === "error" ? "border-danger text-danger" : t.tone === "success" ? "border-forest" : ""}`}>
            <span>{t.message}</span>
            {t.action && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={async () => {
                  await t.action?.onClick();
                  dismiss(t.id);
                }}
              >
                {t.action.label}
              </button>
            )}
            <button type="button" aria-label="Dismiss" className="btn btn-ghost btn-sm" onClick={() => dismiss(t.id)}>
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}
