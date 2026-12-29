"use client";
import Link from "next/link";
import { useState } from "react";
import { Button, Tag } from "@/components/ui/primitives";
import { api } from "@/lib/api-client";
import { BROWSER_MODELS, CancelledError, browserModelId, cancelBrowserAi, checkSupport, isDownloaded, loadModel, writeSummary } from "@/lib/browser-ai";
import type { SummaryKind, SummaryOutput } from "@/lib/summaries/service";
import type { SummaryData } from "../widget-data";
import { Empty, Note } from "./shell";

type Local = { state: "idle" } | { state: "busy"; label: string } | { state: "done"; text: string; model: string } | { state: "failed"; message: string; settings?: boolean };

function LocalRewrite({ kind, onText }: { kind: SummaryKind; onText: (l: Local) => void }) {
  const [local, setLocal] = useState<Local>({ state: "idle" });
  const update = (l: Local) => {
    setLocal(l);
    onText(l);
  };

  async function rewrite() {
    update({ state: "busy", label: "Loading the model" });
    try {
      const support = await checkSupport();
      if (!support.ok) return update({ state: "failed", message: support.reason });
      const { preferences } = await api<{ preferences: { local_ai_model: string | null } }>("/api/preferences");
      const model = browserModelId(preferences.local_ai_model);
      if (!(await isDownloaded(model))) return update({ state: "failed", message: "The local model is not downloaded in this browser.", settings: true });
      await loadModel(model, () => {});
      update({ state: "busy", label: "Writing" });
      const { summary } = await api<{ summary: SummaryOutput }>(`/api/summaries?kind=${kind}&mode=deterministic`);
      const text = await writeSummary(summary.text, summary.stats);
      if (!text) return update({ state: "failed", message: "The local model did not write a faithful summary, so its text was discarded. Your computed summary is unchanged." });
      update({ state: "done", text, model: BROWSER_MODELS.find((m) => m.id === model)!.name });
    } catch (err) {
      update(err instanceof CancelledError ? { state: "idle" } : { state: "failed", message: "The local model could not write this summary." });
    }
  }

  if (local.state === "done") return null;
  return (
    <div className="mt-2 font-sans text-sm">
      {local.state === "busy" ? (
        <span className="flex items-center gap-2">
          {local.label}… <Button onClick={cancelBrowserAi}>Cancel</Button>
        </span>
      ) : (
        <Button onClick={() => void rewrite()}>Rewrite on this device</Button>
      )}
      {local.state === "failed" && (
        <Note>
          {local.message}{" "}
          {local.settings && (
            <Link href="/settings#ai" className="underline">
              Download it in Settings
            </Link>
          )}
        </Note>
      )}
    </div>
  );
}

export function SummaryText({ data, kind }: { data: SummaryData; kind: SummaryKind }) {
  const [local, setLocal] = useState<Local>({ state: "idle" });
  if (data.text === null) return <Empty>The summary could not be loaded. Reload the page to try again.</Empty>;
  const own = local.state === "done" ? local : null;
  const label = own ? `on this device: ${own.model}` : data.mode === "cloud" ? (data.provider === "mock" ? "mock provider, not real AI" : `cloud AI model ${data.model}`) : data.mode === "local" ? `your own server: ${data.model}` : "from your numbers, no AI";
  return (
    <>
      <div className="space-y-2">
        {(own?.text ?? data.text)
          .split(/\n+/)
          .filter(Boolean)
          .map((p, i) => (
            <p key={i}>{p}</p>
          ))}
      </div>
      <div className="mt-2">
        <Tag tone={own || data.mode !== "deterministic" ? "info" : "neutral"}>{label}</Tag>
      </div>
      {own && <Note>Reworded by a small model, so check it against the original: {data.text}</Note>}
      {data.requestedMode === "local" && data.mode === "deterministic" ? <LocalRewrite kind={kind} onText={setLocal} /> : data.fallbackReason && <Note>{data.fallbackReason}</Note>}
    </>
  );
}
