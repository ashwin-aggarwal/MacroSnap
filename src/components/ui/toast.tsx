"use client";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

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
  const value = useMemo(() => ({ toast }), [toast]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] z-50 flex flex-col items-center gap-2 px-4 sm:bottom-6">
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
