import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getLayout, saveLayout } from "@/lib/dashboard/repo";
import { DEFAULT_PRESET, PRESETS } from "@/lib/dashboard/widgets";
import { createMeal, getMeal, listMeals, restoreMeal, softDeleteMeal, updateMeal, type CreateMealInput } from "@/lib/meals/service";
import { loadSlice } from "@/lib/analytics/loader";
import { nutrientContributors } from "@/lib/analytics/engine";
import { NUTRIENT_KEYS } from "@/lib/nutrients/registry";
import { getSummary } from "@/lib/summaries/service";
import { rateLimit } from "@/lib/http/ratelimit";
import type { Database } from "@/lib/supabase/database.types";

type Client = SupabaseClient<Database>;
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
const client = (key: string): Client => createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const mealInput = (userId: string): CreateMealInput => ({
  userId,
  eatenAt: new Date("2026-03-01T17:00:00Z"),
  timezone: "America/New_York",
  title: `itest ${randomUUID()}`,
  mealType: null,
  userContext: null,
  source: "manual",
  status: "saved",
  reviewStatus: "unreviewed",
  estimation: {},
  ingredients: [{ name: "Test tofu", quantity: 1, unit: "block", grams: 100, gramsSource: "user", nutrients: { protein: { value: 10, source: "database" } } }],
});

describe.skipIf(!service)("local Supabase integration", () => {
  let admin: Client;
  let tester: Client;
  let other: Client;
  let testerId: string;
  let otherId: string;
  const testerMealIds: string[] = [];
  const testerPaths: string[] = [];

  beforeAll(async () => {
    admin = client(service!);
    tester = client(anon);
    // No password is stored in the repo: use TEST_USER_PASSWORD if set, else a one-time admin-issued sign-in link.
    const testerEmail = "tester@macrosnap.local";
    let signed;
    if (process.env.TEST_USER_PASSWORD) {
      signed = await tester.auth.signInWithPassword({ email: testerEmail, password: process.env.TEST_USER_PASSWORD });
    } else {
      const link = await admin.auth.admin.generateLink({ type: "magiclink", email: testerEmail });
      if (link.error) throw link.error;
      signed = await tester.auth.verifyOtp({ type: "email", token_hash: link.data.properties.hashed_token });
    }
    if (signed.error) throw signed.error;
    testerId = signed.data.user!.id;

    const email = `itest-${randomUUID()}@macrosnap.local`;
    const password = `pw-${randomUUID()}`;
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (created.error) throw created.error;
    otherId = created.data.user.id;
    other = client(anon);
    const o = await other.auth.signInWithPassword({ email, password });
    if (o.error) throw o.error;
  });

  afterAll(async () => {
    if (testerMealIds.length) await admin.from("meals").delete().in("id", testerMealIds);
    if (testerPaths.length) await admin.storage.from("meal-photos").remove(testerPaths);
    if (otherId) {
      await admin.storage.from("meal-photos").remove([`${otherId}/x.jpg`]);
      await admin.auth.admin.deleteUser(otherId);
    }
  });

  it("enforces RLS on meals", async () => {
    const ins = await tester.from("meals").insert({ user_id: testerId, local_date: "2026-03-01", local_time: "12:00:00", title: "itest rls", source: "manual" }).select("id").single();
    expect(ins.error).toBeNull();
    const id = ins.data!.id;
    testerMealIds.push(id);

    expect((await tester.from("meals").select("id").eq("id", id)).data).toHaveLength(1);
    expect((await other.from("meals").select("id").eq("id", id)).data).toEqual([]);
    await other.from("meals").update({ title: "hijacked" }).eq("id", id);
    await other.from("meals").delete().eq("id", id);
    expect((await tester.from("meals").select("title").eq("id", id).single()).data?.title).toBe("itest rls");
    const forged = await other.from("meals").insert({ user_id: testerId, local_date: "2026-03-01", local_time: "12:00:00", title: "forged", source: "manual" });
    expect(forged.error).not.toBeNull();
  });

  it("creates, scales, soft-deletes and restores a meal", async () => {
    const meal = await createMeal(other, mealInput(otherId));
    expect(meal).toMatchObject({ localDate: "2026-03-01", localTime: "12:00:00", mealType: "lunch" });
    expect((await getMeal(other, otherId, meal.id)).totals.protein?.value).toBe(10);

    const doubled = await updateMeal(other, otherId, meal.id, { portionMultiplier: 2 });
    expect(doubled.totals.protein?.value).toBe(20);
    expect(doubled.portionMultiplier).toBe(2);

    const listed = async () => (await listMeals(other, otherId)).some((m) => m.id === meal.id);
    expect(await listed()).toBe(true);
    await softDeleteMeal(other, otherId, meal.id);
    expect(await listed()).toBe(false);
    await expect(getMeal(other, otherId, meal.id)).rejects.toThrow("Meal not found");
    await restoreMeal(other, otherId, meal.id);
    expect(await listed()).toBe(true);
  });

  it("bumps data_revision when a meal is inserted", async () => {
    const revision = async () => Number((await other.from("profiles").select("data_revision").eq("id", otherId).single()).data!.data_revision);
    const before = await revision();
    await createMeal(other, mealInput(otherId));
    expect(await revision()).toBeGreaterThan(before);
  });

  it("returns the default layout and persists a reorder", async () => {
    const first = await getLayout(other, otherId);
    expect(first.preset).toBe(DEFAULT_PRESET);
    expect(first.widgets.map((w) => w.type)).toEqual(PRESETS[DEFAULT_PRESET].widgets.map((w) => w.type));

    const reversed = [...first.widgets].reverse().map(({ type, size, config, hidden }, position) => ({ type, size, config, hidden, position }));
    await saveLayout(other, otherId, reversed);
    const after = await getLayout(other, otherId);
    expect(after.preset).toBeNull();
    expect(after.widgets.map((w) => [w.type, w.config.nutrient])).toEqual(reversed.map((w) => [w.type, w.config.nutrient]));
  });

  it("restricts photo uploads to the user's own folder", async () => {
    const jpg = await sharp({ create: { width: 80, height: 80, channels: 3, background: "#c33" } }).jpeg().toBuffer();
    // Unique name so an existing object can never make the upload fail or be removed by cleanup.
    const name = `itest-${randomUUID()}.jpg`;
    const own = `${testerId}/${name}`;
    testerPaths.push(own);
    const opts = { contentType: "image/jpeg" };
    expect((await tester.storage.from("meal-photos").upload(own, jpg, opts)).error).toBeNull();
    const foreign = `${otherId}/x.jpg`;
    expect((await tester.storage.from("meal-photos").upload(foreign, jpg, opts)).error?.message).toMatch(/row-level security/i);
    expect((await other.storage.from("meal-photos").download(own)).error).not.toBeNull();
  });

  it("loads every nutrient when a period holds more than 1,000 rows", async () => {
    const nutrients = Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, { value: 1, source: "database" as const }]));
    const count = 40; // 40 meals x 34 nutrients
    for (let i = 0; i < count; i += 10) {
      await Promise.all(
        Array.from({ length: 10 }, (_, j) => createMeal(other, { ...mealInput(otherId), eatenAt: new Date(Date.UTC(2026, 1, 1 + ((i + j) % 20), 17)), ingredients: [{ ...mealInput(otherId).ingredients[0], nutrients }] })),
      );
    }
    const slice = await loadSlice(other, otherId, "2026-02-01", "2026-02-28");
    expect(slice.meals).toHaveLength(count);
    for (const key of ["fiber", NUTRIENT_KEYS.at(-1)!] as const) expect(nutrientContributors(slice, key)[0]).toMatchObject({ total: count, occurrences: count });
  });

  it("shares rate limits through the database and keeps users out of the table", async () => {
    const key = `itest:${randomUUID()}`;
    expect((await rateLimit(admin, key, 2, 60)).ok).toBe(true);
    expect((await rateLimit(admin, key, 2, 60)).ok).toBe(true);
    expect((await rateLimit(admin, key, 2, 60)).ok).toBe(false);
    expect((await tester.from("rate_limits").select("*")).data ?? []).toEqual([]);
    expect((await tester.rpc("hit_rate_limit", { p_key: key, p_max: 1, p_window_seconds: 1 })).error).not.toBeNull();
    await admin.from("rate_limits").delete().eq("key", key);
  });

  it("reuses a cached summary until a meal changes", async () => {
    const revision = async () => (await other.from("profiles").select("data_revision").eq("id", otherId).single()).data!.data_revision;
    const summary = async () =>
      getSummary(other, admin, { userId: otherId, kind: "monthly", date: "2026-04-10", today: "2026-04-30", mode: "deterministic", timeZone: "America/New_York", dataRevision: await revision(), options: { referenceSystem: "fda_dv", customTargets: {}, enabledNutrients: ["protein"], showCalories: true } });
    const before = await revision();
    const first = await summary();
    expect(await summary()).toEqual({ ...first, cached: true });
    await createMeal(other, { ...mealInput(otherId), eatenAt: new Date("2026-04-10T17:00:00Z") });
    expect(await revision()).toBeGreaterThan(before);
    expect((await summary()).text).not.toBe(first.text);
  });

  it("gives signed-out visitors no table access and keeps server tables private", async () => {
    const visitor = client(anon);
    for (const table of ["meals", "profiles", "nutrients", "food_references"] as const) expect((await visitor.from(table).select("*").limit(1)).error?.code).toBe("42501");
    for (const table of ["idempotency_records", "rate_limits"] as const) expect((await tester.from(table).select("*").limit(1)).error?.code).toBe("42501");
    expect((await tester.from("nutrients").select("key").limit(1)).data).toHaveLength(1);
    expect((await tester.from("inference_records").delete().eq("user_id", testerId)).error?.code).toBe("42501");
  });
});
