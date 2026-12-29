import { NUTRIENTS, formatNutrientValue, type NutrientKey } from "@/lib/nutrients/registry";
import { totalValue } from "@/lib/nutrition/math";
import { formatLocalDate, subLocalDays } from "@/lib/time";
import type { JournalSlice } from "@/lib/analytics/data";
import {
  compareRanges,
  completeness,
  dailyTotals,
  foodFrequency,
  foodVariety,
  gapInsights,
  mealsRankedBy,
  nutrientAverage,
  nutrientContributors,
  referenceCoverage,
  repeatedMeals,
  subSliceOf,
} from "@/lib/analytics/engine-helpers";

/**
 * Deterministic natural-language summaries built from computed statistics.
 * These cost nothing and are the default for every summary surface.
 */
export interface SummaryStats {
  kind: "daily" | "weekly" | "monthly";
  range: { start: string; end: string };
  mealCount: number;
  loggedDays: number;
  totalDays: number;
  meanCoverage: number;
  macros: Record<string, { average: number | null; total: number | null; percentOfReference: number | null }>;
  topFoods: { name: string; count: number }[];
  topProteinMeal: { title: string; value: number; mealId: string; date: string } | null;
  comparison: { key: NutrientKey; delta: number | null; deltaPercent: number | null } | null;
  gaps: { key: NutrientKey; name: string; verdict: string; sevenPercent: number | null; thirtyPercent: number | null }[];
  variety: { distinctFoods: number; distinctCategories: number };
  repeated: { title: string; count: number }[];
  mealIds: string[];
}

export interface SummaryResult {
  text: string;
  stats: SummaryStats;
  mode: "deterministic";
}

export interface SummaryOptions {
  referenceSystem: string;
  customTargets: Partial<Record<NutrientKey, number>>;
  enabledNutrients: NutrientKey[];
  showCalories: boolean;
}

function fmt(key: NutrientKey, v: number | null): string {
  return formatNutrientValue(key, v);
}

function joinNames(items: string[]): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

export function computeSummaryStats(kind: SummaryStats["kind"], slice: JournalSlice, fullSlice: JournalSlice, opts: SummaryOptions): SummaryStats {
  const keys: NutrientKey[] = ["calories", "protein", "carbs", "fat", "fiber"];
  const macros: SummaryStats["macros"] = {};
  const days = dailyTotals(slice);
  for (const key of keys) {
    const avg = nutrientAverage(slice, key);
    const total = days.map((d) => totalValue(d.totals, key)).filter((v): v is number => v !== null);
    const cov = referenceCoverage(slice, key, { referenceSystem: opts.referenceSystem, customTargets: opts.customTargets, minLoggedDays: 1 });
    macros[key] = { average: avg.average, total: total.length ? Math.round(total.reduce((a, b) => a + b, 0)) : null, percentOfReference: cov.percent };
  }
  const top = mealsRankedBy(slice, "protein", 1)[0];
  const prevRange = { start: subLocalDays(slice.startDate, slice.days.length), end: subLocalDays(slice.startDate, 1) };
  const cmp = kind === "daily" ? null : compareRanges(slice, subSliceOf(fullSlice, prevRange), "protein");
  const seven = subSliceOf(fullSlice, { start: subLocalDays(slice.endDate, 6), end: slice.endDate });
  const thirty = subSliceOf(fullSlice, { start: subLocalDays(slice.endDate, 29), end: slice.endDate });
  const gaps = kind === "daily" ? [] : gapInsights(seven, thirty, opts.enabledNutrients.filter((k) => NUTRIENTS[k].category !== "energy"), { referenceSystem: opts.referenceSystem, customTargets: opts.customTargets });
  const c = completeness(slice, keys);
  const variety = foodVariety(slice);
  return {
    kind,
    range: { start: slice.startDate, end: slice.endDate },
    mealCount: slice.meals.length,
    loggedDays: slice.loggedDays.length,
    totalDays: slice.days.length,
    meanCoverage: c.meanCoverage,
    macros,
    topFoods: foodFrequency(slice, 5).map((f) => ({ name: f.name, count: f.count })),
    topProteinMeal: top ? { title: top.meal.title, value: top.value, mealId: top.meal.id, date: top.meal.localDate } : null,
    comparison: cmp ? { key: "protein", delta: cmp.delta, deltaPercent: cmp.deltaPercent } : null,
    gaps: gaps.filter((g) => g.verdict === "possible_gap" || g.verdict === "watch").slice(0, 3).map((g) => ({ key: g.key, name: g.name, verdict: g.verdict, sevenPercent: g.sevenDay.percent, thirtyPercent: g.thirtyDay.percent })),
    variety: { distinctFoods: variety.distinctFoods, distinctCategories: variety.distinctCategories },
    repeated: repeatedMeals(slice, 3).map((r) => ({ title: r.title, count: r.count })),
    mealIds: slice.meals.map((m) => m.id).slice(0, 50),
  };
}

export function renderSummaryText(stats: SummaryStats, opts: SummaryOptions): string {
  const s: string[] = [];
  const label = stats.kind === "daily" ? formatLocalDate(stats.range.start) : stats.kind === "weekly" ? "This week" : "This month";
  if (stats.mealCount === 0) {
    return stats.kind === "daily" ? `Nothing has been logged for ${label} yet.` : `${label} has no logged meals yet, so there is nothing to summarise.`;
  }
  const p = stats.macros.protein;
  const f = stats.macros.fiber;
  const kcal = stats.macros.calories;
  if (stats.kind === "daily") {
    s.push(`${label}: ${stats.mealCount} meal${stats.mealCount === 1 ? "" : "s"} logged${opts.showCalories && kcal.total !== null ? `, about ${kcal.total} kcal recorded` : ""}.`);
    if (p.total !== null) s.push(`Recorded protein came to ${fmt("protein", p.total)}${p.percentOfReference !== null ? ` (${Math.round(p.percentOfReference)}% of the reference amount)` : ""}${f.total !== null ? ` and fiber to ${fmt("fiber", f.total)}` : ""}.`);
    if (stats.topProteinMeal) s.push(`${stats.topProteinMeal.title} carried the most protein (${fmt("protein", stats.topProteinMeal.value)}).`);
  } else {
    s.push(`${label} you logged ${stats.mealCount} ${stats.mealCount === 1 ? "meal" : "meals"} on ${stats.loggedDays} of ${stats.totalDays} days, with ${stats.variety.distinctFoods} distinct ${stats.variety.distinctFoods === 1 ? "food" : "foods"}.`);
    if (p.average !== null) {
      let line = `Recorded protein averaged ${fmt("protein", p.average)} per logged day`;
      if (stats.comparison?.delta !== null && stats.comparison?.delta !== undefined && stats.comparison.deltaPercent !== null) {
        line += stats.comparison.delta === 0 ? ", unchanged from the previous period" : `, ${stats.comparison.delta > 0 ? "up" : "down"} ${Math.abs(stats.comparison.deltaPercent)}% from the previous period`;
      }
      s.push(line + ".");
    }
    if (opts.showCalories && kcal.average !== null) s.push(`Recorded calories averaged ${Math.round(kcal.average)} kcal per logged day.`);
    const recurring = stats.topFoods.filter((t) => t.count > 1).slice(0, 3);
    if (recurring.length) s.push(`${recurring.length === 1 ? "The food that showed up most was" : "The foods that showed up most were"} ${joinNames(recurring.map((t) => `${t.name} (${t.count}x)`))}.`);
    if (stats.repeated.length) s.push(`"${stats.repeated[0].title}" was your most repeated meal, logged ${stats.repeated[0].count} times.`);
    const possible = stats.gaps.filter((g) => g.verdict === "possible_gap");
    if (possible.length) s.push(`${joinNames(possible.map((g) => g.name))} ${possible.length === 1 ? "was" : "were"} below the selected reference amount in both the 7-day and 30-day windows, so ${possible.length === 1 ? "it" : "they"} may be underrepresented in your journal.`);
  }
  if (stats.meanCoverage < 0.7) s.push(`Nutrient data covers about ${Math.round(stats.meanCoverage * 100)}% of the logged food, so treat these figures as partial.`);
  else if (stats.loggedDays < stats.totalDays && stats.kind !== "daily") s.push("Unlogged days are not counted, so averages describe logged days only.");
  return s.join(" ");
}

export function deterministicSummary(kind: SummaryStats["kind"], slice: JournalSlice, fullSlice: JournalSlice, opts: SummaryOptions): SummaryResult {
  const stats = computeSummaryStats(kind, slice, fullSlice, opts);
  return { text: renderSummaryText(stats, opts), stats, mode: "deterministic" };
}

/** Compact statistics passed to an optional LLM. Raw meal histories never go to the model. */
export function statsForLlm(stats: SummaryStats): string {
  const compact = {
    period: stats.kind,
    range: stats.range,
    meals: stats.mealCount,
    loggedDays: `${stats.loggedDays}/${stats.totalDays}`,
    dataCoveragePercent: Math.round(stats.meanCoverage * 100),
    perLoggedDayAverages: Object.fromEntries(Object.entries(stats.macros).map(([k, v]) => [k, v.average === null ? "unknown" : `${v.average} ${NUTRIENTS[k as NutrientKey].unit}${v.percentOfReference !== null ? ` (${Math.round(v.percentOfReference)}% of reference)` : ""}`])),
    topFoods: stats.topFoods,
    topProteinMeal: stats.topProteinMeal ? { title: stats.topProteinMeal.title, proteinGrams: stats.topProteinMeal.value } : null,
    proteinVsPreviousPeriod: stats.comparison,
    possibleGaps: stats.gaps,
    distinctFoods: stats.variety.distinctFoods,
    repeatedMeals: stats.repeated,
  };
  return JSON.stringify(compact);
}

export function nutrientHighlights(slice: JournalSlice, key: NutrientKey): string {
  const c = nutrientContributors(slice, key, 3);
  if (!c.length) return `No recorded ${NUTRIENTS[key].name.toLowerCase()}.`;
  return `Top sources: ${joinNames(c.map((x) => x.name))}.`;
}

/**
 * Guard against invented figures: every number in the generated text must
 * appear (rounded) somewhere in the computed statistics.
 */
export function validateNumbers(text: string, stats: SummaryStats): boolean {
  const allowed = new Set<string>();
  const add = (n: number | null | undefined) => {
    if (n === null || n === undefined || !Number.isFinite(n)) return;
    allowed.add(String(Math.round(n)));
    allowed.add(String(Math.round(n * 10) / 10));
    allowed.add(String(Math.round(Math.abs(n))));
  };
  add(stats.mealCount);
  add(stats.loggedDays);
  add(stats.totalDays);
  add(Math.round(stats.meanCoverage * 100));
  for (const v of Object.values(stats.macros)) {
    add(v.average);
    add(v.total);
    add(v.percentOfReference);
  }
  for (const f of stats.topFoods) add(f.count);
  if (stats.topProteinMeal) add(stats.topProteinMeal.value);
  if (stats.comparison) {
    add(stats.comparison.delta);
    add(stats.comparison.deltaPercent);
  }
  for (const g of stats.gaps) {
    add(g.sevenPercent);
    add(g.thirtyPercent);
  }
  add(stats.variety.distinctFoods);
  add(stats.variety.distinctCategories);
  for (const r of stats.repeated) add(r.count);
  for (const d of [stats.range.start, stats.range.end]) for (const part of d.split("-")) allowed.add(String(Number(part)));
  allowed.add("7");
  allowed.add("30");
  const numbers = text.match(/\d+(?:\.\d+)?/g) ?? [];
  return numbers.every((n) => allowed.has(n) || allowed.has(String(Math.round(Number(n)))));
}

/** Generated text is shown only if it is a summary: it cites computed figures, invents none, and is not a refusal. */
export function isUsableSummary(text: string, stats: SummaryStats): boolean {
  if (!/\d/.test(text)) return false;
  if (/\b(sorry|as an ai|language model|(can't|cannot|can not|unable to) (assist|help|provide|write))\b/i.test(text.replace(/’/g, "'"))) return false;
  // Small models turn "on 1 of 7 days" into "on each of the 7 days": right numbers, false statement.
  if (stats.loggedDays < stats.totalDays && /\b(each|every|all)( one)?( of)?( the| these)?( \d+| seven)? days?\b/i.test(text)) return false;
  return validateNumbers(text, stats);
}

/** For rewording: the "logged N of M days" fact must survive. */
export function keepsLoggedDays(original: string, reworded: string): boolean {
  const fact = original.match(/(\d+) of (\d+) days/);
  return !fact || new RegExp(`\\b${fact[1]} (out )?of (the )?(last |past )?${fact[2]}\\b`).test(reworded);
}
