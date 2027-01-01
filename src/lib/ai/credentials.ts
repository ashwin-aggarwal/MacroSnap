import "server-only";
import { env } from "@/lib/env";
import { HttpError } from "@/lib/http/errors";
import type { Db } from "@/lib/supabase/server";
import type { UserContext } from "@/lib/user/context";
import { budgetModel, isKeyProvider, offersModel, type KeyProvider } from "./catalog";
import { openKey, sealKey } from "./key-crypto";
import { DEFAULT_MODELS } from "./pricing";
import { buildProvider, describeProvider, getVisionProvider, providerStatus, type ProviderConfigStatus } from "./registry";
import { AiProviderError, type AiProvider } from "./types";

type Ctx = Pick<UserContext, "userId" | "admin" | "prefs">;

export interface SavedKey {
  provider: KeyProvider;
  hint: string;
  model: string;
}

function secret(): string {
  const s = env().AI_KEYS_SECRET ?? env().SUPABASE_SERVICE_ROLE_KEY;
  if (!s) throw new HttpError(503, "This server is not set up to keep API keys.", "keys_unavailable");
  return s;
}

function adminOf(ctx: Ctx): Db {
  if (!ctx.admin) throw new HttpError(503, "This server is not set up to keep API keys.", "keys_unavailable");
  return ctx.admin;
}

const ownerOf = (userId: string, provider: KeyProvider) => `${userId}:${provider}`;

/** What Settings may show: never the key itself, not even encrypted. */
export async function listKeys(ctx: Ctx): Promise<SavedKey[]> {
  if (!ctx.admin) return [];
  const { data, error } = await ctx.admin.from("ai_credentials").select("provider, key_hint, model").eq("user_id", ctx.userId).order("created_at");
  if (error) throw new Error(error.message);
  return data.flatMap((r) => (isKeyProvider(r.provider) ? [{ provider: r.provider, hint: r.key_hint, model: r.model }] : []));
}

async function setActive(admin: Db, userId: string, provider: KeyProvider | null): Promise<void> {
  const { error } = await admin.from("user_preferences").update({ ai_provider: provider }).eq("user_id", userId);
  if (error) throw new Error(error.message);
}

/** Store a key and start using it. The caller has already checked it with the company. */
export async function saveKey(ctx: Ctx, provider: KeyProvider, key: string, model: string): Promise<void> {
  const admin = adminOf(ctx);
  const { error } = await admin.from("ai_credentials").upsert({ user_id: ctx.userId, provider, encrypted_key: sealKey(secret(), ownerOf(ctx.userId, provider), key), key_hint: key.slice(-4), model });
  if (error) throw new Error(error.message);
  await setActive(admin, ctx.userId, provider);
}

/** Switch between saved keys, change the model, or go back to the server's own AI with null. */
export async function chooseKey(ctx: Ctx, provider: KeyProvider | null, model?: string): Promise<void> {
  const admin = adminOf(ctx);
  if (provider) {
    const saved = (await listKeys(ctx)).find((k) => k.provider === provider);
    if (!saved) throw new HttpError(404, "Add a key for this company first.", "not_found");
    if (model && model !== saved.model) {
      const { error } = await admin.from("ai_credentials").update({ model }).eq("user_id", ctx.userId).eq("provider", provider);
      if (error) throw new Error(error.message);
    }
  }
  await setActive(admin, ctx.userId, provider);
}

export async function deleteKey(ctx: Ctx, provider: KeyProvider): Promise<void> {
  const admin = adminOf(ctx);
  // Stop using it first, so a failure half way never leaves a missing key selected.
  if (ctx.prefs.ai_provider === provider) await setActive(admin, ctx.userId, null);
  const { error } = await admin.from("ai_credentials").delete().eq("user_id", ctx.userId).eq("provider", provider);
  if (error) throw new Error(error.message);
}

/**
 * The person's own AI, when they chose one. A key that cannot be used is an
 * error, never a quiet switch to the server's key: that would bill someone else.
 */
export async function ownProvider(ctx: Ctx, model?: string): Promise<AiProvider | null> {
  const provider = ctx.prefs.ai_provider;
  if (!isKeyProvider(provider)) return null;
  const { data } = ctx.admin ? await ctx.admin.from("ai_credentials").select("encrypted_key, model").eq("user_id", ctx.userId).eq("provider", provider).maybeSingle() : { data: null };
  const key = data && openKey(secret(), ownerOf(ctx.userId, provider), data.encrypted_key);
  if (!data || !key) throw new AiProviderError("Your saved API key could not be read. Paste it again in Settings.", "not_configured");
  // Only models with a known price, or the spending limit could not see them.
  return buildProvider(provider, model ?? (offersModel(provider, data.model) ? data.model : DEFAULT_MODELS[provider]), key);
}

/** The AI for photos of meals, labels and menus, where a wrong reading costs the most: the one the person chose. */
export async function visionProviderFor(ctx: Ctx): Promise<AiProvider> {
  return (await ownProvider(ctx)) ?? getVisionProvider();
}

/**
 * The AI for jobs that mostly copy or follow instructions: typed meals,
 * corrections, PDFs, web lookups and the layout chat. Always the same
 * company's cheapest model, so choosing a frontier model stays affordable.
 */
export async function simpleProviderFor(ctx: Ctx): Promise<AiProvider> {
  if (isKeyProvider(ctx.prefs.ai_provider)) return (await ownProvider(ctx, budgetModel(ctx.prefs.ai_provider)))!;
  const e = env();
  return isKeyProvider(e.AI_PROVIDER) ? buildProvider(e.AI_PROVIDER, budgetModel(e.AI_PROVIDER)) : getVisionProvider();
}

export async function statusFor(ctx: Ctx): Promise<{ vision: ProviderConfigStatus; summary: ProviderConfigStatus }> {
  const server = providerStatus();
  if (!isKeyProvider(ctx.prefs.ai_provider)) return server;
  try {
    const p = await ownProvider(ctx);
    return { ...server, vision: describeProvider("vision", p!) };
  } catch (err) {
    return { ...server, vision: { purpose: "vision", provider: ctx.prefs.ai_provider, model: null, configured: false, problem: err instanceof Error ? err.message : "Not configured", isMock: false } };
  }
}
