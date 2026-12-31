import "server-only";
import { fetchAll } from "@/lib/supabase/pages";
import type { Db } from "@/lib/supabase/server";
import { estimateCostUsd, PRICING_VERSION } from "@/lib/ai/pricing";
import type { ProviderId, TokenUsage } from "@/lib/ai/types";
import type { Database } from "@/lib/supabase/database.types";
import { instantFromLocal, localDateOf } from "@/lib/time";

type Purpose = Database["public"]["Enums"]["inference_purpose"];

export interface LimitCheck {
  allowed: boolean;
  reason: string | null;
  requestsToday: number;
  dailyLimit: number;
  monthSpendUsd: number;
  monthlyLimitUsd: number;
}

/** Server-side enforcement of the user's daily request and monthly spend limits. */
export async function checkInferenceLimits(db: Db, userId: string, timeZone: string): Promise<LimitCheck> {
  const { data: prefs } = await db.from("user_preferences").select("daily_request_limit, monthly_spend_limit_usd").eq("user_id", userId).maybeSingle();
  const dailyLimit = prefs?.daily_request_limit ?? 40;
  const monthlyLimitUsd = Number(prefs?.monthly_spend_limit_usd ?? 5);
  const now = new Date();
  const today = localDateOf(now, timeZone);
  const monthStart = `${today.slice(0, 7)}-01`;
  const sinceDay = new Date(now.getTime() - 36 * 3600 * 1000).toISOString();
  const rows = await fetchAll((from, to) =>
    db
      .from("inference_records")
      .select("created_at, estimated_cost_usd, status, purpose")
      .eq("user_id", userId)
      .gte("created_at", instantFromLocal(monthStart, "00:00", timeZone).toISOString())
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
  let requestsToday = 0;
  let monthSpendUsd = 0;
  for (const r of rows) {
    if (r.status === "mock") continue;
    monthSpendUsd += Number(r.estimated_cost_usd ?? 0);
    // The layout chat has its own daily cap, so chatting never uses up the day's food photos.
    if (r.purpose !== "assistant" && r.created_at >= sinceDay && localDateOf(r.created_at, timeZone) === today) requestsToday += 1;
  }
  if (dailyLimit > 0 && requestsToday >= dailyLimit) {
    return { allowed: false, reason: `Daily AI request limit reached (${dailyLimit}). Manual logging still works; raise the limit in Settings.`, requestsToday, dailyLimit, monthSpendUsd, monthlyLimitUsd };
  }
  if (monthlyLimitUsd > 0 && monthSpendUsd >= monthlyLimitUsd) {
    return { allowed: false, reason: `Monthly estimated spend limit reached ($${monthlyLimitUsd.toFixed(2)}). Manual logging still works; raise the limit in Settings.`, requestsToday, dailyLimit, monthSpendUsd, monthlyLimitUsd };
  }
  return { allowed: true, reason: null, requestsToday, dailyLimit, monthSpendUsd, monthlyLimitUsd };
}

export interface RecordInferenceInput {
  userId: string;
  purpose: Purpose;
  provider: ProviderId;
  model: string;
  status: "ok" | "error" | "blocked" | "mock";
  errorCode?: string | null;
  usage?: TokenUsage | null;
  latencyMs?: number | null;
  mealId?: string | null;
}

/** Store usage and estimated cost for the usage view. Uses the admin client (table is read-only for users). */
export async function recordInference(admin: Db, input: RecordInferenceInput): Promise<string | null> {
  const cost = input.status === "mock" ? 0 : estimateCostUsd(input.provider, input.model, input.usage?.inputTokens ?? null, input.usage?.outputTokens ?? null, input.usage?.webSearches);
  const { data } = await admin
    .from("inference_records")
    .insert({
      user_id: input.userId,
      purpose: input.purpose,
      provider: input.provider,
      model: input.model,
      status: input.status,
      error_code: input.errorCode ?? null,
      input_tokens: input.usage?.inputTokens ?? null,
      output_tokens: input.usage?.outputTokens ?? null,
      estimated_cost_usd: cost,
      pricing_version: PRICING_VERSION,
      latency_ms: input.latencyMs ?? null,
      meal_id: input.mealId ?? null,
    })
    .select("id")
    .single();
  return data?.id ?? null;
}
