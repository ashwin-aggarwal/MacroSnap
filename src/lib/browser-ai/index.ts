/**
 * Optional text generation inside the browser (WebGPU, in a web worker).
 * Nothing is downloaded until the user asks for it, and journal statistics
 * never leave the device. The library itself is also loaded on demand.
 */
import type { MLCEngineInterface } from "@mlc-ai/web-llm";
import { isUsableSummary, keepsLoggedDays, type SummaryStats } from "@/lib/summaries/templates";

/** Download sizes measured from the published model files on 2026-12-29. */
export const BROWSER_MODELS = [
  { id: "Qwen2.5-0.5B-Instruct-q4f16_1-MLC", name: "Qwen 2.5, 0.5B (smaller)", downloadMb: 290, memoryMb: 950 },
  { id: "Llama-3.2-1B-Instruct-q4f16_1-MLC", name: "Llama 3.2, 1B (better writing)", downloadMb: 705, memoryMb: 880 },
] as const;
export type BrowserModelId = (typeof BROWSER_MODELS)[number]["id"];

export function browserModelId(value: string | null | undefined): BrowserModelId {
  return BROWSER_MODELS.find((m) => m.id === value)?.id ?? BROWSER_MODELS[0].id;
}

export type Support = { ok: true } | { ok: false; reason: string };

interface GpuNavigator {
  gpu?: { requestAdapter(): Promise<{ features: { has(name: string): boolean } } | null> };
}

export async function checkSupport(): Promise<Support> {
  if (typeof Worker === "undefined") return { ok: false, reason: "This browser does not support web workers." };
  const gpu = (navigator as unknown as GpuNavigator).gpu;
  if (!gpu) return { ok: false, reason: "This browser does not offer WebGPU. Many iPhones and older browsers do not." };
  try {
    const adapter = await gpu.requestAdapter();
    if (!adapter) return { ok: false, reason: "No usable graphics processor was found on this device." };
    if (!adapter.features.has("shader-f16")) return { ok: false, reason: "This device's graphics processor lacks a feature these models need (16-bit shaders)." };
    return { ok: true };
  } catch {
    return { ok: false, reason: "WebGPU could not start on this device." };
  }
}

export class CancelledError extends Error {
  constructor() {
    super("Cancelled");
    this.name = "CancelledError";
  }
}

let worker: Worker | null = null;
let engine: MLCEngineInterface | null = null;
let loadedModel: BrowserModelId | null = null;
let abort: ((e: Error) => void) | null = null;

/** Stops a download or generation at once by ending the worker. */
export function cancelBrowserAi(): void {
  worker?.terminate();
  worker = null;
  engine = null;
  loadedModel = null;
  abort?.(new CancelledError());
  abort = null;
}

/** Terminating a worker leaves its promises pending forever, so race them against cancellation. */
async function cancellable<T>(task: Promise<T>): Promise<T> {
  try {
    return await Promise.race([task, new Promise<never>((_, reject) => (abort = reject))]);
  } finally {
    abort = null;
  }
}

export async function isDownloaded(model: BrowserModelId): Promise<boolean> {
  const { hasModelInCache } = await import("@mlc-ai/web-llm");
  return hasModelInCache(model);
}

export async function removeModel(model: BrowserModelId): Promise<void> {
  cancelBrowserAi();
  const { deleteModelAllInfoInCache } = await import("@mlc-ai/web-llm");
  await deleteModelAllInfoInCache(model);
}

/** Loads the model, downloading it first when needed. */
export async function loadModel(model: BrowserModelId, onProgress: (fraction: number) => void): Promise<void> {
  if (engine && loadedModel === model) return;
  cancelBrowserAi();
  const { CreateWebWorkerMLCEngine } = await import("@mlc-ai/web-llm");
  const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  worker = w;
  const failed = new Promise<never>((_, reject) => {
    w.onerror = () => reject(new Error("The local model could not start in this browser."));
  });
  try {
    engine = await cancellable(Promise.race([CreateWebWorkerMLCEngine(w, model, { initProgressCallback: (p) => onProgress(p.progress) }), failed]));
    loadedModel = model;
  } catch (err) {
    if (worker === w) cancelBrowserAi();
    throw err;
  }
}

/**
 * Rewords the computed summary. These models are too small to write one from raw statistics.
 * Returns null when the result is not a faithful summary.
 */
export async function writeSummary(text: string, stats: SummaryStats): Promise<string | null> {
  if (!engine) throw new Error("The local model is not loaded.");
  const res = await cancellable(
    engine.chat.completions.create({
      messages: [
        { role: "system", content: "You reword short texts in friendly, plain language. Keep every number and food name exactly as written. Add nothing. Reply with the reworded text only." },
        { role: "user", content: `Reword this:\n\n${text}` },
      ],
      temperature: 0.2,
      max_tokens: 220,
    }),
  );
  const reworded = res.choices[0]?.message.content?.trim() ?? "";
  return isUsableSummary(reworded, stats) && keepsLoggedDays(text, reworded) ? reworded : null;
}
