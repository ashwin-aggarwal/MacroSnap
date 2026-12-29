import "server-only";
import type { Db } from "@/lib/supabase/server";

const windows = new Map<string, number[]>();

function inMemory(key: string, max: number, windowSeconds: number): number {
  const now = Date.now();
  const windowMs = windowSeconds * 1000;
  const recent = (windows.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    windows.set(key, recent);
    return Math.ceil((windowMs - (now - recent[0])) / 1000);
  }
  recent.push(now);
  if (windows.size > 5000) windows.clear();
  windows.set(key, recent);
  return 0;
}

/**
 * Shared limiter backed by the database, because serverless instances do not
 * share memory. Without a service-role client, or if the call fails, it falls
 * back to a per-instance window so a limit always applies.
 */
export async function rateLimit(admin: Db | null, key: string, max: number, windowSeconds: number): Promise<{ ok: boolean; retryAfterSeconds: number }> {
  let wait: number | null = null;
  if (admin) {
    const { data, error } = await admin.rpc("hit_rate_limit", { p_key: key, p_max: max, p_window_seconds: windowSeconds });
    if (!error) wait = data;
  }
  wait ??= inMemory(key, max, windowSeconds);
  return { ok: wait === 0, retryAfterSeconds: wait };
}
