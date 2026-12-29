import { createClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import { test, type Page } from "@playwright/test";

/** One local-only user per browser project, so desktop and mobile can run at the same time. */
export const e2eEmail = () => `e2e-${test.info().project.name}@macrosnap.local`;
const E2E_PASSWORD = process.env.E2E_PASSWORD ?? "e2e-local-password-1";

function localEnv(): { url: string; service: string } {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) return { url: process.env.NEXT_PUBLIC_SUPABASE_URL, service: process.env.SUPABASE_SERVICE_ROLE_KEY };
  const out = execFileSync("npx", ["supabase", "status", "-o", "env"], { encoding: "utf8" });
  const get = (k: string) => out.split("\n").find((l) => l.startsWith(`${k}=`))?.slice(k.length + 1).replace(/^"|"$/g, "") ?? "";
  return { url: get("API_URL"), service: get("SERVICE_ROLE_KEY") };
}

/** Creates (or resets) the e2e user and marks onboarding complete. Returns the user id. */
export async function ensureUser(): Promise<string> {
  const { url, service } = localEnv();
  const admin = createClient(url, service, { auth: { persistSession: false } });
  const { data: list } = await admin.auth.admin.listUsers({ perPage: 1000 });
  let id = list?.users.find((u) => u.email === e2eEmail())?.id;
  if (!id) {
    const { data, error } = await admin.auth.admin.createUser({ email: e2eEmail(), password: E2E_PASSWORD, email_confirm: true });
    if (error) throw error;
    id = data.user.id;
  } else {
    await admin.auth.admin.updateUserById(id, { password: E2E_PASSWORD });
  }
  await admin.from("profiles").update({ onboarding_completed: true, timezone: "America/New_York" }).eq("id", id);
  return id;
}

export async function resetUserData(userId: string): Promise<void> {
  const { url, service } = localEnv();
  const admin = createClient(url, service, { auth: { persistSession: false } });
  await admin.from("meals").delete().eq("user_id", userId);
  await admin.from("saved_foods").delete().eq("user_id", userId);
  await admin.from("dashboard_layouts").delete().eq("user_id", userId);
  await admin.from("user_preferences").update({ summary_mode: "deterministic", review_before_save: false }).eq("user_id", userId);
  await admin.from("profiles").update({ onboarding_completed: true }).eq("id", userId);
}

function adminClient() {
  const { url, service } = localEnv();
  return createClient(url, service, { auth: { persistSession: false } });
}

export async function setOnboarded(userId: string, done: boolean): Promise<void> {
  await adminClient().from("profiles").update({ onboarding_completed: done }).eq("id", userId);
}

export async function createThrowawayUser(): Promise<{ id: string; email: string }> {
  const email = `e2e-gone-${Date.now()}-${test.info().project.name}@macrosnap.local`;
  const { data, error } = await adminClient().auth.admin.createUser({ email, password: E2E_PASSWORD, email_confirm: true });
  if (error) throw error;
  await setOnboarded(data.user.id, true);
  return { id: data.user.id, email };
}

export async function countPhotos(userId: string): Promise<number> {
  const { data } = await adminClient().storage.from("meal-photos").list(userId);
  return data?.length ?? 0;
}

export async function userExists(userId: string): Promise<boolean> {
  const { data } = await adminClient().auth.admin.getUserById(userId);
  return !!data.user;
}

export async function login(page: Page, email = e2eEmail()): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 });
}
