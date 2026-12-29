import "server-only";
import { loadSlice } from "@/lib/analytics/loader";
import { subSliceOf } from "@/lib/analytics/engine-helpers";
import { getSummaryProvider } from "@/lib/ai/registry";
import { SUMMARY_PROMPT_VERSION, SUMMARY_SYSTEM_PROMPT } from "@/lib/ai/prompts";
import { AiProviderError } from "@/lib/ai/types";
import type { NutrientKey } from "@/lib/nutrients/registry";
import type { Db } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import { subLocalDays, weekStartOf } from "@/lib/time";
import { checkInferenceLimits, recordInference } from "@/lib/usage/limits";
import { deterministicSummary, statsForLlm, isUsableSummary, validateNumbers, type SummaryOptions, type SummaryStats } from "./templates";

export type SummaryKind = "daily" | "weekly" | "monthly";
export type SummaryMode = "deterministic" | "local" | "cloud";

export interface SummaryOutput {
  kind: SummaryKind;
  range: { start: string; end: string };
  text: string;
  mode: SummaryMode;
  provider: string;
  model: string;
  stats: SummaryStats;
  cached: boolean;
  /** Set when cloud mode was requested but fell back to deterministic text. */
  fallbackReason: string | null;
  dataRevision: number;
}

export interface SummaryRequest {
  userId: string;
  kind: SummaryKind;
  /** Any date inside the period. */
  date: string;
  today: string;
  mode: SummaryMode;
  options: SummaryOptions;
  timeZone: string;
  dataRevision: number;
}

export function periodFor(kind: SummaryKind, date: string): { start: string; end: string } {
  if (kind === "daily") return { start: date, end: date };
  if (kind === "weekly") {
    const start = weekStartOf(date);
    return { start, end: subLocalDays(start, -6) };
  }
  return { start: `${date.slice(0, 7)}-01`, end: date };
}

/**
 * Summaries are cached per (user, kind, range, data revision, mode, provider,
 * model, prompt version). Editing a meal bumps the revision and invalidates
 * every cached summary automatically.
 */
export async function getSummary(db: Db, admin: Db | null, req: SummaryRequest): Promise<SummaryOutput> {
  const range = periodFor(req.kind, req.date);
  // Local mode uses a self-hosted model (SUMMARY_PROVIDER=ollama or custom on a private host); otherwise it falls back to templates.
  const localProvider = req.mode === "local" ? safeSummaryProvider() : null;
  const localOk = !!localProvider && (localProvider.id === "ollama" || localProvider.id === "custom");
  const mode: SummaryMode = req.mode === "local" ? (localOk ? "local" : "deterministic") : req.mode;
  const provider = mode === "cloud" ? safeSummaryProvider() : mode === "local" ? localProvider : null;
  const providerId = provider ? provider.id : "deterministic";
  const model = provider ? provider.model : "templates";

  const { data: cached } = await db
    .from("cached_summaries")
    .select("content")
    .eq("user_id", req.userId)
    .eq("kind", req.kind)
    .eq("range_start", range.start)
    .eq("range_end", range.end)
    .eq("data_revision", req.dataRevision)
    .eq("mode", mode)
    .eq("provider", providerId)
    .eq("model", model)
    .eq("prompt_version", SUMMARY_PROMPT_VERSION)
    .eq("question_key", "")
    .maybeSingle();
  if (cached?.content) {
    const c = cached.content as unknown as Omit<SummaryOutput, "cached">;
    return { ...c, cached: true };
  }

  const loadStart = subLocalDays(range.start, 45);
  const full = await loadSlice(db, req.userId, loadStart, range.end);
  const slice = subSliceOf(full, range);
  const det = deterministicSummary(req.kind, slice, full, req.options);
  let text = det.text;
  let fallbackReason: string | null = null;
  let usedMode: SummaryMode = "deterministic";

  if (req.mode === "local" && !localOk && slice.meals.length > 0) {
    fallbackReason = "Written from your computed numbers. Local AI runs in this browser when you ask for it.";
  }
  if ((mode === "cloud" || mode === "local") && slice.meals.length > 0) {
    if (!provider) {
      fallbackReason = "No summary provider is configured (SUMMARY_PROVIDER).";
    } else {
      const limits = mode === "local" ? { allowed: true, reason: null } : await checkInferenceLimits(db, req.userId, req.timeZone);
      if (!limits.allowed) {
        fallbackReason = limits.reason;
      } else {
        try {
          const res = await provider.text({
            system: SUMMARY_SYSTEM_PROMPT,
            text: `Computed statistics for the user's ${req.kind} summary (JSON): ${statsForLlm(det.stats)}\n\nWrite the summary.`,
            maxOutputTokens: 400,
          });
          if (res.data && isUsableSummary(res.data, det.stats)) {
            text = res.data;
            usedMode = mode;
          } else {
            fallbackReason = "The generated text did not match the computed statistics, so the deterministic summary is shown instead.";
          }
          if (admin) await recordInference(admin, { userId: req.userId, purpose: "summary", provider: res.provider, model: res.model, status: provider.id === "mock" ? "mock" : "ok", usage: res.usage, latencyMs: res.latencyMs });
        } catch (err) {
          fallbackReason = err instanceof AiProviderError ? err.message : "The summary provider failed.";
          if (admin) await recordInference(admin, { userId: req.userId, purpose: "summary", provider: provider.id, model: provider.model, status: "error", errorCode: err instanceof AiProviderError ? err.code : "unknown" });
        }
      }
    }
  }

  const out: Omit<SummaryOutput, "cached"> = {
    kind: req.kind,
    range,
    text,
    mode: usedMode,
    provider: usedMode === "deterministic" ? "deterministic" : providerId,
    model: usedMode === "deterministic" ? "templates" : model,
    stats: det.stats,
    fallbackReason,
    dataRevision: req.dataRevision,
  };
  // Cache under the requested mode so a failed cloud attempt is not retried on every page load within the same revision.
  await db.from("cached_summaries").upsert(
    {
      user_id: req.userId,
      kind: req.kind,
      range_start: range.start,
      range_end: range.end,
      data_revision: req.dataRevision,
      mode,
      provider: providerId,
      model,
      prompt_version: SUMMARY_PROMPT_VERSION,
      question_key: "",
      content: out as unknown as NonNullable<Json>,
    },
    { onConflict: "user_id,kind,range_start,range_end,data_revision,mode,provider,model,prompt_version,question_key" },
  );
  return { ...out, cached: false };
}

function safeSummaryProvider() {
  try {
    return getSummaryProvider();
  } catch {
    return null;
  }
}

export { validateNumbers };
export type { SummaryStats };
export type SummaryEnabledNutrients = NutrientKey[];
