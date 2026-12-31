import { describe, expect, it } from "vitest";
import type { AiIngredient, AiMealEstimate } from "@/lib/ai/schema";
import { missingWords } from "@/lib/food-db/search";
import { parseQuantity, parseServingText, scaleServing, servingsFor, servingsForIngredient, unitsFor } from "@/lib/library/amount";
import { coversPick, matchLibrary, parseKnownMeal } from "@/lib/library/match";
import { canonicalBarcode, expandUpcE, fromOpenFoodFacts, isValidBarcode, labelRows, labelWarnings } from "@/lib/library/product";
import type { LibraryFood } from "@/lib/library/types";
import { estimateFromLibrary, resolveEstimate } from "@/lib/nutrition/estimate";

let id = 0;
const food = (o: Partial<LibraryFood> = {}): LibraryFood => ({
  id: `f${++id}`, name: "Whole milk", brand: null, aliases: [], isStaple: false, verified: true, version: 1,
  servingLabel: "1 cup (240ml)", servingAmount: 1, servingUnit: "cup", servingGrams: null, servingMl: 240,
  nutrients: { calories: { value: 150, source: "label" }, protein: { value: 8, source: "label" } }, ...o,
});
const bar = food({ name: "Protein bar", brand: "Acme", servingLabel: "1 bar (60g)", servingUnit: "bar", servingGrams: 60, servingMl: null });
const cookies = food({ name: "Cookies", servingLabel: "3 cookies (30g)", servingAmount: 3, servingUnit: "cookies", servingGrams: 30, servingMl: null });

describe("unit conversion", () => {
  it("reads printed serving sizes", () => {
    expect(parseServingText("2/3 cup (55g)")).toEqual({ servingAmount: 0.667, servingUnit: "cup", servingGrams: 55, servingMl: null });
    expect(parseServingText("8 fl oz (240 mL)")).toEqual({ servingAmount: 8, servingUnit: "fl oz", servingGrams: null, servingMl: 240 });
    expect(parseServingText("About 28 chips (28 g)")).toMatchObject({ servingAmount: 28, servingUnit: "chips", servingGrams: 28 });
    expect(parseServingText("1½ cups (12,5 g)")).toMatchObject({ servingAmount: 1.5, servingGrams: 12.5 });
    expect(parseServingText("1 container")).toMatchObject({ servingAmount: 1, servingUnit: "container", servingGrams: null });
    expect(parseServingText(null).servingGrams).toBeNull();
  });
  it("parses quantities", () => {
    expect(parseQuantity("1 1/2")).toBe(1.5);
    expect(parseQuantity("½")).toBe(0.5);
    expect(parseQuantity("1/0")).toBeNull();
    expect(parseQuantity("some")).toBeNull();
  });
  it("converts amounts to servings only when it can be exact", () => {
    const milk = food();
    expect(servingsFor(milk, 0.5, "cup")).toBeCloseTo(0.5, 6);
    expect(servingsFor(milk, 120, "ml")).toBe(0.5);
    expect(servingsFor(milk, 2, "serving")).toBe(2);
    // No weight is known for this milk, so grams are refused rather than guessed.
    expect(servingsFor(milk, 100, "g")).toBeNull();
    expect(servingsFor(milk, 2, null)).toBeNull();
    expect(servingsFor(bar, 90, "g")).toBe(1.5);
    expect(servingsFor(bar, 1, "oz")).toBeCloseTo(0.4725, 3);
    expect(servingsFor(cookies, 6, "cookie")).toBe(2);
    expect(servingsFor(cookies, 6, null)).toBe(2);
    expect(servingsFor(bar, 0, "bar")).toBeNull();
    expect(servingsFor(food({ servingUnit: "box", servingMl: null }), 2, "boxes")).toBe(2);
  });
  it("offers only units that convert", () => {
    for (const f of [food(), bar, cookies]) for (const u of unitsFor(f)) expect(servingsFor(f, 1, u)).not.toBeNull();
    expect(unitsFor(food())).not.toContain("g");
  });
  it("uses the estimated portion of an ingredient", () => {
    expect(servingsForIngredient(bar, { grams: 30, quantity: 1, unit: "piece" })).toEqual({ servings: 0.5, note: null });
    expect(servingsForIngredient(food(), { grams: 120, quantity: null, unit: null })?.note).toMatch(/1 g per ml/);
    expect(servingsForIngredient(food({ servingMl: null, servingUnit: "carton" }), { grams: 120, quantity: 1, unit: "cup" })).toBeNull();
  });
});

describe("portion scaling", () => {
  it("scales known values and never invents unknown ones", () => {
    const r = scaleServing(food({ servingGrams: 244, nutrients: { calories: { value: 150, source: "label" }, iron: { value: null, source: "unknown" } } }), 1.5);
    expect(r.nutrients.calories).toEqual({ value: 225, source: "label" });
    expect(r.nutrients.iron?.value).toBeNull();
    expect(r.nutrients.fiber).toBeUndefined();
    expect(r.grams).toBe(366);
  });
});

describe("matching", () => {
  const whole = food({ brand: "Fairlife" });
  const skim = food({ name: "Skim milk" });
  it("does not guess between products, or use an unmarked one for a general name", () => {
    expect(matchLibrary("milk", [whole, skim])).toMatchObject({ food: null, candidates: [whole, skim] });
    expect(matchLibrary("milk", [whole])).toMatchObject({ food: null, candidates: [whole] });
  });
  it("uses an exact name, a staple, or the one named in the note", () => {
    expect(matchLibrary("milk, whole", [whole, skim]).food).toBe(whole);
    const staple = { ...whole, isStaple: true };
    expect(matchLibrary("milk", [staple, skim]).food).toBe(staple);
    expect(matchLibrary("milk", [staple, skim], "coffee with skim milk").food).toBe(skim);
    expect(matchLibrary("milk", [whole, skim], "cereal and fairlife milk").food).toBe(whole);
    // The brand is in the note but the ingredient came back as another kind: ask, never assume.
    const powder = food({ name: "Vanilla protein powder", brand: "Acme" });
    expect(matchLibrary("whey protein powder", [powder], "one scoop of my acme protein powder")).toEqual({ food: null, candidates: [powder] });
    expect(matchLibrary("almond milk", [whole], "fairlife milk in coffee, then a cup of almond milk")).toEqual({ food: null, candidates: [] });
    expect(coversPick("Fairlife whole milk (120 ml)", whole)).toBe(true);
    expect(matchLibrary("moo juice", [{ ...whole, aliases: ["Moo juice"] }]).food?.id).toBe(whole.id);
  });
  it("two staples of one kind need a person to decide", () => {
    expect(matchLibrary("milk", [{ ...whole, isStaple: true }, { ...skim, isStaple: true }]).food).toBeNull();
  });
  it("keeps different foods apart", () => {
    const staple = { ...whole, isStaple: true };
    for (const other of ["almond milk", "oat milk", "milk chocolate", "skim milk", "buttermilk"]) expect(matchLibrary(other, [staple]).food, other).toBeNull();
    expect(matchLibrary("milk", [food({ name: "Milk chocolate bar", isStaple: true })])).toEqual({ food: null, candidates: [] });
  });
  it("does not trust unchecked foods silently", () => {
    expect(matchLibrary("whole milk", [{ ...whole, verified: false }])).toMatchObject({ food: null, candidates: [{ id: whole.id }] });
  });
});

describe("AI-free notes", () => {
  const milk = food();
  it("understands saved foods with amounts", () => {
    expect(parseKnownMeal("I had 1/2 cup of whole milk, and 2 protein bars.", [milk, bar])?.map((k) => k.servings)).toEqual([0.5, 2].map((n) => expect.closeTo(n, 3)));
    expect(parseKnownMeal("a protein bar", [bar])?.[0].servings).toBe(1);
  });
  it("hands over to the AI if anything is unclear", () => {
    expect(parseKnownMeal("2 protein bars and a banana", [bar])).toBeNull();
    expect(parseKnownMeal("some whole milk", [milk])).toBeNull();
    expect(parseKnownMeal("2 whole milk", [milk])).toBeNull();
    expect(parseKnownMeal("half of my protein bar with coffee", [bar])).toBeNull();
    expect(parseKnownMeal("1 protein bar", [bar, food({ name: "Protein bar", brand: "Other" })])).toBeNull();
    expect(parseKnownMeal("1 protein bar", [{ ...bar, verified: false }])).toBeNull();
  });
});

describe("labels and products", () => {
  it("normalises label rows and leaves the rest unknown", () => {
    const n = labelRows([{ key: "Total Fat", value: 8, unit: "g" }, { key: "Calories", value: 230, unit: "" }, { key: "vitamin_d", value: 80, unit: "IU" }, { key: "sodium", value: 0.16, unit: "g" }, { key: "caffeine", value: 9, unit: "mg" }, { key: "iron", value: 10, unit: "%" }]);
    expect(n).toEqual({ fat: { value: 8, source: "label" }, calories: { value: 230, source: "label" }, vitamin_d: { value: 2, source: "label" }, sodium: { value: 160, source: "label" } });
  });
  it("flags labels whose arithmetic does not work", () => {
    const s = parseServingText("55 g");
    const good = labelRows([["calories", 230], ["protein", 3], ["carbs", 37], ["fat", 8], ["sugar", 12]].map(([key, value]) => ({ key: String(key), value: Number(value), unit: key === "calories" ? "kcal" : "g" })));
    expect(labelWarnings(good, { servingLabel: "", ...s })).toEqual([]);
    expect(labelWarnings({ ...good, calories: { value: 23, source: "label" } }, { servingLabel: "", ...s })[0]).toMatch(/don't fit/);
    expect(labelWarnings({ ...good, sugar: { value: 120, source: "label" } }, { servingLabel: "", ...s }).join()).toMatch(/Sugar/);
  });
  it("checks barcode digits", () => {
    expect(isValidBarcode("3017620422003")).toBe(true);
    expect(isValidBarcode("3017620422004")).toBe(false);
    expect(isValidBarcode("036000291452")).toBe(true);
    expect(expandUpcE("04252614")).toBe("042100005264");
    expect(canonicalBarcode("0036000291452")).toBe("036000291452");
  });
  it("reads Open Food Facts per 100 g into one serving", () => {
    const d = fromOpenFoodFacts({ product_name: "Spread", brands: "Acme, Other", serving_size: "15 g", serving_quantity: "15", nutriments: { "energy-kcal_100g": 539, proteins_100g: 6.3, sodium_100g: 0.0428, "vitamin-d_100g": 0.000005 } }, "3017620422003")!;
    expect(d).toMatchObject({ name: "Spread", brand: "Acme", servingGrams: 15, servingMl: null });
    expect(d.nutrients).toEqual({ calories: { value: 80.9, source: "database" }, protein: { value: 0.945, source: "database" }, sodium: { value: 6.42, source: "database" }, vitamin_d: { value: 0.75, source: "database" } });
    expect(fromOpenFoodFacts({ product_name: "Juice", serving_size: "250 ml", serving_quantity: 250, serving_quantity_unit: "ml", nutriments: { sugars_100g: 10 } }, "1")).toMatchObject({ servingMl: 250, servingGrams: null, nutrients: { sugar: { value: 25 } } });
    expect(fromOpenFoodFacts({}, "1")).toBeNull();
  });
});

describe("estimates with a library", () => {
  const ing = (o: Partial<AiIngredient> = {}): AiIngredient => ({ name: "milk", quantity: 1, unit: "cup", grams: 244, preparation: null, confidence: 0.8, estimated_macros: { calories: 999, protein: 99, carbs: 99, fat: 99 }, ...o });
  const est = (...ingredients: AiIngredient[]): AiMealEstimate => ({ is_food: true, title: "Meal", meal_type: null, ingredients, assumptions: [], confidence: 0.7, clarifying_question: null, nutrition_label: null });
  const none = async () => [];
  const staple = food({ brand: "Fairlife", isStaple: true, version: 3 });

  it("takes verified values over database and AI values", async () => {
    const r = await resolveEstimate(est(ing()), async () => { throw new Error("must not look elsewhere"); }, { foods: [staple], picks: [], note: null });
    expect(r.ingredients[0]).toMatchObject({ savedFoodId: staple.id, savedFoodVersion: 3, lookup: "library" });
    expect(r.totals.calories).toMatchObject({ value: 150, source: "label" });
    expect(r.totals.fiber?.value).toBeNull();
  });
  it("asks instead of choosing when several fit", async () => {
    const r = await resolveEstimate(est(ing()), none, { foods: [food(), food({ name: "Skim milk" })], picks: [], note: null });
    expect(r.ingredients[0].savedFoodId).toBeUndefined();
    expect(r.ingredients[0].libraryCandidates.map((c) => c.name)).toEqual(["Whole milk", "Skim milk"]);
    // The meal still gets numbers straight away, from the USDA list rather than the AI's guess.
    expect(r.ingredients[0].lookup).toBe("usda_list");
  });
  it("uses the person's amount for a ticked staple, once", async () => {
    const r = await resolveEstimate(est(ing(), ing({ name: "granola", grams: 50 })), none, { foods: [staple], picks: [{ id: staple.id, quantity: 0.5, unit: "cup" }], note: null });
    expect(r.ingredients.filter((i) => i.savedFoodId)).toHaveLength(1);
    expect(r.ingredients[0].nutrients.calories?.value).toBe(75);
    expect(r.ingredients[0].gramsSource).toBe("user");
  });
  it("adds a ticked staple the estimate missed, and says the amount was assumed", async () => {
    const r = await resolveEstimate(est(ing({ name: "granola" })), none, { foods: [staple], picks: [{ id: staple.id, quantity: null, unit: null }], note: null });
    expect(r.ingredients).toHaveLength(2);
    expect(r.assumptions.some((a) => a.text.includes("no amount was given"))).toBe(true);
  });
  it("does not use a saved food when the amount cannot be converted", async () => {
    const jar = food({ name: "Milk", isStaple: true, servingUnit: "carton", servingMl: null });
    const r = await resolveEstimate(est(ing()), none, { foods: [jar], picks: [], note: null });
    expect(r.ingredients[0].savedFoodId).toBeUndefined();
    expect(r.ingredients[0].libraryCandidates[0].id).toBe(jar.id);
  });
  it("builds a whole meal without AI", () => {
    const r = estimateFromLibrary([{ food: staple, servings: 0.5, quantity: 0.5, unit: "cup" }, { food: bar, servings: 2, quantity: 2, unit: null }]);
    expect(r.totals.calories?.value).toBe(375);
    expect(r.title).toBe("Fairlife Whole milk and Acme Protein bar");
  });
  it("flags a loose database match", async () => {
    expect(missingWords("fortune cookie", "Cookies, oatmeal, commercially prepared")).toEqual(["fortune"]);
    expect(missingWords("white rice, cooked", "Rice, white, long-grain, regular, cooked")).toEqual([]);
    expect(missingWords("chicken breast, grilled", "Chicken, broilers or fryers, breast, meat only, cooked, roasted")).toEqual([]);
    const r = await resolveEstimate(est(ing({ name: "dragonfruit cookie", grams: 8 })));
    expect(r.assumptions.some((a) => a.text.includes('No exact match for "dragonfruit cookie"'))).toBe(true);
  });
});
