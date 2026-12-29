"use client";
import { useEffect, useState } from "react";
import { Button, Label, Select } from "@/components/ui/primitives";
import { BROWSER_MODELS, CancelledError, cancelBrowserAi, checkSupport, isDownloaded, loadModel, removeModel, type BrowserModelId, type Support } from "@/lib/browser-ai";

/** Opt-in download and management of the in-browser model. */
export function LocalAi({ model, onModel }: { model: BrowserModelId; onModel: (m: BrowserModelId) => void }) {
  const [support, setSupport] = useState<Support | null>(null);
  const [downloaded, setDownloaded] = useState<boolean | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const info = BROWSER_MODELS.find((m) => m.id === model)!;

  useEffect(() => {
    let live = true;
    void checkSupport().then(async (s) => {
      if (!live) return;
      setSupport(s);
      const has = s.ok ? await isDownloaded(model).catch(() => false) : false;
      if (live) setDownloaded(has);
    });
    return () => {
      live = false;
    };
  }, [model]);

  async function download() {
    setError(null);
    setProgress(0);
    try {
      await loadModel(model, setProgress);
      setDownloaded(true);
    } catch (err) {
      if (!(err instanceof CancelledError)) setError("The model could not be downloaded or started. Your summaries keep working without it.");
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className="sheet-2 space-y-3 p-3 font-sans text-sm" data-testid="local-ai">
      <p>
        A small AI model can rewrite summaries inside this browser. It is free and your statistics stay on this device. It only works while the page is open, and each browser needs its own download.
      </p>
      {support === null && <p className="text-ink-3">Checking this device…</p>}
      {support && !support.ok && (
        <p className="text-rust-ink" data-testid="local-ai-unsupported">
          Not available here. {support.reason} Summaries stay deterministic.
        </p>
      )}
      {support?.ok && (
        <>
          <Label>
            Model
            <Select value={model} disabled={progress !== null} onChange={(e) => onModel(e.target.value as BrowserModelId)}>
              {BROWSER_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}, {m.downloadMb} MB download
                </option>
              ))}
            </Select>
          </Label>
          <p className="text-xs text-ink-3">Needs about {(info.memoryMb / 1000).toFixed(1)} GB of graphics memory. The files come from Hugging Face.</p>
          {progress !== null ? (
            <div className="space-y-2">
              <progress className="w-full accent-forest" max={1} value={progress} aria-label="Model download progress" />
              <div className="flex items-center justify-between">
                <span className="tabular">{Math.round(progress * 100)}%</span>
                <Button onClick={cancelBrowserAi}>Cancel</Button>
              </div>
            </div>
          ) : downloaded ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>Downloaded and ready. Use “Rewrite on this device” under a summary.</span>
              <Button
                variant="danger"
                onClick={async () => {
                  await removeModel(model).catch(() => setError("The model could not be removed."));
                  setDownloaded(await isDownloaded(model).catch(() => false));
                }}
              >
                Remove download
              </Button>
            </div>
          ) : (
            <Button onClick={() => void download()} disabled={downloaded === null}>
              Download {info.downloadMb} MB
            </Button>
          )}
        </>
      )}
      {error && <p className="text-danger">{error}</p>}
    </div>
  );
}
