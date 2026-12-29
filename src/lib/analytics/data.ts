import type { NutrientKey } from "@/lib/nutrients/registry";
import { parseTotals } from "@/lib/nutrition/math";
import type { AggregatedTotals, NutrientMap, NutrientSource } from "@/lib/nutrition/types";
import type { MealType } from "@/lib/time";
import { dateRange } from "@/lib/time";

/** A compact, analysis-ready view of the journal for a date range. */
export interface AnalyticsIngredient {
  name: string;
  normalizedName: string;
  grams: number | null;
  foodReferenceId: string | null;
  category: string | null;
  included: boolean;
  nutrients: NutrientMap;
}

export interface AnalyticsMeal {
  id: string;
  localDate: string;
  localTime: string;
  mealType: MealType | null;
  title: string;
  totals: AggregatedTotals;
  portionMultiplier: number;
  isDemo: boolean;
  ingredients: AnalyticsIngredient[];
}

export interface JournalSlice {
  startDate: string;
  endDate: string;
  /** Every calendar day in the range. */
  days: string[];
  /** Days with at least one meal. */
  loggedDays: string[];
  meals: AnalyticsMeal[];
}

export function normalizeFoodName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\b(cooked|raw|fresh|grilled|roasted|baked|fried|boiled|steamed|large|medium|small|sliced|chopped|diced|plain|whole|of|the|a|an|with|and)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/s$/, "");
}

export function buildSlice(startDate: string, endDate: string, meals: AnalyticsMeal[]): JournalSlice {
  const days = dateRange(startDate, endDate);
  const logged = new Set(meals.map((m) => m.localDate));
  return { startDate, endDate, days, loggedDays: days.filter((d) => logged.has(d)), meals: [...meals].sort((a, b) => (a.localDate + a.localTime).localeCompare(b.localDate + b.localTime)) };
}

/** Narrow a slice to a sub-range without re-querying. */
export function subSlice(slice: JournalSlice, startDate: string, endDate: string): JournalSlice {
  return buildSlice(
    startDate,
    endDate,
    slice.meals.filter((m) => m.localDate >= startDate && m.localDate <= endDate),
  );
}

/** Build an AnalyticsMeal from raw database rows (kept here so tests can construct slices without a database). */
export function mealFromRows(
  meal: { id: string; local_date: string; local_time: string; meal_type: string | null; title: string; totals: unknown; portion_multiplier: number | string; is_demo: boolean },
  ingredients: { id: string; name: string; grams: number | string | null; food_reference_id: string | null; included: boolean }[],
  nutrientRows: { ingredient_id: string; nutrient_key: string; value: number | string | null; source: string }[],
  categoryOf: (foodReferenceId: string | null) => string | null,
): AnalyticsMeal {
  const byIng = new Map<string, NutrientMap>();
  for (const n of nutrientRows) {
    const m = byIng.get(n.ingredient_id) ?? {};
    m[n.nutrient_key as NutrientKey] = { value: n.value === null ? null : Number(n.value), source: n.source as NutrientSource };
    byIng.set(n.ingredient_id, m);
  }
  return {
    id: meal.id,
    localDate: meal.local_date,
    localTime: meal.local_time,
    mealType: (meal.meal_type as MealType | null) ?? null,
    title: meal.title,
    totals: parseTotals(meal.totals),
    portionMultiplier: Number(meal.portion_multiplier),
    isDemo: meal.is_demo,
    ingredients: ingredients.map((i) => ({
      name: i.name,
      normalizedName: normalizeFoodName(i.name),
      grams: i.grams === null ? null : Number(i.grams),
      foodReferenceId: i.food_reference_id,
      category: categoryOf(i.food_reference_id),
      included: i.included,
      nutrients: byIng.get(i.id) ?? {},
    })),
  };
}
