"use client";
import { useState } from "react";
import { Button, Spinner } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import type { DiagnosticItem } from "@/lib/diagnostics";

const MARKS: Record<DiagnosticItem["status"], { mark: string; word: string; color: string }> = {
  ok: { mark: "✓", word: "OK", color: "text-forest-ink" },
  warn: { mark: "!", word: "Warning", color: "text-mustard" },
  error: { mark: "✗", word: "Error", color: "text-danger" },
  off: { mark: "–", word: "Off", color: "text-ink-3" },
};

export function ProbeChecklist({ initial }: { initial: DiagnosticItem[] }) {
  const [items, setItems] = useState(initial);
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();

  async function probe() {
    setBusy(true);
    try {
      const res = await api<{ items: DiagnosticItem[] }>("/api/diagnostics?probe=true");
      setItems(res.items);
      toast("Probe finished. See the inference rows.", { tone: "success" });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Probe failed", { tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ul className="divide-y divide-line-soft">
        {items.map((i) => (
          <li key={i.key} className="flex gap-3 py-2">
            <span aria-hidden className={`w-5 shrink-0 text-center font-hand text-2xl font-bold leading-none ${MARKS[i.status].color}`}>
              {MARKS[i.status].mark}
            </span>
            <div className="min-w-0 font-sans text-sm">
              <p className="font-medium">
                {i.label} <span className={`caps ${MARKS[i.status].color}`}>{MARKS[i.status].word}</span>
              </p>
              <p className="break-words text-ink-3">{i.detail}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex items-center gap-3">
        <Button onClick={() => void probe()} disabled={busy}>
          Probe AI provider
        </Button>
        {busy && <Spinner label="Contacting provider" />}
      </div>
    </>
  );
}
