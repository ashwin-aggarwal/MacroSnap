import { NUTRIENT_KEYS, type NutrientKey } from "@/lib/nutrients/registry";
import { scaleNutrients } from "@/lib/nutrition/math";
import type { NutrientMap, NutrientNumbers } from "@/lib/nutrition/types";
import type { SavedFood } from "@/lib/saved-foods/service";

export const EDIT_MACROS = ["calories", "protein", "carbs", "fat"] as const;

export interface IngredientDraft {
  key: string;
  name: string;
  quantity: string;
  unit: string;
  grams: string;
  foodReferenceId: string | null;
  nutrients: NutrientMap;
  /** Database-linked rows rescale from this when grams change. */
  base: { grams: number; nutrients: NutrientMap } | null;
}

export interface FoodDraft {
  name: string;
  kind: SavedFood["kind"];
  servingLabel: string;
  servingGrams: string;
  servingsPerRecipe: string;
  notes: string;
  ingredients: IngredientDraft[];
  /** Per serving; only used when there are no ingredients. */
  nutrients: NutrientMap;
}

const str = (n: number | null) => (n === null ? "" : String(n));
/** Empty or invalid input means unknown, never zero. */
export const num = (s: string): number | null => {
  const n = Number(s);
  return s.trim() === "" || !Number.isFinite(n) || n < 0 ? null : n;
};

let seq = 0;
export const emptyIngredient = (): IngredientDraft => ({ key: `new-${++seq}`, name: "", quantity: "", unit: "", grams: "", foodReferenceId: null, nutrients: {}, base: null });

export function draftOf(food: SavedFood | null): FoodDraft {
  if (!food) return { name: "", kind: "food", servingLabel: "1 serving", servingGrams: "", servingsPerRecipe: "1", notes: "", ingredients: [], nutrients: {} };
  return {
    name: food.name,
    kind: food.kind,
    servingLabel: food.servingLabel,
    servingGrams: str(food.servingGrams),
    servingsPerRecipe: String(food.servingsPerRecipe),
    notes: food.notes ?? "",
    nutrients: food.nutrients,
    ingredients: food.ingredients.map((i) => ({
      key: i.id,
      name: i.name,
      quantity: str(i.quantity),
      unit: i.unit ?? "",
      grams: str(i.grams),
      foodReferenceId: i.foodReferenceId,
      nutrients: i.nutrients,
      base: i.foodReferenceId && i.grams ? { grams: i.grams, nutrients: i.nutrients } : null,
    })),
  };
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
  return { ...row, grams, nutrients: row.base && g !== null ? scaleNutrients(row.base.nutrients, g / row.base.grams) : row.nutrients };
}

/** A hand-entered value replaces that nutrient; clearing it makes it unknown. */
export function withValue(map: NutrientMap, key: NutrientKey, input: string): NutrientMap {
  const next = { ...map };
  const v = num(input);
  if (v === null) delete next[key];
  else next[key] = { value: v, source: "user" };
  return next;
}

export function toBody(d: FoodDraft) {
  return {
    name: d.name.trim(),
    kind: d.kind,
    servingLabel: d.servingLabel.trim() || "1 serving",
    servingGrams: num(d.servingGrams),
    servingsPerRecipe: Math.min(100, Math.max(1, num(d.servingsPerRecipe) ?? 1)),
    notes: d.notes.trim() || null,
    ingredients: d.ingredients.map((i) => ({ name: i.name.trim(), quantity: num(i.quantity), unit: i.unit.trim() || null, grams: num(i.grams), foodReferenceId: i.foodReferenceId, nutrients: i.nutrients })),
    ...(d.ingredients.length === 0 ? { nutrients: d.nutrients } : {}),
  };
}
