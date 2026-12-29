import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Db } from "@/lib/supabase/server";

/**
 * Shortcut credentials: a random secret shown once; only its SHA-256 hash is
 * stored. The prefix is kept for display and lookup.
 */
export const TOKEN_PREFIX = "msk_";

export function generateToken(): { token: string; hash: string; prefix: string } {
  const token = TOKEN_PREFIX + randomBytes(24).toString("base64url");
  return { token, hash: hashToken(token), prefix: token.slice(0, 10) };
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export interface ResolvedCredential {
  id: string;
  userId: string;
  scopes: string[];
}

/** Look up a bearer token with the service role (the table is RLS-protected). */
export async function resolveToken(admin: Db, token: string | null | undefined): Promise<ResolvedCredential | null> {
  if (!token || !token.startsWith(TOKEN_PREFIX) || token.length < 20 || token.length > 120) return null;
  const hash = hashToken(token);
  const { data } = await admin.from("shortcut_credentials").select("id, user_id, scopes, token_hash, revoked_at").eq("token_hash", hash).maybeSingle();
  if (!data || data.revoked_at) return null;
  const a = Buffer.from(data.token_hash);
  const b = Buffer.from(hash);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  await admin.from("shortcut_credentials").update({ last_used_at: new Date().toISOString() }).eq("id", data.id);
  return { id: data.id, userId: data.user_id, scopes: data.scopes };
}
