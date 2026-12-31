import "server-only";
import { redirect } from "next/navigation";
import { isNutrientKey, type NutrientKey } from "@/lib/nutrients/registry";
import { createSupabaseAdminClient, createSupabaseServerClient, type Db } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import { safeTimeZone, todayLocal } from "@/lib/time";
import { HttpError } from "@/lib/http/errors";
import { isEmailAllowed } from "@/lib/env";
import { parseView, type ViewSettings } from "@/lib/view/settings";

export type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
export type PreferencesRow = Database["public"]["Tables"]["user_preferences"]["Row"];

export interface UserContext {
  userId: string;
  email: string | null;
  db: Db;
  /** Service-role client, or null when SUPABASE_SERVICE_ROLE_KEY is absent. */
  admin: Db | null;
  profile: ProfileRow;
  prefs: PreferencesRow;
  timeZone: string;
  today: string;
  enabledNutrients: NutrientKey[];
  customTargets: Partial<Record<NutrientKey, number>>;
  view: ViewSettings;
}

function parseTargets(raw: unknown): Partial<Record<NutrientKey, number>> {
  const out: Partial<Record<NutrientKey, number>> = {};
  if (raw && typeof raw === "object") {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (isNutrientKey(k) && typeof v === "number" && v > 0) out[k] = v;
  }
  return out;
}

async function ensureRows(db: Db, userId: string, email: string | null): Promise<{ profile: ProfileRow; prefs: PreferencesRow }> {
  let { data: profile } = await db.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (!profile) {
    const { data } = await db.from("profiles").upsert({ id: userId, display_name: email?.split("@")[0] ?? null }).select("*").single();
    profile = data;
  }
  let { data: prefs } = await db.from("user_preferences").select("*").eq("user_id", userId).maybeSingle();
  if (!prefs) {
    const { data } = await db.from("user_preferences").upsert({ user_id: userId }).select("*").single();
    prefs = data;
  }
  if (!profile || !prefs) throw new Error("Could not load the user profile");
  return { profile, prefs };
}

/** Load the signed-in user's context, or null when signed out. */
export async function getUserContext(): Promise<UserContext | null> {
  const db = await createSupabaseServerClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return null;
  if (!isEmailAllowed(user.email)) {
    await db.auth.signOut();
    return null;
  }
  const { profile, prefs } = await ensureRows(db, user.id, user.email ?? null);
  const timeZone = safeTimeZone(profile.timezone);
  let admin: Db | null = null;
  try {
    admin = createSupabaseAdminClient();
  } catch {
    admin = null;
  }
  return {
    userId: user.id,
    email: user.email ?? null,
    db,
    admin,
    profile,
    prefs,
    timeZone,
    today: todayLocal(timeZone),
    enabledNutrients: prefs.enabled_nutrients.filter(isNutrientKey),
    customTargets: parseTargets(prefs.custom_targets),
    view: parseView(prefs.view_settings),
  };
}

/** For pages: redirect to login when signed out. */
export async function requireUser(): Promise<UserContext> {
  const ctx = await getUserContext();
  if (!ctx) redirect("/login");
  return ctx;
}

/** For API routes: 401 when signed out. */
export async function requireApiUser(): Promise<UserContext> {
  const ctx = await getUserContext();
  if (!ctx) throw new HttpError(401, "Sign in required", "unauthenticated");
  return ctx;
}

/** Context for token-authenticated callers (Shortcuts, MCP) using the service role scoped by user id. */
export async function contextForUserId(admin: Db, userId: string): Promise<UserContext> {
  const { data: profile } = await admin.from("profiles").select("*").eq("id", userId).single();
  const { data: prefs } = await admin.from("user_preferences").select("*").eq("user_id", userId).single();
  if (!profile || !prefs) throw new HttpError(401, "Unknown user", "unauthenticated");
  const timeZone = safeTimeZone(profile.timezone);
  return {
    userId,
    email: null,
    db: admin,
    admin,
    profile,
    prefs,
    timeZone,
    today: todayLocal(timeZone),
    enabledNutrients: prefs.enabled_nutrients.filter(isNutrientKey),
    customTargets: parseTargets(prefs.custom_targets),
    view: parseView(prefs.view_settings),
  };
}
