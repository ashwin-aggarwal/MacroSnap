import { describe, expect, it } from "vitest";
import { CATALOG, KEY_PROVIDERS, budgetModel } from "@/lib/ai/catalog";
import { CHAT_LIMITS, worstCaseUsd } from "@/lib/assistant/budget";
import { ACTIONS, PlanSchema, mealsNamed, resolvePlan, type Plan, type Snapshot } from "@/lib/assistant/plan";
import type { Meal } from "@/lib/meals/types";
import { DEFAULT_VIEW } from "@/lib/view/settings";

const ID = "11111111-1111-4111-8111-111111111111";
const meal = {
  id: ID,
  title: "Chicken bowl",
  localDate: "2026-12-30",
  localTime: "12:30:00",
  mealType: "lunch",
  notes: null,
  portionMultiplier: 1,
  reviewStatus: "unreviewed",
  ingredients: [
    { name: "chicken", quantity: 1, unit: "piece", grams: 100, gramsSource: "ai", included: true, nutrients: { protein: { value: 30, source: "database" } } },
    { name: "mystery sauce", quantity: null, unit: null, grams: null, gramsSource: "ai", included: true, nutrients: {} },
  ],
} as unknown as Meal;

const snap: Snapshot = {
  today: "2026-12-31",
  view: DEFAULT_VIEW,
  theme: "system",
  showCalories: true,
  nutrients: ["protein", "fat"],
  widgets: [
    { id: "a", type: "nutrient_today", position: 0, size: "small", config: { nutrient: "protein" }, hidden: false },
    { id: "b", type: "meal_timeline", position: 1, size: "medium", config: {}, hidden: false },
    { id: "c", type: "food_variety", position: 2, size: "small", config: {}, hidden: false },
  ],
  meals: [meal, null],
};
const go = (...actions: [Plan["actions"][number]["action"], string | null, string | null][]) => resolvePlan({ reply: "", actions: actions.map(([action, target, value]) => ({ action, target, value })) }, snap);

describe("layout chat: what it may do", () => {
  it("changes the look, with an undo that restores exactly what was there", () => {
    const { changes, dropped } = go(["set_view", "highlighter", "pink"], ["set_view", "theme", "dark"], ["show_nutrient", "fiber", "on"]);
    expect(dropped).toBe(0);
    expect(changes).toHaveLength(1);
    expect(changes[0].kind).toBe("view");
    expect(changes[0].apply).toEqual([{ path: "/api/preferences", method: "PATCH", json: { theme: "dark", view_settings: { highlighter: "pink" }, enabled_nutrients: ["protein", "fat", "fiber"] } }]);
    expect(changes[0].undo[0].json).toEqual({ theme: "system", view_settings: { highlighter: "yellow" }, enabled_nutrients: ["protein", "fat"] });
  });
  it("keeps graph names steady while several change", () => {
    const { changes } = go(["remove_widget", "w1", null], ["move_widget", "w3", "1"], ["add_widget", "nutrient_trend", "sodium"]);
    const types = (changes[0].apply[0].json as { widgets: { type: string }[] }).widgets.map((w) => w.type);
    expect(types).toEqual(["food_variety", "meal_timeline", "nutrient_trend"]);
    expect((changes[0].undo[0].json as { widgets: unknown[] }).widgets).toHaveLength(3);
  });
  it("puts all edits to one meal in one change that needs a yes", () => {
    const { changes } = go(["set_ingredient_grams", "m1.1", "150"], ["rename_meal", "m1", "Big bowl"], ["set_meal_type", "m1", "dinner"]);
    expect(changes).toHaveLength(1);
    expect(changes[0].kind).toBe("entry");
    const [ingredients, patch] = changes[0].apply;
    expect(ingredients.json).toMatchObject({ ingredients: [{ name: "chicken", grams: 150, quantity: 1.5, nutrients: { protein: { value: 45 } } }, { name: "mystery sauce" }] });
    expect(patch.json).toEqual({ title: "Big bowl", mealType: "dinner" });
    expect(changes[0].undo.at(-1)?.json).toEqual({ title: "Chicken bowl", mealType: "lunch", reviewStatus: "unreviewed" });
  });
  it("deletes only in the way that can be undone", () => {
    const { changes } = go(["delete_meal", "m1", "permanent=true"]);
    expect(changes[0]).toMatchObject({ kind: "entry", apply: [{ path: `/api/meals/${ID}`, method: "DELETE" }], undo: [{ path: `/api/meals/${ID}/restore` }] });
  });
});

describe("layout chat: what it may not do", () => {
  it("has no words for anything else", () => {
    for (const action of ["run_code", "add_meal", "set_limit", "read_key", "fetch_url", "delete_account"]) expect(PlanSchema.safeParse({ reply: "", actions: [{ action, target: null, value: null }] }).success).toBe(false);
  });
  it("drops options, values and targets that are not on the list", () => {
    const { changes, dropped } = go(
      ["set_view", "customCss", "body{display:none}"],
      ["set_view", "highlighter", "red;} body{display:none"],
      ["set_view", "daily_request_limit", "0"],
      ["set_view", "constructor", "on"],
      ["show_nutrient", "__proto__", "on"],
      ["use_dashboard_preset", null, "toString"],
      ["add_widget", "iframe", null],
      ["resize_widget", "w1", "full"],
      ["remove_widget", "w9", null],
      ["rename_meal", "m2", "not loaded"],
      ["rename_meal", `../account`, "x"],
      ["rename_meal", ID, "x"],
    );
    expect(changes).toEqual([]);
    expect(dropped).toBe(12);
  });
  it("drops impossible meal edits", () => {
    const { changes, dropped } = go(["set_meal_date", "m1", "2027-05-01"], ["set_meal_time", "m1", "25:00"], ["set_meal_portion", "m1", "-1"], ["set_ingredient_grams", "m1.2", "50"], ["set_ingredient_grams", "m1.9", "50"], ["set_ingredient_grams", "m1.1", "1e9"], ["rename_meal", "m1", "  "]);
    expect(changes).toEqual([]);
    expect(dropped).toBe(7);
  });
  it("only ever calls four kinds of address, whatever the model writes", () => {
    const allowed = /^\/api\/(preferences|dashboard|meals\/[0-9a-f-]{36}(\/(ingredients|restore))?)$/;
    const texts = [null, "m1", "m1.1", "w1", "theme", "../../account", "x".repeat(60), "?permanent=true"];
    for (const action of ACTIONS) for (const target of texts) for (const value of [...texts, "on", "dark", "1", "minimal"]) {
      for (const c of go([action, target, value]).changes) for (const call of [...c.apply, ...c.undo]) {
        expect(call.path).toMatch(allowed);
        expect(Object.keys(call.json ?? {}).some((k) => /limit|provider|target|opt_in/.test(k))).toBe(false);
      }
    }
  });
  it("loads only the meals a plan names", () => {
    expect(mealsNamed({ reply: "", actions: [{ action: "rename_meal", target: "m2", value: "x" }, { action: "remove_ingredient", target: "m2.1", value: null }, { action: "rename_meal", target: "m99", value: "x" }] }, 5)).toEqual([1]);
  });
});

describe("layout chat: cost", () => {
  const longest = CHAT_LIMITS.contextChars + 6000;
  it("fits the message cap on every budget model and blocks frontier ones", () => {
    for (const p of KEY_PROVIDERS) {
      expect(worstCaseUsd(p, budgetModel(p), longest)!).toBeLessThan(CHAT_LIMITS.perMessageUsd);
      for (const m of CATALOG[p].models.filter((x) => x.tier === "Frontier")) expect(worstCaseUsd(p, m.id, longest)!).toBeGreaterThan(CHAT_LIMITS.perMessageUsd);
    }
  });
  it("does not guess when the price is unknown", () => {
    expect(worstCaseUsd("custom", "somebody/unknown-model", 100)).toBeNull();
  });
});
