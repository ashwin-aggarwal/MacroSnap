import { NUTRIENTS, type NutrientKey } from "@/lib/nutrients/registry";
import { referenceValueFor } from "@/lib/nutrients/reference";
import { roundNutrient } from "@/lib/nutrients/units";
import { percentOfReference, sumTotals, totalCoverage, totalValue } from "@/lib/nutrition/math";
import type { AggregatedTotals } from "@/lib/nutrition/types";
import type { MealType } from "@/lib/time";
import { normalizeFoodName, type AnalyticsMeal, type JournalSlice } from "./data";

/**
 * Deterministic analytics. Every function here is pure, costs no inference,
 * and treats unlogged days as unknown rather than zero.
 */

export interface DayTotals {
  date: string;
  mealCount: number;
  totals: AggregatedTotals;
}

export function dailyTotals(slice: JournalSlice): DayTotals[] {
  const byDay = new Map<string, AnalyticsMeal[]>();
  for (const m of slice.meals) byDay.set(m.localDate, [...(byDay.get(m.localDate) ?? []), m]);
  return slice.loggedDays.map((date) => {
    const meals = byDay.get(date) ?? [];
    return { date, mealCount: meals.length, totals: sumTotals(meals.map((m) => m.totals)) };
  });
}

/** Series for charts: one point per calendar day; null where nothing was logged. */
export function dailySeries(slice: JournalSlice, key: NutrientKey): { date: string; value: number | null; logged: boolean; coverage: number }[] {
  const map = new Map(dailyTotals(slice).map((d) => [d.date, d]));
  return slice.days.map((date) => {
    const d = map.get(date);
    return { date, value: d ? totalValue(d.totals, key) : null, logged: !!d, coverage: d ? totalCoverage(d.totals, key) : 0 };
  });
}

export interface NutrientAverage {
  key: NutrientKey;
  /** Mean per logged day with a known value. */
  average: number | null;
  loggedDays: number;
  daysWithValue: number;
  totalDays: number;
  /** Mean coverage across logged days (0..1). */
  coverage: number;
  min: number | null;
  max: number | null;
}

export function nutrientAverage(slice: JournalSlice, key: NutrientKey): NutrientAverage {
  const days = dailyTotals(slice);
  const values = days.map((d) => totalValue(d.totals, key)).filter((v): v is number => v !== null);
  const coverage = days.length ? days.reduce((s, d) => s + totalCoverage(d.totals, key), 0) / days.length : 0;
  return {
    key,
    average: values.length ? roundNutrient(values.reduce((a, b) => a + b, 0) / values.length) : null,
    loggedDays: days.length,
    daysWithValue: values.length,
    totalDays: slice.days.length,
    coverage,
    min: values.length ? Math.min(...values) : null,
    max: values.length ? Math.max(...values) : null,
  };
}

export interface Contributor {
  name: string;
  total: number;
  share: number;
  occurrences: number;
  mealIds: string[];
}

/** Which foods contributed most of a nutrient over the slice (grouped by normalised ingredient name). */
export function nutrientContributors(slice: JournalSlice, key: NutrientKey, limit = 8): Contributor[] {
  const acc = new Map<string, { name: string; total: number; occurrences: number; mealIds: Set<string> }>();
  let grand = 0;
  for (const meal of slice.meals) {
    for (const ing of meal.ingredients) {
      if (!ing.included) continue;
      const v = ing.nutrients[key]?.value;
      if (v === null || v === undefined) continue;
      const scaled = v * meal.portionMultiplier;
      grand += scaled;
      const entry = acc.get(ing.normalizedName) ?? { name: ing.name, total: 0, occurrences: 0, mealIds: new Set<string>() };
      entry.total += scaled;
      entry.occurrences += 1;
      entry.mealIds.add(meal.id);
      acc.set(ing.normalizedName, entry);
    }
  }
  return [...acc.values()]
    .sort((a, b) => b.total - a.total)
    .slice(0, limit)
    .map((e) => ({ name: e.name, total: roundNutrient(e.total), share: grand > 0 ? e.total / grand : 0, occurrences: e.occurrences, mealIds: [...e.mealIds] }));
}

export interface FoodFrequency {
  name: string;
  normalizedName: string;
  count: number;
  mealIds: string[];
  lastEaten: string;
  firstEaten: string;
}

/** How often each ingredient appears (once per meal). */
export function foodFrequency(slice: JournalSlice, limit = 15): FoodFrequency[] {
  const acc = new Map<string, FoodFrequency>();
  for (const meal of slice.meals) {
    const seen = new Set<string>();
    for (const ing of meal.ingredients) {
      if (!ing.included || seen.has(ing.normalizedName) || !ing.normalizedName) continue;
      seen.add(ing.normalizedName);
      const e = acc.get(ing.normalizedName) ?? { name: ing.name, normalizedName: ing.normalizedName, count: 0, mealIds: [], lastEaten: meal.localDate, firstEaten: meal.localDate };
      e.count += 1;
      e.mealIds.push(meal.id);
      if (meal.localDate > e.lastEaten) e.lastEaten = meal.localDate;
      if (meal.localDate < e.firstEaten) e.firstEaten = meal.localDate;
      acc.set(ing.normalizedName, e);
    }
  }
  return [...acc.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, limit);
}

/** Meals that repeat, grouped by normalised title. */
export function repeatedMeals(slice: JournalSlice, limit = 10): { title: string; count: number; mealIds: string[] }[] {
  const acc = new Map<string, { title: string; count: number; mealIds: string[] }>();
  for (const m of slice.meals) {
    const k = m.title.toLowerCase().trim();
    if (!k) continue;
    const e = acc.get(k) ?? { title: m.title, count: 0, mealIds: [] };
    e.count += 1;
    e.mealIds.push(m.id);
    acc.set(k, e);
  }
  return [...acc.values()].filter((e) => e.count > 1).sort((a, b) => b.count - a.count).slice(0, limit);
}

export interface VarietyStats {
  distinctFoods: number;
  mealCount: number;
  loggedDays: number;
  distinctPerLoggedDay: number | null;
  distinctCategories: number;
}

export function foodVariety(slice: JournalSlice): VarietyStats {
  const foods = new Set<string>();
  const cats = new Set<string>();
  for (const m of slice.meals)
    for (const i of m.ingredients) {
      if (!i.included) continue;
      if (i.normalizedName) foods.add(i.normalizedName);
      if (i.category) cats.add(i.category);
    }
  return {
    distinctFoods: foods.size,
    mealCount: slice.meals.length,
    loggedDays: slice.loggedDays.length,
    distinctPerLoggedDay: slice.loggedDays.length ? roundNutrient(foods.size / slice.loggedDays.length) : null,
    distinctCategories: cats.size,
  };
}

/** Foods eaten at least `minPrior` times in the earlier slice but absent from the recent one. */
export function stoppedEating(earlier: JournalSlice, recent: JournalSlice, minPrior = 2): FoodFrequency[] {
  const recentNames = new Set(foodFrequency(recent, 1000).map((f) => f.normalizedName));
  return foodFrequency(earlier, 1000).filter((f) => f.count >= minPrior && !recentNames.has(f.normalizedName));
}

export function mealsRankedBy(slice: JournalSlice, key: NutrientKey, limit = 5): { meal: AnalyticsMeal; value: number }[] {
  return slice.meals
    .map((meal) => ({ meal, value: totalValue(meal.totals, key) }))
    .filter((x): x is { meal: AnalyticsMeal; value: number } => x.value !== null)
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
}

export function mealsByType(slice: JournalSlice): Record<MealType | "unknown", number> {
  const out: Record<MealType | "unknown", number> = { breakfast: 0, lunch: 0, dinner: 0, snack: 0, other: 0, unknown: 0 };
  for (const m of slice.meals) out[m.mealType ?? "unknown"] += 1;
  return out;
}

export function mealsByHour(slice: JournalSlice): { hour: number; count: number }[] {
  const counts = new Array(24).fill(0) as number[];
  for (const m of slice.meals) counts[Number(m.localTime.slice(0, 2))] += 1;
  return counts.map((count, hour) => ({ hour, count }));
}

export function usualFoodsForMealType(slice: JournalSlice, type: MealType, limit = 8): FoodFrequency[] {
  const sub: JournalSlice = { ...slice, meals: slice.meals.filter((m) => m.mealType === type) };
  return foodFrequency(sub, limit);
}

/** Reference coverage with explicit insufficient-data states. */
export type CoverageStatus = "insufficient_data" | "below" | "near" | "met" | "above_limit" | "no_reference";

export interface ReferenceCoverage {
  key: NutrientKey;
  name: string;
  unit: string;
  average: number | null;
  reference: number | null;
  referenceSource: "custom" | "system" | null;
  isLimit: boolean;
  percent: number | null;
  status: CoverageStatus;
  loggedDays: number;
  daysWithValue: number;
  coverage: number;
  note: string;
}

export interface CoverageOptions {
  referenceSystem: string;
  customTargets?: Partial<Record<NutrientKey, number>>;
  /** Minimum logged days before a conclusion is drawn. */
  minLoggedDays?: number;
  /** Minimum mean data coverage (0..1) before a conclusion is drawn. */
  minCoverage?: number;
}

export function referenceCoverage(slice: JournalSlice, key: NutrientKey, opts: CoverageOptions): ReferenceCoverage {
  const avg = nutrientAverage(slice, key);
  const ref = referenceValueFor(key, opts.referenceSystem, opts.customTargets);
  const minDays = opts.minLoggedDays ?? 3;
  const minCov = opts.minCoverage ?? 0.6;
  const def = NUTRIENTS[key];
  const base = {
    key,
    name: def.name,
    unit: def.unit,
    average: avg.average,
    reference: ref?.value ?? null,
    referenceSource: ref?.source ?? null,
    isLimit: ref?.isLimit ?? false,
    loggedDays: avg.loggedDays,
    daysWithValue: avg.daysWithValue,
    coverage: avg.coverage,
  };
  if (!ref) return { ...base, percent: null, status: "no_reference", note: "No reference amount is defined for this nutrient." };
  const percent = percentOfReference(avg.average, ref.value);
  if (avg.loggedDays < minDays || avg.daysWithValue === 0) {
    return { ...base, percent, status: "insufficient_data", note: `Only ${avg.loggedDays} day${avg.loggedDays === 1 ? "" : "s"} logged in this range; at least ${minDays} are needed.` };
  }
  if (avg.coverage < minCov) {
    return { ...base, percent, status: "insufficient_data", note: `${def.name} data is missing for about ${Math.round((1 - avg.coverage) * 100)}% of the logged food, so recorded intake is likely incomplete.` };
  }
  if (percent === null) return { ...base, percent, status: "insufficient_data", note: "No values were recorded for this nutrient." };
  if (ref.isLimit) {
    if (percent > 100) return { ...base, percent, status: "above_limit", note: `Recorded intake averaged above the ${ref.source === "custom" ? "custom" : "reference"} amount.` };
    return { ...base, percent, status: "met", note: "Recorded intake averaged within the reference amount." };
  }
  if (percent < 70) return { ...base, percent, status: "below", note: `Recorded intake averaged ${Math.round(percent)}% of the ${ref.source === "custom" ? "custom target" : "reference amount"}. Unlogged food is not counted.` };
  if (percent < 100) return { ...base, percent, status: "near", note: `Recorded intake averaged ${Math.round(percent)}% of the reference amount.` };
  return { ...base, percent, status: "met", note: "Recorded intake met or exceeded the reference amount." };
}

export interface GapInsight {
  key: NutrientKey;
  name: string;
  sevenDay: ReferenceCoverage;
  thirtyDay: ReferenceCoverage;
  /** Only "possible_gap" when both windows agree and data is sufficient. */
  verdict: "possible_gap" | "watch" | "insufficient_data" | "fine";
  message: string;
  topContributors: Contributor[];
}

/**
 * Nutritional gap detection. Language is deliberately cautious: a food log
 * cannot diagnose a deficiency, so the output describes recorded intake only.
 */
export function gapInsights(seven: JournalSlice, thirty: JournalSlice, keys: NutrientKey[], opts: CoverageOptions): GapInsight[] {
  const out: GapInsight[] = [];
  for (const key of keys) {
    const s7 = referenceCoverage(seven, key, { ...opts, minLoggedDays: opts.minLoggedDays ?? 3 });
    const s30 = referenceCoverage(thirty, key, { ...opts, minLoggedDays: Math.max(opts.minLoggedDays ?? 3, 7) });
    if (s7.isLimit) continue;
    let verdict: GapInsight["verdict"];
    let message: string;
    if (s7.status === "insufficient_data" && s30.status === "insufficient_data") {
      verdict = "insufficient_data";
      message = `There is insufficient data to assess ${s7.name}. ${s30.note}`;
    } else if (s7.status === "below" && s30.status === "below") {
      verdict = "possible_gap";
      message = `${s7.name} may be underrepresented in your food journal: recorded intake averaged ${Math.round(s7.percent ?? 0)}% of the reference amount over 7 days and ${Math.round(s30.percent ?? 0)}% over 30 days.`;
    } else if (s7.status === "below" || s30.status === "below") {
      verdict = "watch";
      const which = s7.status === "below" ? s7 : s30;
      message = `Recorded ${which.name} intake was below the selected reference amount over the last ${which === s7 ? "7" : "30"} days (${Math.round(which.percent ?? 0)}%), but not consistently.`;
    } else {
      verdict = "fine";
      message = `Recorded ${s7.name} intake was near or above the reference amount.`;
    }
    out.push({ key, name: s7.name, sevenDay: s7, thirtyDay: s30, verdict, message, topContributors: nutrientContributors(thirty, key, 3) });
  }
  const order: Record<GapInsight["verdict"], number> = { possible_gap: 0, watch: 1, insufficient_data: 2, fine: 3 };
  return out.sort((a, b) => order[a.verdict] - order[b.verdict] || (a.sevenDay.percent ?? 999) - (b.sevenDay.percent ?? 999));
}

export interface RangeComparison {
  key: NutrientKey;
  current: NutrientAverage;
  previous: NutrientAverage;
  delta: number | null;
  deltaPercent: number | null;
}

export function compareRanges(current: JournalSlice, previous: JournalSlice, key: NutrientKey): RangeComparison {
  const c = nutrientAverage(current, key);
  const p = nutrientAverage(previous, key);
  const delta = c.average !== null && p.average !== null ? roundNutrient(c.average - p.average) : null;
  const deltaPercent = delta !== null && p.average ? Math.round((delta / p.average) * 1000) / 10 : null;
  return { key, current: c, previous: p, delta, deltaPercent };
}

/**
 * Transparent "breadth" score for a meal: how many of the tracked nutrients
 * the meal supplies at >= 10% of the daily reference. Not a quality label.
 */
export function nutrientBreadth(meal: AnalyticsMeal, keys: NutrientKey[], opts: CoverageOptions): { count: number; total: number; covered: NutrientKey[] } {
  const covered: NutrientKey[] = [];
  let total = 0;
  for (const key of keys) {
    const ref = referenceValueFor(key, opts.referenceSystem, opts.customTargets);
    if (!ref || ref.isLimit) continue;
    total += 1;
    const v = totalValue(meal.totals, key);
    if (v !== null && v / ref.value >= 0.1) covered.push(key);
  }
  return { count: covered.length, total, covered };
}

export function mealFoodGroups(meal: AnalyticsMeal): string[] {
  return [...new Set(meal.ingredients.filter((i) => i.included && i.category).map((i) => i.category as string))];
}

/** Days ranked by a nutrient, with the foods on those days, for "foods associated with my higher-fiber days". */
export function foodsOnHighDays(slice: JournalSlice, key: NutrientKey, topN = 3): { days: DayTotals[]; foods: FoodFrequency[] } {
  const days = dailyTotals(slice)
    .filter((d) => totalValue(d.totals, key) !== null)
    .sort((a, b) => (totalValue(b.totals, key) ?? 0) - (totalValue(a.totals, key) ?? 0))
    .slice(0, topN);
  const dates = new Set(days.map((d) => d.date));
  const sub: JournalSlice = { ...slice, meals: slice.meals.filter((m) => dates.has(m.localDate)) };
  return { days, foods: foodFrequency(sub, 10) };
}

export function mealsOnDate(slice: JournalSlice, date: string): AnalyticsMeal[] {
  return slice.meals.filter((m) => m.localDate === date);
}

export function timesEaten(slice: JournalSlice, foodQuery: string): { count: number; mealIds: string[]; matchedNames: string[] } {
  const q = foodQuery.toLowerCase().trim();
  // Names are stored singular and without preparation words, so compare the query the same way ("eggs" -> "egg").
  const normalized = normalizeFoodName(q);
  const mealIds = new Set<string>();
  const names = new Set<string>();
  for (const m of slice.meals)
    for (const i of m.ingredients) {
      if (!i.included) continue;
      if ((normalized && i.normalizedName.includes(normalized)) || i.name.toLowerCase().includes(q)) {
        mealIds.add(m.id);
        names.add(i.name);
      }
    }
  return { count: mealIds.size, mealIds: [...mealIds], matchedNames: [...names].slice(0, 5) };
}

/** Log completeness for a slice: how many days were logged and how complete the nutrient data is. */
export function completeness(slice: JournalSlice, keys: NutrientKey[]): { loggedDays: number; totalDays: number; mealCount: number; meanCoverage: number } {
  const days = dailyTotals(slice);
  let cov = 0;
  let n = 0;
  for (const d of days)
    for (const k of keys) {
      cov += totalCoverage(d.totals, k);
      n += 1;
    }
  return { loggedDays: slice.loggedDays.length, totalDays: slice.days.length, mealCount: slice.meals.length, meanCoverage: n ? cov / n : 0 };
}
