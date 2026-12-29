"use client";
import { useState } from "react";
import { Button, Tag } from "@/components/ui/primitives";
import type { ProviderConfigStatus } from "@/lib/ai/registry";
import { browserModelId } from "@/lib/browser-ai";
import { LocalAi } from "./local-ai";
import { useSave } from "./use-save";

type Mode = "deterministic" | "local" | "cloud";

function Status({ title, status }: { title: string; status: ProviderConfigStatus }) {
  const off = status.provider === "none";
  return (
    <div className="sheet-2 p-3 font-sans text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{title}</span>
        {off ? <Tag>off</Tag> : status.isMock ? <Tag tone="warn">mock</Tag> : status.configured ? <Tag tone="good">configured</Tag> : <Tag tone="bad">not configured</Tag>}
      </div>
      {!off && (
        <p className="break-all text-ink-2">
          {status.provider} / {status.model}
        </p>
      )}
      {status.isMock && <p className="text-xs text-ink-3">The mock provider does no real inference. Its results are placeholders and are labelled.</p>}
      {status.problem && <p className="text-xs text-danger">{status.problem}</p>}
    </div>
  );
}

export function AiSettings({ vision, summary, mode: initialMode, optIn: initialOptIn, localModel }: { vision: ProviderConfigStatus; summary: ProviderConfigStatus; mode: Mode; optIn: boolean; localModel: string | null }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [optIn, setOptIn] = useState(initialOptIn);
  const [model, setModel] = useState(() => browserModelId(localModel));
  const { save, saving } = useSave();
  const cloudReady = summary.configured;
  const needsOptIn = mode === "cloud" && !optIn;

  const choices: { value: Mode; label: string; detail: string; disabled?: boolean }[] = [
    { value: "deterministic", label: "Deterministic (default)", detail: "Free. Sentences are built from your computed numbers, with no AI." },
    { value: "local", label: "Local AI (experimental)", detail: "Free. Rewrites summaries with a small model in this browser, when you ask for it. Until then you see the deterministic text." },
    { value: "cloud", label: "Cloud AI", detail: "Sends computed statistics, including food and meal names, to the summary provider. Photos are not sent. May cost money.", disabled: !cloudReady && mode !== "cloud" },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-2">
        <Status title="Photo and text estimates" status={vision} />
        <Status title="Cloud summaries" status={summary} />
      </div>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void save("/api/preferences", { summary_mode: mode, cloud_summaries_opt_in: optIn, ...(mode === "local" ? { local_ai_model: model } : {}) }, "Summary settings saved");
        }}
      >
        <fieldset className="space-y-2">
          <legend className="font-hand text-lg font-semibold">Summary mode</legend>
          {choices.map((c) => (
            <label key={c.value} className={`flex gap-2 py-1 font-sans text-sm ${c.disabled ? "opacity-60" : ""}`}>
              <input type="radio" name="summary-mode" className="mt-0.5 h-5 w-5 shrink-0 accent-forest" checked={mode === c.value} disabled={c.disabled} onChange={() => setMode(c.value)} />
              <span>
                <span className="font-medium">{c.label}</span>
                <span className="block text-xs text-ink-3">{c.detail}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <label className="flex min-h-10 items-center gap-2 font-sans text-sm">
          <input type="checkbox" className="h-5 w-5 shrink-0 accent-forest" checked={optIn} disabled={!cloudReady && !optIn} onChange={(e) => setOptIn(e.target.checked)} />
          I opt in to sending computed statistics for cloud summaries
        </label>
        {!cloudReady && (
          <p className="font-sans text-xs text-ink-3">
            Cloud summaries are unavailable. The owner enables them by setting <code>SUMMARY_PROVIDER</code> and that provider&apos;s API key on the server.
          </p>
        )}
        {needsOptIn && <p className="font-sans text-xs text-rust-ink">Without the opt-in, summaries stay deterministic.</p>}
        {mode === "local" && (
          <LocalAi model={model} onModel={setModel} />
        )}
        <Button type="submit" variant="primary" disabled={saving}>
          Save summary settings
        </Button>
      </form>
      <p className="font-sans text-xs text-ink-3">Your spending limits below apply to paid estimates and cloud summaries. When a limit is reached, cloud summaries fall back to deterministic text and new AI estimates are refused.</p>
    </div>
  );
}
