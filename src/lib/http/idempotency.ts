import "server-only";
import { createHash } from "node:crypto";
import type { Db } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";

export const IDEMPOTENCY_TTL_HOURS = 24;

export function requestFingerprint(parts: (string | Buffer | null | undefined)[]): string {
  const h = createHash("sha256");
  for (const p of parts) if (p) h.update(typeof p === "string" ? p : new Uint8Array(p));
  return h.digest("hex");
}

/** Return a stored response for a repeated key, or null to proceed. A key reused with a different body is rejected. */
export async function lookupIdempotent(admin: Db, userId: string, key: string, fingerprint: string): Promise<{ status: number; body: Json } | "conflict" | null> {
  const { data } = await admin.from("idempotency_records").select("request_hash, status_code, response, created_at").eq("user_id", userId).eq("key", key).maybeSingle();
  if (!data) return null;
  if (Date.now() - new Date(data.created_at).getTime() > IDEMPOTENCY_TTL_HOURS * 3600 * 1000) return null;
  if (data.request_hash !== fingerprint) return "conflict";
  return { status: data.status_code, body: data.response };
}

export async function storeIdempotent(admin: Db, userId: string, key: string, fingerprint: string, status: number, body: Json): Promise<void> {
  // The date is set again too, or a key reused after it expired would look expired forever.
  await admin.from("idempotency_records").upsert({ user_id: userId, key, request_hash: fingerprint, status_code: status, response: body as NonNullable<Json>, created_at: new Date().toISOString() }, { onConflict: "user_id,key" });
}
