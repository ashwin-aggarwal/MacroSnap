import { parseServingText } from "@/lib/library/amount";
import { documentSource, type DocumentFood, type NutritionDocument } from "@/lib/documents/types";
import type { FoodDraftData } from "@/lib/library/product";
import type { FoodDataSource } from "@/lib/library/types";
import { NUTRIENT_KEYS, type NutrientKey } from "@/lib/nutrients/registry";
import { scaleNutrients } from "@/lib/nutrition/math";
import type { NutrientMap, NutrientNumbers } from "@/lib/nutrition/types";
import type { SavedFood, SavedFoodInput } from "@/lib/saved-foods/service";

export const EDIT_MACROS = ["calories", "protein", "carbs", "fat"] as const;
export const EDIT_OTHERS = NUTRIENT_KEYS.filter((k) => !(EDIT_MACROS as readonly string[]).includes(k));

export interface IngredientDraft {
  key: string;
  name: string;
  quantity: string;
  unit: string;
  grams: string;
  foodReferenceId: string | null;
  nutrients: NutrientMap;
  /** Linked rows rescale from this when the amount changes. */
  base: { grams: number | null; quantity: number | null; nutrients: NutrientMap } | null;
}

export interface FoodDraft {
  name: string;
  brand: string;
  barcode: string;
  /** Comma separated. */
  aliases: string;
  kind: SavedFood["kind"];
  isStaple: boolean;
  isFavorite: boolean;
  servingLabel: string;
  servingGrams: string;
  servingMl: string;
  servingsPerRecipe: string;
  notes: string;
  ingredients: IngredientDraft[];
  /** Per serving; only used when there are no ingredients. */
  nutrients: NutrientMap;
  dataSource: FoodDataSource;
  sourceDetail: Record<string, unknown>;
  photoId: string | null;
  sourceMealId: string | null;
}

const str = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));
/** Empty or invalid input means unknown, never zero. */
export const num = (s: string): number | null => {
  const n = Number(s);
  return s.trim() === "" || !Number.isFinite(n) || n < 0 ? null : n;
};

let seq = 0;
export const emptyIngredient = (): IngredientDraft => ({ key: `new-${++seq}`, name: "", quantity: "", unit: "", grams: "", foodReferenceId: null, nutrients: {}, base: null });

export const blankDraft = (over: Partial<FoodDraft> = {}): FoodDraft => ({
  name: "", brand: "", barcode: "", aliases: "", kind: "food", isStaple: false, isFavorite: false, servingLabel: "1 serving", servingGrams: "", servingMl: "", servingsPerRecipe: "1",
  notes: "", ingredients: [], nutrients: {}, dataSource: "manual", sourceDetail: {}, photoId: null, sourceMealId: null, ...over,
});

const ingredientDrafts = (list: SavedFoodInput["ingredients"]): IngredientDraft[] =>
  list.map((i) => ({
    key: `i-${++seq}`,
    name: i.name,
    quantity: str(i.quantity),
    unit: i.unit ?? "",
    grams: str(i.grams),
    foodReferenceId: i.foodReferenceId,
    nutrients: i.nutrients,
    base: i.grams ? { grams: i.grams, quantity: i.quantity, nutrients: i.nutrients } : null,
  }));

export function draftOf(food: SavedFood): FoodDraft {
  return blankDraft({
    ...food,
    brand: food.brand ?? "",
    barcode: food.barcode ?? "",
    aliases: food.aliases.join(", "),
    servingGrams: str(food.servingGrams),
    servingMl: str(food.servingMl),
    servingsPerRecipe: String(food.servingsPerRecipe),
    notes: food.notes ?? "",
    ingredients: ingredientDrafts(food.ingredients),
  });
}

/** From a scan or product lookup. Packaged foods are usually bought again, so they start as staples. */
export function draftFromScan(d: FoodDraftData): FoodDraft {
  return blankDraft({ name: d.name, brand: d.brand ?? "", barcode: d.barcode ?? "", isStaple: true, servingLabel: d.servingLabel, servingGrams: str(d.servingGrams), servingMl: str(d.servingMl), nutrients: d.nutrients, dataSource: d.dataSource, sourceDetail: d.sourceDetail, photoId: d.photoId ?? null });
}

/** One line of a document, to correct before saving it. */
export function draftFromDocument(doc: NutritionDocument, row: number): FoodDraft {
  const f: DocumentFood = doc.foods[row];
  return blankDraft({ name: f.name, brand: f.brand ?? "", servingLabel: f.servingLabel, servingGrams: str(f.servingGrams), servingMl: str(f.servingMl), nutrients: f.nutrients, dataSource: "document", sourceDetail: documentSource(doc, row) });
}

export function draftFromMeal(i: SavedFoodInput): FoodDraft {
  return blankDraft({ name: i.name, kind: i.kind, servingLabel: i.servingLabel, servingGrams: str(i.servingGrams), servingMl: str(i.servingMl), nutrients: i.nutrients ?? {}, ingredients: ingredientDrafts(i.ingredients), dataSource: i.dataSource ?? "meal", sourceMealId: i.sourceMealId ?? null });
}

/** New label numbers for a food already in the library: keep its name, flags and notes. */
export function mergeScan(food: SavedFood, scan: FoodDraft): FoodDraft {
  const old = draftOf(food);
  return { ...old, servingLabel: scan.servingLabel, servingGrams: scan.servingGrams, servingMl: scan.servingMl, nutrients: scan.nutrients, ingredients: [], barcode: scan.barcode || old.barcode, dataSource: scan.dataSource, sourceDetail: scan.sourceDetail, photoId: scan.photoId };
}

export function fromPer100g(per100g: NutrientNumbers): NutrientMap {
  const map: NutrientMap = {};
  for (const k of NUTRIENT_KEYS) {
    const v = per100g[k];
    if (typeof v === "number") map[k] = { value: v, source: "database" };
  }
  return map;
}

export function withGrams(row: IngredientDraft, grams: string): IngredientDraft {
  const g = num(grams);
  return { ...row, grams, nutrients: row.base?.grams && g !== null ? scaleNutrients(row.base.nutrients, g / row.base.grams) : row.nutrients };
}

/** The amount follows the count when both were known to begin with. */
export function withQuantity(row: IngredientDraft, quantity: string): IngredientDraft {
  const q = num(quantity);
  const next = { ...row, quantity };
  if (q === null || !row.base?.quantity) return next;
  const factor = q / row.base.quantity;
  return row.base.grams ? withGrams(next, String(Math.round(row.base.grams * factor * 10) / 10)) : { ...next, nutrients: scaleNutrients(row.base.nutrients, factor) };
}

/** A hand-entered value replaces that nutrient; clearing it makes it unknown. */
export function withValue(map: NutrientMap, key: NutrientKey, input: string): NutrientMap {
  const next = { ...map };
  const v = num(input);
  if (v === null) delete next[key];
  else next[key] = { value: v, source: "user" };
  return next;
}

export const hasAiValues = (d: FoodDraft) => (d.ingredients.length ? d.ingredients.map((i) => i.nutrients) : [d.nutrients]).some((m) => Object.values(m).some((v) => v?.source === "ai"));

export function toBody(d: FoodDraft) {
  const serving = parseServingText(d.servingLabel);
  return {
    name: d.name.trim(),
    brand: d.brand.trim() || null,
    barcode: d.barcode.replace(/\D/g, "") || null,
    aliases: d.aliases.split(",").map((a) => a.trim()).filter(Boolean).slice(0, 10),
    kind: d.kind,
    isStaple: d.isStaple,
    isFavorite: d.isFavorite,
    servingLabel: d.servingLabel.trim() || "1 serving",
    servingAmount: serving.servingAmount,
    servingUnit: serving.servingUnit,
    servingGrams: num(d.servingGrams) || serving.servingGrams,
    servingMl: num(d.servingMl) || serving.servingMl,
    servingsPerRecipe: Math.min(100, Math.max(1, num(d.servingsPerRecipe) ?? 1)),
    notes: d.notes.trim() || null,
    ingredients: d.ingredients.map((i) => ({ name: i.name.trim(), quantity: num(i.quantity), unit: i.unit.trim() || null, grams: num(i.grams), foodReferenceId: i.foodReferenceId, nutrients: i.nutrients })),
    ...(d.ingredients.length === 0 ? { nutrients: d.nutrients } : {}),
    dataSource: d.kind === "recipe" && d.dataSource === "manual" ? ("recipe" as const) : d.dataSource,
    sourceDetail: d.sourceDetail,
    photoId: d.photoId,
    sourceMealId: d.sourceMealId,
    // Saving from this screen is the person's check. AI guesses can never be covered by it.
    verified: !hasAiValues(d),
  };
}
