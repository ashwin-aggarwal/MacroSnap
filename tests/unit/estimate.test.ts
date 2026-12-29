import { describe, it, expect } from "vitest";
import type { AiIngredient, AiMealEstimate } from "@/lib/ai/schema";
import type { FoodMatch } from "@/lib/food-db/search";
import { resolveEstimate, resolveGrams } from "@/lib/nutrition/estimate";

const match: FoodMatch = { id: "f1", description: "Test food", category: null, source: "test", score: 0.9, per100g: { calories: 200, protein: 10 }, portions: [{ label: "1 slice", grams: 30 }] };
const ing = (o: Partial<AiIngredient> = {}): AiIngredient => ({ name: "qzxv blorptang", quantity: 1, unit: "piece", grams: 150, preparation: null, confidence: 0.8, estimated_macros: null, ...o });
const est = (o: Partial<AiMealEstimate> = {}): AiMealEstimate => ({ is_food: true, title: "Meal", meal_type: null, ingredients: [ing()], assumptions: [], confidence: 0.7, clarifying_question: null, nutrition_label: null, ...o });
const none = async () => [];

describe("resolveEstimate", () => {
  it("uses label values times servings", async () => {
    const r = await resolveEstimate(
      est({ nutrition_label: { serving_size_text: "1 bar", serving_grams: 60, servings_consumed: 2, nutrients: [{ key: "protein", value: 20, unit: "g" }, { key: "Vitamin D", value: 400, unit: "IU" }] } }),
      async () => { throw new Error("matcher must not run for labels"); },
    );
    expect(r.usedLabel).toBe(true);
    expect(r.ingredients[0].grams).toBe(120);
    expect(r.totals.protein).toMatchObject({ value: 40, source: "label" });
    expect(r.totals.vitamin_d?.value).toBe(20);
    expect(r.totals.fiber?.value).toBeNull();
  });

  it("scales database values from per100g, ignoring AI macros", async () => {
    const r = await resolveEstimate(est({ ingredients: [ing({ estimated_macros: { calories: 1, protein: 1, carbs: 1, fat: 1 } })] }), async () => [match]);
    expect(r.totals.calories).toMatchObject({ value: 300, source: "database" });
    expect(r.totals.protein?.value).toBe(15);
    expect(r.ingredients[0].foodReferenceId).toBe("f1");
  });

  it("falls back to AI macros when nothing matches", async () => {
    const r = await resolveEstimate(est({ ingredients: [ing({ estimated_macros: { calories: 100, protein: 5, carbs: 6, fat: 7 } })] }), none);
    expect(r.totals.calories).toMatchObject({ value: 100, source: "ai" });
    expect(r.assumptions.some((a) => a.text.includes("AI estimate"))).toBe(true);
  });

  it("refuses an AI guess that is heavier or richer than the food", async () => {
    for (const estimated_macros of [{ calories: 700, protein: 20, carbs: 20, fat: 20 }, { calories: 300, protein: 40, carbs: 50, fat: 10 }]) {
      const r = await resolveEstimate(est({ ingredients: [ing({ grams: 69, estimated_macros })] }), none);
      expect(r.totals.calories?.value).toBeNull();
      expect(r.assumptions.some((a) => a.text.includes("did not fit its weight"))).toBe(true);
    }
  });

  it("leaves unmatched nutrients unknown", async () => {
    const r = await resolveEstimate(est(), none);
    expect(r.totals.protein?.value).toBeNull();
  });

  it("handles a non-food image", async () => {
    const r = await resolveEstimate(est({ is_food: false, ingredients: [] }), none);
    expect(r).toMatchObject({ isFood: false, ingredients: [], totals: {} });
  });
});

describe("resolveGrams", () => {
  it("prefers explicit grams, then mass, database portion, volume", () => {
    expect(resolveGrams(ing(), match).grams).toBe(150);
    expect(resolveGrams(ing({ grams: null, quantity: 2, unit: "oz" }), null).grams).toBe(56.7);
    expect(resolveGrams(ing({ grams: null, quantity: 2, unit: "slice" }), match).grams).toBe(60);
    expect(resolveGrams(ing({ grams: null, quantity: 1, unit: "cup" }), null).grams).toBe(237);
    expect(resolveGrams(ing({ grams: null, quantity: 1, unit: "handful" }), null).grams).toBeNull();
    expect(resolveGrams(ing({ grams: null, quantity: null }), null).grams).toBeNull();
  });
});
