import { createClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import { basename } from "node:path";
import { test, type Page } from "@playwright/test";
import sharp from "sharp";

/** One local-only user per browser project and test file, so they can all run at the same time. */
export const e2eEmail = () => `e2e-${test.info().project.name}${basename(test.info().file) === "app.spec.ts" ? "" : `-${basename(test.info().file, ".spec.ts")}`}@macrosnap.local`;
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
  await admin.from("nutrition_documents").delete().eq("user_id", userId);
  await admin.from("dashboard_layouts").delete().eq("user_id", userId);
  await admin.from("user_preferences").update({ summary_mode: "deterministic", review_before_save: false, view_settings: {}, ai_provider: null }).eq("user_id", userId);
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

/** Put a product in the local copy of the product database so tests never call the real one. */
export async function seedProduct(barcode: string, product: object): Promise<void> {
  const { error } = await adminClient().from("barcode_products").upsert({ barcode, product, fetched_at: new Date().toISOString() });
  if (error) throw error;
}

/** A slightly tilted picture of an EAN-13 barcode. */
export async function barcodeImage(code: string): Promise<Buffer> {
  const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
  const R = L.map((p) => [...p].map((b) => (b === "0" ? "1" : "0")).join(""));
  const G = R.map((p) => [...p].reverse().join(""));
  const PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
  const d = [...code].map(Number);
  const left = d.slice(1, 7).map((n, i) => (PARITY[d[0]][i] === "L" ? L : G)[n]).join("");
  const bits = `101${left}01010${d.slice(7).map((n) => R[n]).join("")}101`;
  const bars = [...bits].map((b, i) => (b === "1" ? `<rect x="${100 + i * 6}" y="80" width="6" height="260"/>` : "")).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="780" height="420"><rect width="780" height="420" fill="#fff"/>${bars}</svg>`;
  return sharp(Buffer.from(svg)).rotate(3, { background: "#fff" }).png().toBuffer();
}
