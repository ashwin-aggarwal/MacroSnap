import "server-only";
import { PRICING_VERSION, priceFor } from "@/lib/ai/pricing";
import type { ProviderId } from "@/lib/ai/types";
import type { LookupOutcome } from "@/lib/library/types";
import { fetchAll } from "@/lib/supabase/pages";
import type { Db } from "@/lib/supabase/server";
import { instantFromLocal, localDateOf } from "@/lib/time";

export interface UsageReport {
  pricingVersion: string;
  pricingNote: string;
  today: { requests: number; costUsd: number };
  month: { requests: number; costUsd: number; vision: number; summary: number; visionCostUsd: number; summaryCostUsd: number };
  daily: { date: string; requests: number; costUsd: number }[];
  /** Where nutrition numbers came from this month, and AI requests that were not needed. */
  foods: { ingredients: Partial<Record<LookupOutcome, number>>; lookups: number; hits: number; mealsWithoutAi: number; barcodes: number; barcodeHits: number; savedUsd: number | null };
  recent: { id: string; createdAt: string; purpose: string; provider: string; model: string; status: string; inputTokens: number | null; outputTokens: number | null; costUsd: number | null; priced: boolean; latencyMs: number | null; mealId: string | null }[];
}

export async function usageReport(db: Db, userId: string, timeZone: string, today: string): Promise<UsageReport> {
  const monthStart = `${today.slice(0, 7)}-01`;
  const since = instantFromLocal(monthStart, "00:00", timeZone).toISOString();
  const lookups = await fetchAll((from, to) => db.from("food_lookups").select("kind, outcome").eq("user_id", userId).gte("created_at", since).order("created_at", { ascending: false }).order("id").range(from, to));
  const rows = await fetchAll((from, to) =>
    db
      .from("inference_records")
      .select("id, created_at, purpose, provider, model, status, input_tokens, output_tokens, estimated_cost_usd, latency_ms, meal_id")
      .eq("user_id", userId)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
  const byDay = new Map<string, { requests: number; costUsd: number }>();
  const month = { requests: 0, costUsd: 0, vision: 0, summary: 0, visionCostUsd: 0, summaryCostUsd: 0 };
  const todayAgg = { requests: 0, costUsd: 0 };
  for (const r of rows) {
    const date = localDateOf(r.created_at, timeZone);
    if (date < monthStart) continue;
    const cost = Number(r.estimated_cost_usd ?? 0);
    const billable = r.status !== "mock";
    const d = byDay.get(date) ?? { requests: 0, costUsd: 0 };
    if (billable) {
      d.requests += 1;
      d.costUsd += cost;
      month.requests += 1;
      month.costUsd += cost;
      if (r.purpose === "vision" || r.purpose === "label" || r.purpose === "correction" || r.purpose === "lookup") {
        month.vision += 1;
        month.visionCostUsd += cost;
      } else {
        month.summary += 1;
        month.summaryCostUsd += cost;
      }
      if (date === today) {
        // Counted the way the daily limit counts: the layout chat has its own cap.
        if (r.purpose !== "assistant") todayAgg.requests += 1;
        todayAgg.costUsd += cost;
      }
    }
    byDay.set(date, d);
  }
  const ingredients: UsageReport["foods"]["ingredients"] = {};
  const count = (kind: string, outcomes?: string[]) => lookups.filter((l) => l.kind === kind && (!outcomes || outcomes.includes(l.outcome))).length;
  for (const l of lookups) if (l.kind === "ingredient") ingredients[l.outcome as LookupOutcome] = (ingredients[l.outcome as LookupOutcome] ?? 0) + 1;
  const mealsWithoutAi = count("meal_without_ai");
  // Only priced estimates say what one would have cost; without any, no saving is claimed.
  const priced = rows.filter((r) => r.purpose === "vision" && r.status === "ok" && r.estimated_cost_usd !== null);
  const average = priced.length ? priced.reduce((s, r) => s + Number(r.estimated_cost_usd), 0) / priced.length : null;
  return {
    foods: { ingredients, lookups: count("ingredient"), hits: ingredients.library ?? 0, mealsWithoutAi, barcodes: count("barcode"), barcodeHits: count("barcode", ["library", "product_cache"]), savedUsd: average === null ? null : average * mealsWithoutAi },
    pricingVersion: PRICING_VERSION,
    pricingNote: `Costs are estimates from list prices observed on ${PRICING_VERSION}; the provider's invoice is authoritative. Models without a known price show no cost.`,
    today: todayAgg,
    month,
    daily: [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, v]) => ({ date, ...v })),
    recent: (rows).slice(0, 50).map((r) => ({
      id: r.id,
      createdAt: r.created_at,
      purpose: r.purpose,
      provider: r.provider,
      model: r.model,
      status: r.status,
      inputTokens: r.input_tokens,
      outputTokens: r.output_tokens,
      costUsd: r.estimated_cost_usd === null ? null : Number(r.estimated_cost_usd),
      priced: priceFor(r.provider as ProviderId, r.model) !== null,
      latencyMs: r.latency_ms,
      mealId: r.meal_id,
    })),
  };
}
