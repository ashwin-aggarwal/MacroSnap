import type { AnalyticsMeal } from "@/lib/analytics/data";
import { normalizeFoodName } from "@/lib/analytics/data";
import { aggregateIngredients, numbersToMap } from "@/lib/nutrition/math";
import type { NutrientNumbers } from "@/lib/nutrition/types";
import type { MealType } from "@/lib/time";

let n = 0;
export function meal(
  localDate: string,
  title: string,
  foods: { name: string; nutrients: NutrientNumbers; grams?: number; category?: string }[],
  opts: { time?: string; type?: MealType; multiplier?: number } = {},
): AnalyticsMeal {
  const ingredients = foods.map((f) => ({
    name: f.name,
    normalizedName: normalizeFoodName(f.name),
    grams: f.grams ?? 100,
    foodReferenceId: null,
    category: f.category ?? null,
    included: true,
    nutrients: numbersToMap(f.nutrients, "database"),
  }));
  return {
    id: `meal-${++n}`,
    localDate,
    localTime: opts.time ?? "12:00:00",
    mealType: opts.type ?? "lunch",
    title,
    totals: aggregateIngredients(ingredients.map((i) => ({ ...i, quantity: null, unit: null, gramsSource: "database" as const }))),
    portionMultiplier: opts.multiplier ?? 1,
    isDemo: false,
    ingredients,
  };
}
