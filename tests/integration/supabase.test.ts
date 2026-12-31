import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getLayout, saveLayout } from "@/lib/dashboard/repo";
import { DEFAULT_PRESET, PRESETS } from "@/lib/dashboard/widgets";
import { createMeal, getMeal, listMeals, restoreMeal, softDeleteMeal, updateMeal, type CreateMealInput } from "@/lib/meals/service";
import { loadSlice } from "@/lib/analytics/loader";
import { nutrientContributors } from "@/lib/analytics/engine";
import { NUTRIENT_KEYS } from "@/lib/nutrients/registry";
import { getSummary } from "@/lib/summaries/service";
import { lookupUsda } from "@/lib/food-db/usda";
import { lookupBarcode } from "@/lib/library/barcode";
import { createSavedFood, deleteSavedFood, getSavedFood, listVersions, logSavedFood, setSavedFoodFlags, touchSavedFoods, updateSavedFood, type SavedFoodInput } from "@/lib/saved-foods/service";
import { addDocument, deleteDocument, documentFiles, listDocuments, saveDocumentFoods, updateDocument } from "@/lib/documents/service";
import { MockProvider } from "@/lib/ai/providers/mock";
import type { UserContext } from "@/lib/user/context";
import { chooseKey, deleteKey, listKeys, ownProvider, saveKey, visionProviderFor } from "@/lib/ai/credentials";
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

  it("keeps API keys encrypted, private and out of reach of signed-in clients", async () => {
    const ctxOf = async (userId: string) => ({ userId, admin, prefs: (await admin.from("user_preferences").select("*").eq("user_id", userId).single()).data! });
    await saveKey(await ctxOf(otherId), "openai", "sk-itest-secret-9876", "gpt-6-luna");
    const row = (await admin.from("ai_credentials").select("*").eq("user_id", otherId).single()).data!;
    expect(JSON.stringify(row)).not.toContain("itest-secret");
    expect(await listKeys(await ctxOf(otherId))).toEqual([{ provider: "openai", hint: "9876", model: "gpt-6-luna" }]);
    expect(await listKeys(await ctxOf(testerId))).toEqual([]);
    for (const c of [tester, other]) {
      expect((await c.from("ai_credentials").select("*")).error).not.toBeNull();
      expect((await c.from("ai_credentials").update({ model: "x" }).eq("user_id", otherId)).error).not.toBeNull();
    }
    expect(await visionProviderFor(await ctxOf(otherId))).toMatchObject({ id: "openai", model: "gpt-6-luna" });
    await chooseKey(await ctxOf(otherId), "openai", "gpt-6.3-astra");
    expect(await ownProvider(await ctxOf(otherId))).toMatchObject({ model: "gpt-6.3-astra" });
    // A key that cannot be opened is an error, not a switch to the server's key.
    await admin.from("ai_credentials").update({ encrypted_key: "v1.a.b.c" }).eq("user_id", otherId);
    await expect(visionProviderFor(await ctxOf(otherId))).rejects.toThrow("Paste it again");
    await deleteKey(await ctxOf(otherId), "openai");
    expect((await ctxOf(otherId)).prefs.ai_provider).toBeNull();
    expect(await visionProviderFor(await ctxOf(otherId))).toMatchObject({ id: "mock" });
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

  it("keeps documents private, saves only the chosen foods, and leaves them when the document goes", async () => {
    const ctx = { db: tester, admin, userId: testerId, timeZone: "America/New_York", prefs: { ai_provider: null } } as unknown as UserContext;
    vi.stubEnv("AI_PROVIDER", "mock");
    const photo = await sharp({ create: { width: 400, height: 400, channels: 3, background: "#fff" } }).jpeg().toBuffer();
    const doc = await addDocument(ctx, { photos: [photo] }, "itest menu");
    vi.unstubAllEnvs();
    expect(doc).toMatchObject({ title: "itest menu", kind: "photos", fileCount: 1 });
    try {
      expect(new MockProvider().supportsPdf).toBe(true);
      expect((await other.from("nutrition_documents").select("id").eq("id", doc.id)).data).toEqual([]);
      expect((await client(anon).from("nutrition_documents").select("id").limit(1)).error?.code).toBe("42501");
      expect((await other.from("nutrition_documents").insert({ user_id: testerId, title: "x", kind: "text" })).error?.code).toBe("42501");
      await expect(documentFiles(other, otherId, doc.id)).rejects.toMatchObject({ status: 404 });
      await expect(saveDocumentFoods(other, otherId, doc.id, [0])).rejects.toMatchObject({ status: 404 });
      await expect(deleteDocument(other, otherId, doc.id)).rejects.toMatchObject({ status: 404 });
      const [url] = await documentFiles(tester, testerId, doc.id);
      expect((await fetch(url)).headers.get("content-type")).toBe("image/jpeg");
      expect((await updateDocument(tester, testerId, doc.id, { notes: "Tuesdays" })).notes).toBe("Tuesdays");

      const saved = await saveDocumentFoods(tester, testerId, doc.id, [0, 2, 99]);
      expect(saved.map((f) => [f.name, f.verified, f.dataSource])).toEqual([["Turkey club sandwich", true, "document"], ["Blueberry muffin", false, "document"]]);
      expect(await saveDocumentFoods(tester, testerId, doc.id, [0])).toEqual([]);
      await deleteDocument(tester, testerId, doc.id);
      expect((await listDocuments(tester, testerId)).some((d) => d.id === doc.id)).toBe(false);
      expect((await fetch(url)).ok).toBe(false);
      expect(await getSavedFood(tester, testerId, saved[0].id)).not.toBeNull();
    } finally {
      await admin.from("saved_foods").delete().eq("user_id", testerId).eq("data_source", "document");
      await admin.from("nutrition_documents").delete().eq("id", doc.id);
    }
  });

  describe("food library", () => {
    const input = (over: Partial<SavedFoodInput> = {}): SavedFoodInput => ({ name: `itest milk ${randomUUID()}`, kind: "food", servingLabel: "1 cup (240ml)", servingAmount: 1, servingUnit: "cup", servingMl: 240, servingGrams: null, servingsPerRecipe: 1, notes: null, ingredients: [], nutrients: { calories: { value: 150, source: "label" }, iron: { value: null, source: "unknown" } }, verified: true, dataSource: "label", ...over });
    const foodIds: string[] = [];
    afterAll(async () => {
      if (foodIds.length) await admin.from("saved_foods").delete().in("id", foodIds);
    });
    const make = async (over?: Partial<SavedFoodInput>) => {
      const f = await createSavedFood(tester, testerId, input(over));
      foodIds.push(f.id);
      return f;
    };

    it("editing a food makes a new version and leaves logged meals alone", async () => {
      const v1 = await make();
      expect(v1).toMatchObject({ version: 1, verified: true });
      const meal = await logSavedFood(tester, testerId, v1, { quantity: 120, unit: "ml" }, new Date("2026-03-02T17:00:00Z"), "America/New_York", null, {});
      testerMealIds.push(meal.id);
      expect(meal.totals.calories?.value).toBe(75);
      expect(meal.totals.iron?.value).toBeNull();
      expect(meal.ingredients[0]).toMatchObject({ savedFoodId: v1.id, savedFoodVersion: 1 });

      const v2 = await updateSavedFood(tester, testerId, v1.id, input({ name: v1.name, nutrients: { calories: { value: 90, source: "user" } } }));
      expect(v2.version).toBe(2);
      const after = await getMeal(tester, testerId, meal.id);
      expect(after.totals).toEqual(meal.totals);
      expect(after.ingredients[0].nutrients).toEqual(meal.ingredients[0].nutrients);
      const old = await listVersions(tester, testerId, v1.id);
      expect(old).toHaveLength(1);
      expect(old[0]).toMatchObject({ version: 1, verified: true, nutrients: { calories: { value: 150, source: "label" } } });

      // Recomputing the meal still uses its own copy, and a later meal uses the new version.
      expect((await updateMeal(tester, testerId, meal.id, { portionMultiplier: 2 })).totals.calories?.value).toBe(150);
      const next = await logSavedFood(tester, testerId, v2, { quantity: 1, unit: "cup" }, new Date("2026-03-02T18:00:00Z"), "America/New_York", null, {});
      testerMealIds.push(next.id);
      expect(next).toMatchObject({ totals: { calories: { value: 90 } }, ingredients: [{ savedFoodVersion: 2 }] });

      await deleteSavedFood(tester, testerId, v1.id);
      expect((await getMeal(tester, testerId, meal.id)).totals.calories?.value).toBe(150);
      expect(await listVersions(tester, testerId, v1.id)).toEqual([]);
    });

    it("stars, staples and uses do not create versions", async () => {
      const f = await make();
      await setSavedFoodFlags(tester, testerId, f.id, { isStaple: true, isFavorite: true });
      await touchSavedFoods(tester, [f.id, f.id]);
      expect(await getSavedFood(tester, testerId, f.id)).toMatchObject({ version: 1, isStaple: true, isFavorite: true, useCount: 1, verified: true });
      expect(await listVersions(tester, testerId, f.id)).toEqual([]);
    });

    it("never lets an AI value count as verified, even written directly", async () => {
      const ai = { calories: { value: 1, source: "ai" as const } };
      await expect(createSavedFood(tester, testerId, input({ nutrients: ai }))).rejects.toThrow(/AI estimates/);
      const f = await make();
      const direct = await tester.from("saved_foods").update({ nutrients: ai }).eq("id", f.id);
      expect(direct.error?.message).toMatch(/verified_not_ai/);
      expect((await getSavedFood(tester, testerId, f.id))?.nutrients.calories).toEqual({ value: 150, source: "label" });
    });

    it("a failed recipe edit changes nothing", async () => {
      const part = { name: "Oats", quantity: 1, unit: "cup", grams: 80, foodReferenceId: null, nutrients: { calories: { value: 300, source: "database" as const } } };
      const r = await make({ kind: "recipe", ingredients: [part], servingsPerRecipe: 2, dataSource: "recipe" });
      expect(r.nutrients.calories?.value).toBe(150);
      await expect(updateSavedFood(tester, testerId, r.id, input({ name: "broken", ingredients: [{ ...part, foodReferenceId: "no-such-food" }] }))).rejects.toThrow();
      expect(await getSavedFood(tester, testerId, r.id)).toMatchObject({ name: r.name, version: 1, ingredients: [{ name: "Oats" }] });
      const meal = await logSavedFood(tester, testerId, r, { quantity: 1, unit: "serving" }, new Date("2026-03-02T19:00:00Z"), "UTC", null, {});
      testerMealIds.push(meal.id);
      expect(meal.totals.calories?.value).toBe(150);
    });

    it("keeps foods, versions and counts private, and caches server-only", async () => {
      const f = await make();
      await updateSavedFood(tester, testerId, f.id, input({ name: "renamed" }));
      expect((await other.from("saved_foods").select("id").eq("id", f.id)).data).toEqual([]);
      expect((await other.from("saved_food_versions").select("id").eq("saved_food_id", f.id)).data).toEqual([]);
      expect((await other.rpc("update_saved_food", { p_id: f.id, p_food: { name: "stolen" }, p_ingredients: [] })).error).not.toBeNull();
      expect((await getSavedFood(tester, testerId, f.id))?.name).toBe("renamed");
      const forged = await tester.from("saved_food_versions").insert({ saved_food_id: f.id, user_id: testerId, version: 99, snapshot: {} });
      expect(forged.error?.code).toBe("42501");
      expect((await tester.from("usda_queries").select("query")).error?.code).toBe("42501");
      expect((await tester.from("barcode_products").select("barcode")).error?.code).toBe("42501");
      expect((await tester.from("food_lookups").insert({ user_id: testerId, kind: "ingredient", outcome: "ai" })).error?.code).toBe("42501");
    });

    it("asks USDA and the product database once per question", async () => {
      const word = `itest${randomUUID().slice(0, 8)}`;
      const code = "3017620422003";
      const kept = (await admin.from("barcode_products").select("*").eq("barcode", code)).data ?? [];
      await admin.from("barcode_products").delete().eq("barcode", code);
      const real = globalThis.fetch;
      let usda = 0;
      let off = 0;
      const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
        const u = String(url instanceof Request ? url.url : url);
        if (u.includes("api.nal.usda.gov")) {
          usda += 1;
          const empty = String(init?.body).includes("nothing");
          return Response.json({ foods: empty ? [] : [{ fdcId: 999999901, description: `Test ${word}`, foodNutrients: [{ nutrientId: 1008, unitName: "KCAL", value: 200 }] }] });
        }
        if (u.includes("openfoodfacts.org")) {
          off += 1;
          return Response.json({ status: 1, product: { product_name: "Spread", serving_quantity: 15, nutriments: { "energy-kcal_100g": 539 } } });
        }
        return real(url as RequestInfo, init);
      });
      try {
        const first = await lookupUsda(admin, word, "test-key");
        const again = await lookupUsda(admin, ` ${word.toUpperCase()} `, "test-key");
        expect(first[0]).toMatchObject({ via: "online", per100g: { calories: 200 } });
        expect(again[0]).toMatchObject({ id: "fdc-999999901", via: "cache", per100g: { calories: 200 } });
        expect(await lookupUsda(admin, `nothing ${word}`, "test-key")).toEqual([]);
        expect(await lookupUsda(admin, `nothing ${word}`, "test-key")).toEqual([]);
        expect(usda).toBe(2);
        expect((await lookupBarcode(admin, code)).via).toBe("product_online");
        const kept2 = await lookupBarcode(admin, `0${code}`.slice(1));
        expect(kept2).toMatchObject({ via: "product_cache", draft: { name: "Spread", nutrients: { calories: { value: 80.9 } } } });
        expect(off).toBe(1);
      } finally {
        spy.mockRestore();
        await admin.from("usda_queries").delete().in("query", [word, `nothing ${word}`]);
        await admin.from("food_references").delete().eq("id", "fdc-999999901");
        await admin.from("barcode_products").delete().eq("barcode", code);
        if (kept.length) await admin.from("barcode_products").insert(kept);
      }
    });
  });
});
