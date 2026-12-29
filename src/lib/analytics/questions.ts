import { NUTRIENTS, isNutrientKey, type NutrientKey } from "@/lib/nutrients/registry";
import { formatNutrientValue } from "@/lib/nutrients/registry";
import { totalValue } from "@/lib/nutrition/math";
import { addLocalDays, daysBetween, formatLocalDate, subLocalDays, type MealType } from "@/lib/time";
import type { AnalyticsMeal, JournalSlice } from "./data";
import {
  compareRanges,
  completeness,
  dailySeries,
  foodFrequency,
  foodsOnHighDays,
  gapInsights,
  mealFoodGroups,
  mealsOnDate,
  mealsRankedBy,
  nutrientBreadth,
  nutrientContributors,
  referenceCoverage,
  repeatedMeals,
  stoppedEating,
  foodVariety,
  timesEaten,
  usualFoodsForMealType,
  subSliceOf,
} from "./engine-helpers";

/**
 * Predefined, deterministic insight questions. Every answer is grounded in
 * the user's own records and carries evidence, a date range, meal references
 * and a data-completeness note.
 */
export type QuestionCategory = "habits" | "nutrition" | "comparison" | "history";

export interface QuestionParams {
  nutrient?: NutrientKey;
  mealType?: MealType;
  date?: string;
  food?: string;
  /** Inclusive range override. */
  startDate?: string;
  endDate?: string;
}

export interface AnswerEvidence {
  label: string;
  value: string;
  mealIds?: string[];
  date?: string;
}

export interface AnswerChart {
  type: "bar" | "line";
  title: string;
  unit?: string;
  data: { label: string; value: number | null; mealId?: string; date?: string }[];
}

export interface Answer {
  questionId: string;
  question: string;
  headline: string;
  detail?: string;
  evidence: AnswerEvidence[];
  chart?: AnswerChart;
  mealIds: string[];
  range: { start: string; end: string };
  dataNote: string;
  insufficient: boolean;
}

export interface QuestionContext {
  today: string;
  referenceSystem: string;
  customTargets: Partial<Record<NutrientKey, number>>;
  enabledNutrients: NutrientKey[];
  /** The loaded slice must cover at least the last 60 days up to today. */
  slice: JournalSlice;
}

export interface QuestionDef {
  id: string;
  category: QuestionCategory;
  label: string;
  /** Which parameters the UI should collect. */
  params: ("nutrient" | "mealType" | "date" | "food" | "range")[];
  defaultDays: number;
  run: (ctx: QuestionContext, params: QuestionParams) => Answer;
}

function rangeFor(ctx: QuestionContext, params: QuestionParams, days: number): { start: string; end: string } {
  if (params.startDate && params.endDate && daysBetween(params.startDate, params.endDate) >= 0) return { start: params.startDate, end: params.endDate };
  return { start: subLocalDays(ctx.today, days - 1), end: ctx.today };
}

function note(slice: JournalSlice, keys: NutrientKey[] = ["calories"]): string {
  const c = completeness(slice, keys);
  if (c.loggedDays === 0) return "No meals were logged in this range.";
  const pct = Math.round(c.meanCoverage * 100);
  return `${c.mealCount} meal${c.mealCount === 1 ? "" : "s"} across ${c.loggedDays} of ${c.totalDays} days. Nutrient data covers about ${pct}% of the logged food. Unlogged days are not counted as zero.`;
}

function fmtRange(r: { start: string; end: string }): string {
  return `${formatLocalDate(r.start, "short")} to ${formatLocalDate(r.end, "short")}`;
}

function nutrientOf(params: QuestionParams, fallback: NutrientKey): NutrientKey {
  return params.nutrient && isNutrientKey(params.nutrient) ? params.nutrient : fallback;
}

function mealLabel(m: AnalyticsMeal): string {
  return `${m.title} (${formatLocalDate(m.localDate, "short")})`;
}

const Q = (def: QuestionDef) => def;

export const QUESTIONS: QuestionDef[] = [
  Q({
    id: "most_eaten_week",
    category: "habits",
    label: "What food have I eaten the most this week?",
    params: ["range"],
    defaultDays: 7,
    run: (ctx, p) => {
      const r = rangeFor(ctx, p, 7);
      const s = subSliceOf(ctx.slice, r);
      const freq = foodFrequency(s, 8);
      const top = freq[0];
      return {
        questionId: "most_eaten_week",
        question: "What food have I eaten the most this week?",
        headline: top ? `${top.name}, in ${top.count} of ${s.meals.length} meals.` : "No foods were logged in this range.",
        evidence: freq.map((f) => ({ label: f.name, value: `${f.count} meal${f.count === 1 ? "" : "s"}`, mealIds: f.mealIds })),
        chart: { type: "bar", title: "Meals containing each food", data: freq.map((f) => ({ label: f.name, value: f.count })) },
        mealIds: top?.mealIds ?? [],
        range: r,
        dataNote: note(s),
        insufficient: !top,
      };
    },
  }),
  Q({
    id: "most_eaten_month",
    category: "habits",
    label: "What have I eaten the most this month?",
    params: ["range"],
    defaultDays: 30,
    run: (ctx, p) => {
      const r = rangeFor(ctx, p, 30);
      const s = subSliceOf(ctx.slice, r);
      const freq = foodFrequency(s, 10);
      const top = freq[0];
      return {
        questionId: "most_eaten_month",
        question: "What have I eaten the most this month?",
        headline: top ? `${top.name}, in ${top.count} meals over ${fmtRange(r)}.` : "No foods were logged in this range.",
        evidence: freq.map((f) => ({ label: f.name, value: `${f.count} meals`, mealIds: f.mealIds })),
        chart: { type: "bar", title: "Meals containing each food", data: freq.map((f) => ({ label: f.name, value: f.count })) },
        mealIds: top?.mealIds ?? [],
        range: r,
        dataNote: note(s),
        insufficient: !top,
      };
    },
  }),
  Q({
    id: "repeated_meals",
    category: "habits",
    label: "Which meals do I repeat most often?",
    params: ["range"],
    defaultDays: 30,
    run: (ctx, p) => {
      const r = rangeFor(ctx, p, 30);
      const s = subSliceOf(ctx.slice, r);
      const rep = repeatedMeals(s, 8);
      return {
        questionId: "repeated_meals",
        question: "Which meals do I repeat most often?",
        headline: rep[0] ? `"${rep[0].title}" was logged ${rep[0].count} times.` : "No meal title was logged more than once in this range.",
        evidence: rep.map((m) => ({ label: m.title, value: `${m.count} times`, mealIds: m.mealIds })),
        chart: rep.length ? { type: "bar", title: "Times logged", data: rep.map((m) => ({ label: m.title, value: m.count })) } : undefined,
        mealIds: rep.flatMap((m) => m.mealIds).slice(0, 20),
        range: r,
        dataNote: note(s),
        insufficient: rep.length === 0,
      };
    },
  }),
  Q({
    id: "variety_change",
    category: "habits",
    label: "Has my food variety changed?",
    params: [],
    defaultDays: 14,
    run: (ctx) => {
      const cur = { start: subLocalDays(ctx.today, 6), end: ctx.today };
      const prev = { start: subLocalDays(ctx.today, 13), end: subLocalDays(ctx.today, 7) };
      const a = foodVariety(subSliceOf(ctx.slice, cur));
      const b = foodVariety(subSliceOf(ctx.slice, prev));
      const insufficient = a.loggedDays < 2 || b.loggedDays < 2;
      const delta = a.distinctFoods - b.distinctFoods;
      return {
        questionId: "variety_change",
        question: "Has my food variety changed?",
        headline: insufficient
          ? "Not enough logged days in one of the two weeks to compare variety."
          : delta === 0
            ? `Variety is unchanged: ${a.distinctFoods} distinct foods this week and last week.`
            : `${delta > 0 ? "More" : "Less"} variety: ${a.distinctFoods} distinct foods this week versus ${b.distinctFoods} last week.`,
        evidence: [
          { label: `This week (${fmtRange(cur)})`, value: `${a.distinctFoods} foods, ${a.distinctCategories} food groups, ${a.loggedDays} days logged` },
          { label: `Last week (${fmtRange(prev)})`, value: `${b.distinctFoods} foods, ${b.distinctCategories} food groups, ${b.loggedDays} days logged` },
        ],
        chart: {
          type: "bar",
          title: "Distinct foods",
          data: [
            { label: "Last week", value: b.distinctFoods },
            { label: "This week", value: a.distinctFoods },
          ],
        },
        mealIds: [],
        range: { start: prev.start, end: cur.end },
        dataNote: note(subSliceOf(ctx.slice, { start: prev.start, end: cur.end })),
        insufficient,
      };
    },
  }),
  Q({
    id: "stopped_eating",
    category: "habits",
    label: "Which foods have I stopped eating recently?",
    params: [],
    defaultDays: 44,
    run: (ctx) => {
      const recent = { start: subLocalDays(ctx.today, 13), end: ctx.today };
      const earlier = { start: subLocalDays(ctx.today, 43), end: subLocalDays(ctx.today, 14) };
      const es = subSliceOf(ctx.slice, earlier);
      const rs = subSliceOf(ctx.slice, recent);
      const gone = stoppedEating(es, rs, 2).slice(0, 10);
      const insufficient = es.loggedDays.length < 5 || rs.loggedDays.length < 3;
      return {
        questionId: "stopped_eating",
        question: "Which foods have I stopped eating recently?",
        headline: insufficient
          ? "Not enough logged days in the earlier or recent window to tell."
          : gone.length
            ? `${gone.length} food${gone.length === 1 ? "" : "s"} eaten regularly before ${formatLocalDate(recent.start, "short")} have not appeared since.`
            : "Every food you ate regularly in the earlier window still appears in the last two weeks.",
        evidence: gone.map((f) => ({ label: f.name, value: `${f.count} times before; last on ${formatLocalDate(f.lastEaten, "short")}`, mealIds: f.mealIds })),
        mealIds: gone.flatMap((f) => f.mealIds).slice(0, 20),
        range: { start: earlier.start, end: recent.end },
        dataNote: note(subSliceOf(ctx.slice, { start: earlier.start, end: recent.end })),
        insufficient,
      };
    },
  }),
  Q({
    id: "usual_breakfast",
    category: "habits",
    label: "What do I usually eat for breakfast?",
    params: ["mealType", "range"],
    defaultDays: 30,
    run: (ctx, p) => {
      const r = rangeFor(ctx, p, 30);
      const type = p.mealType ?? "breakfast";
      const s = subSliceOf(ctx.slice, r);
      const foods = usualFoodsForMealType(s, type, 8);
      const count = s.meals.filter((m) => m.mealType === type).length;
      return {
        questionId: "usual_breakfast",
        question: `What do I usually eat for ${type}?`,
        headline: foods[0] ? `${foods[0].name} appears in ${foods[0].count} of ${count} ${type} meals.` : `No ${type} meals were logged in this range.`,
        evidence: foods.map((f) => ({ label: f.name, value: `${f.count} of ${count}`, mealIds: f.mealIds })),
        chart: { type: "bar", title: `${type} foods`, data: foods.map((f) => ({ label: f.name, value: f.count })) },
        mealIds: foods[0]?.mealIds ?? [],
        range: r,
        dataNote: note(s),
        insufficient: count === 0,
      };
    },
  }),
  Q({
    id: "meals_most_nutrient",
    category: "nutrition",
    label: "Which meals contained the most protein?",
    params: ["nutrient", "range"],
    defaultDays: 30,
    run: (ctx, p) => {
      const key = nutrientOf(p, "protein");
      const r = rangeFor(ctx, p, 30);
      const s = subSliceOf(ctx.slice, r);
      const ranked = mealsRankedBy(s, key, 6);
      const name = NUTRIENTS[key].name.toLowerCase();
      return {
        questionId: "meals_most_nutrient",
        question: `Which meals contained the most ${name}?`,
        headline: ranked[0] ? `${mealLabel(ranked[0].meal)} with ${formatNutrientValue(key, ranked[0].value)}.` : `No meals with recorded ${name} in this range.`,
        evidence: ranked.map((x) => ({ label: mealLabel(x.meal), value: formatNutrientValue(key, x.value), mealIds: [x.meal.id], date: x.meal.localDate })),
        chart: { type: "bar", title: `${NUTRIENTS[key].name} per meal`, unit: NUTRIENTS[key].unit, data: ranked.map((x) => ({ label: x.meal.title, value: x.value, mealId: x.meal.id, date: x.meal.localDate })) },
        mealIds: ranked.map((x) => x.meal.id),
        range: r,
        dataNote: note(s, [key]),
        insufficient: ranked.length === 0,
      };
    },
  }),
  Q({
    id: "foods_contributing_nutrient",
    category: "nutrition",
    label: "Which foods contributed the most fiber?",
    params: ["nutrient", "range"],
    defaultDays: 30,
    run: (ctx, p) => {
      const key = nutrientOf(p, "fiber");
      const r = rangeFor(ctx, p, 30);
      const s = subSliceOf(ctx.slice, r);
      const c = nutrientContributors(s, key, 8);
      const name = NUTRIENTS[key].name.toLowerCase();
      return {
        questionId: "foods_contributing_nutrient",
        question: `Which foods contributed the most ${name}?`,
        headline: c[0] ? `${c[0].name} supplied ${Math.round(c[0].share * 100)}% of your recorded ${name} (${formatNutrientValue(key, c[0].total)}).` : `No recorded ${name} in this range.`,
        evidence: c.map((x) => ({ label: x.name, value: `${formatNutrientValue(key, x.total)} across ${x.occurrences} meal${x.occurrences === 1 ? "" : "s"} (${Math.round(x.share * 100)}%)`, mealIds: x.mealIds })),
        chart: { type: "bar", title: `${NUTRIENTS[key].name} by food`, unit: NUTRIENTS[key].unit, data: c.map((x) => ({ label: x.name, value: x.total })) },
        mealIds: c.flatMap((x) => x.mealIds).slice(0, 20),
        range: r,
        dataNote: note(s, [key]),
        insufficient: c.length === 0,
      };
    },
  }),
  Q({
    id: "foods_contributing_iron",
    category: "nutrition",
    label: "What foods contributed the most iron?",
    params: ["range"],
    defaultDays: 30,
    run: (ctx, p) => {
      const key = "iron" as NutrientKey;
      const r = rangeFor(ctx, p, 30);
      const s = subSliceOf(ctx.slice, r);
      const c = nutrientContributors(s, key, 8);
      const name = NUTRIENTS[key].name.toLowerCase();
      return {
        questionId: "foods_contributing_iron",
        question: `Which foods contributed the most ${name}?`,
        headline: c[0] ? `${c[0].name} supplied ${Math.round(c[0].share * 100)}% of your recorded ${name} (${formatNutrientValue(key, c[0].total)}).` : `No recorded ${name} in this range.`,
        evidence: c.map((x) => ({ label: x.name, value: `${formatNutrientValue(key, x.total)} across ${x.occurrences} meal${x.occurrences === 1 ? "" : "s"} (${Math.round(x.share * 100)}%)`, mealIds: x.mealIds })),
        chart: { type: "bar", title: `${NUTRIENTS[key].name} by food`, unit: NUTRIENTS[key].unit, data: c.map((x) => ({ label: x.name, value: x.total })) },
        mealIds: c.flatMap((x) => x.mealIds).slice(0, 20),
        range: r,
        dataNote: note(s, [key]),
        insufficient: c.length === 0,
      };
    },
  }),
  Q({
    id: "consistently_below",
    category: "nutrition",
    label: "Which nutrients were consistently below my chosen reference amounts?",
    params: [],
    defaultDays: 30,
    run: (ctx) => {
      const seven = subSliceOf(ctx.slice, { start: subLocalDays(ctx.today, 6), end: ctx.today });
      const thirty = subSliceOf(ctx.slice, { start: subLocalDays(ctx.today, 29), end: ctx.today });
      const gaps = gapInsights(seven, thirty, ctx.enabledNutrients, { referenceSystem: ctx.referenceSystem, customTargets: ctx.customTargets });
      const possible = gaps.filter((g) => g.verdict === "possible_gap");
      const insufficientAll = gaps.length > 0 && gaps.every((g) => g.verdict === "insufficient_data");
      return {
        questionId: "consistently_below",
        question: "Which nutrients were consistently below my chosen reference amounts?",
        headline: insufficientAll
          ? "There is insufficient data to assess this yet. Log a few more days."
          : possible.length
            ? `${possible.map((g) => g.name).join(", ")} ${possible.length === 1 ? "was" : "were"} below the reference amount in both the 7-day and 30-day windows.`
            : "No nutrient was consistently below the reference amount in both windows.",
        detail: "This compares recorded intake with general reference values. It is not a diagnosis; unlogged food is unknown, not zero.",
        evidence: gaps.slice(0, 12).map((g) => ({ label: g.name, value: `${g.verdict === "insufficient_data" ? "insufficient data" : `${Math.round(g.sevenDay.percent ?? 0)}% (7d), ${Math.round(g.thirtyDay.percent ?? 0)}% (30d)`}` })),
        chart: {
          type: "bar",
          title: "Recorded 30-day average as % of reference",
          unit: "%",
          data: gaps.filter((g) => g.thirtyDay.percent !== null).map((g) => ({ label: NUTRIENTS[g.key].shortName, value: g.thirtyDay.percent })),
        },
        mealIds: [],
        range: { start: subLocalDays(ctx.today, 29), end: ctx.today },
        dataNote: note(thirty, ctx.enabledNutrients),
        insufficient: insufficientAll,
      };
    },
  }),
  Q({
    id: "variety_for_nutrient",
    category: "nutrition",
    label: "What foods could add more coverage of a selected nutrient?",
    params: ["nutrient"],
    defaultDays: 30,
    run: (ctx, p) => {
      const key = nutrientOf(p, "iron");
      const r = rangeFor(ctx, p, 30);
      const s = subSliceOf(ctx.slice, r);
      const cov = referenceCoverage(s, key, { referenceSystem: ctx.referenceSystem, customTargets: ctx.customTargets });
      const c = nutrientContributors(s, key, 5);
      const sources = COMMON_SOURCES[key] ?? [];
      const name = NUTRIENTS[key].name;
      return {
        questionId: "variety_for_nutrient",
        question: `What foods could add more ${name.toLowerCase()}?`,
        headline:
          cov.status === "insufficient_data"
            ? `There is insufficient data to assess ${name}. ${cov.note}`
            : `Your recorded ${name.toLowerCase()} averaged ${Math.round(cov.percent ?? 0)}% of the reference amount; ${c.length ? `most of it came from ${c
                .slice(0, 3)
                .map((x) => x.name)
                .join(", ")}.` : "no foods in your journal contributed it."}`,
        detail: sources.length ? `Common dietary sources of ${name.toLowerCase()} include ${sources.join(", ")}. These are general food facts, not a prescription.` : undefined,
        evidence: c.map((x) => ({ label: x.name, value: formatNutrientValue(key, x.total), mealIds: x.mealIds })),
        mealIds: c.flatMap((x) => x.mealIds).slice(0, 20),
        range: r,
        dataNote: note(s, [key]),
        insufficient: cov.status === "insufficient_data",
      };
    },
  }),
  Q({
    id: "good_sources_vitamin",
    category: "nutrition",
    label: "Which of my previous meals are good sources of a selected vitamin?",
    params: ["nutrient"],
    defaultDays: 60,
    run: (ctx, p) => {
      const key = nutrientOf(p, "vitamin_c");
      const r = rangeFor(ctx, p, 60);
      const s = subSliceOf(ctx.slice, r);
      const ranked = mealsRankedBy(s, key, 8);
      const name = NUTRIENTS[key].name;
      return {
        questionId: "good_sources_vitamin",
        question: `Which of my meals are good sources of ${name.toLowerCase()}?`,
        headline: ranked[0] ? `${mealLabel(ranked[0].meal)} provided ${formatNutrientValue(key, ranked[0].value)}.` : `No meals with recorded ${name.toLowerCase()} in the last 60 days.`,
        evidence: ranked.map((x) => ({ label: mealLabel(x.meal), value: formatNutrientValue(key, x.value), mealIds: [x.meal.id], date: x.meal.localDate })),
        chart: { type: "bar", title: `${name} per meal`, unit: NUTRIENTS[key].unit, data: ranked.map((x) => ({ label: x.meal.title, value: x.value, mealId: x.meal.id })) },
        mealIds: ranked.map((x) => x.meal.id),
        range: r,
        dataNote: note(s, [key]),
        insufficient: ranked.length === 0,
      };
    },
  }),
  Q({
    id: "broadest_meal",
    category: "comparison",
    label: "Which meal best covered a broad selection of nutrients?",
    params: ["range"],
    defaultDays: 30,
    run: (ctx, p) => {
      const r = rangeFor(ctx, p, 30);
      const s = subSliceOf(ctx.slice, r);
      const opts = { referenceSystem: ctx.referenceSystem, customTargets: ctx.customTargets };
      const scored = s.meals
        .map((meal) => ({ meal, breadth: nutrientBreadth(meal, ctx.enabledNutrients, opts) }))
        .sort((a, b) => b.breadth.count - a.breadth.count)
        .slice(0, 6);
      const top = scored[0];
      return {
        questionId: "broadest_meal",
        question: "Which meal best covered a broad selection of nutrients?",
        headline: top ? `${mealLabel(top.meal)} supplied at least 10% of the reference amount for ${top.breadth.count} of ${top.breadth.total} tracked nutrients.` : "No meals in this range.",
        detail: "Criteria: the number of your enabled nutrients for which the meal provides at least 10% of the daily reference. This is a transparent breadth count, not a quality grade.",
        evidence: scored.map((x) => ({ label: mealLabel(x.meal), value: `${x.breadth.count} of ${x.breadth.total}: ${x.breadth.covered.map((k) => NUTRIENTS[k].shortName).join(", ")}`, mealIds: [x.meal.id] })),
        chart: { type: "bar", title: "Nutrients at >= 10% of reference", data: scored.map((x) => ({ label: x.meal.title, value: x.breadth.count, mealId: x.meal.id })) },
        mealIds: scored.map((x) => x.meal.id),
        range: r,
        dataNote: note(s, ctx.enabledNutrients),
        insufficient: !top,
      };
    },
  }),
  Q({
    id: "best_aligned_meal",
    category: "comparison",
    label: "Which meal best aligned with my selected nutritional preferences?",
    params: ["range"],
    defaultDays: 30,
    run: (ctx, p) => {
      const r = rangeFor(ctx, p, 30);
      const s = subSliceOf(ctx.slice, r);
      const keys = ctx.enabledNutrients.filter((k) => k !== "calories");
      const opts = { referenceSystem: ctx.referenceSystem, customTargets: ctx.customTargets };
      const scored = s.meals
        .map((meal) => {
          const b = nutrientBreadth(meal, keys, opts);
          return { meal, score: b.total ? b.count / b.total : 0, b };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 6);
      const top = scored[0];
      return {
        questionId: "best_aligned_meal",
        question: "Which meal best aligned with my selected nutritional preferences?",
        headline: top ? `${mealLabel(top.meal)} covered ${top.b.count} of the ${top.b.total} nutrients you track.` : "No meals in this range.",
        detail: `Criteria: coverage of the nutrients enabled in your settings (${keys.map((k) => NUTRIENTS[k].shortName).join(", ")}) at >= 10% of their reference amounts. Calories are excluded on purpose.`,
        evidence: scored.map((x) => ({ label: mealLabel(x.meal), value: `${x.b.count}/${x.b.total}`, mealIds: [x.meal.id] })),
        mealIds: scored.map((x) => x.meal.id),
        range: r,
        dataNote: note(s, keys),
        insufficient: !top,
      };
    },
  }),
  Q({
    id: "highest_protein_meal",
    category: "comparison",
    label: "Which meal had the highest protein contribution?",
    params: ["range"],
    defaultDays: 30,
    run: (ctx, p) => {
      const r = rangeFor(ctx, p, 30);
      const s = subSliceOf(ctx.slice, r);
      const ranked = mealsRankedBy(s, "protein", 6);
      const total = s.meals.reduce((sum, m) => sum + (totalValue(m.totals, "protein") ?? 0), 0);
      return {
        questionId: "highest_protein_meal",
        question: "Which meal had the highest protein contribution?",
        headline: ranked[0] ? `${mealLabel(ranked[0].meal)}: ${formatNutrientValue("protein", ranked[0].value)}, ${total ? Math.round((ranked[0].value / total) * 100) : 0}% of recorded protein in the range.` : "No recorded protein in this range.",
        evidence: ranked.map((x) => ({ label: mealLabel(x.meal), value: formatNutrientValue("protein", x.value), mealIds: [x.meal.id] })),
        chart: { type: "bar", title: "Protein per meal", unit: "g", data: ranked.map((x) => ({ label: x.meal.title, value: x.value, mealId: x.meal.id })) },
        mealIds: ranked.map((x) => x.meal.id),
        range: r,
        dataNote: note(s, ["protein"]),
        insufficient: ranked.length === 0,
      };
    },
  }),
  Q({
    id: "most_food_groups",
    category: "comparison",
    label: "Which meal provided the greatest variety of food groups?",
    params: ["range"],
    defaultDays: 30,
    run: (ctx, p) => {
      const r = rangeFor(ctx, p, 30);
      const s = subSliceOf(ctx.slice, r);
      const scored = s.meals.map((meal) => ({ meal, groups: mealFoodGroups(meal) })).sort((a, b) => b.groups.length - a.groups.length).slice(0, 6);
      const top = scored[0];
      return {
        questionId: "most_food_groups",
        question: "Which meal provided the greatest variety of food groups?",
        headline: top ? `${mealLabel(top.meal)} spanned ${top.groups.length} USDA food groups.` : "No meals in this range.",
        detail: "Food groups are the USDA FoodData Central categories of the matched ingredients.",
        evidence: scored.map((x) => ({ label: mealLabel(x.meal), value: x.groups.join(", ") || "no matched groups", mealIds: [x.meal.id] })),
        mealIds: scored.map((x) => x.meal.id),
        range: r,
        dataNote: note(s),
        insufficient: !top,
      };
    },
  }),
  Q({
    id: "what_on_date",
    category: "history",
    label: "What did I eat on a given day?",
    params: ["date"],
    defaultDays: 1,
    run: (ctx, p) => {
      const date = p.date ?? ctx.today;
      const meals = mealsOnDate(ctx.slice, date);
      const day = { start: date, end: date };
      const s = subSliceOf(ctx.slice, day);
      const kcal = meals.reduce((sum, m) => sum + (totalValue(m.totals, "calories") ?? 0), 0);
      return {
        questionId: "what_on_date",
        question: `What did I eat on ${formatLocalDate(date)}?`,
        headline: meals.length ? `${meals.length} meal${meals.length === 1 ? "" : "s"}: ${meals.map((m) => m.title).join(", ")}.` : `Nothing was logged on ${formatLocalDate(date)}.`,
        evidence: meals.map((m) => ({ label: `${m.mealType ?? "meal"} at ${m.localTime.slice(0, 5)}`, value: `${m.title} (${formatNutrientValue("calories", totalValue(m.totals, "calories"))})`, mealIds: [m.id], date })),
        chart: meals.length ? { type: "bar", title: "Calories per meal", unit: "kcal", data: meals.map((m) => ({ label: m.title, value: totalValue(m.totals, "calories"), mealId: m.id })) } : undefined,
        mealIds: meals.map((m) => m.id),
        range: day,
        dataNote: meals.length ? `${note(s)} Recorded total: ${Math.round(kcal)} kcal.` : note(s),
        insufficient: meals.length === 0,
      };
    },
  }),
  Q({
    id: "nutrient_since_last_week",
    category: "history",
    label: "How has my recorded protein changed since last week?",
    params: ["nutrient"],
    defaultDays: 14,
    run: (ctx, p) => {
      const key = nutrientOf(p, "protein");
      const cur = { start: subLocalDays(ctx.today, 6), end: ctx.today };
      const prev = { start: subLocalDays(ctx.today, 13), end: subLocalDays(ctx.today, 7) };
      const cmp = compareRanges(subSliceOf(ctx.slice, cur), subSliceOf(ctx.slice, prev), key);
      const name = NUTRIENTS[key].name.toLowerCase();
      const insufficient = cmp.current.daysWithValue < 2 || cmp.previous.daysWithValue < 2;
      return {
        questionId: "nutrient_since_last_week",
        question: `How has my recorded ${name} changed since last week?`,
        headline: insufficient
          ? `Not enough logged days to compare ${name} across the two weeks.`
          : `Recorded ${name} averaged ${formatNutrientValue(key, cmp.current.average)} per logged day this week, ${cmp.delta === 0 ? "the same as" : `${cmp.delta! > 0 ? "up" : "down"} ${formatNutrientValue(key, Math.abs(cmp.delta!))} (${Math.abs(cmp.deltaPercent ?? 0)}%) from`} last week.`,
        evidence: [
          { label: `This week (${fmtRange(cur)})`, value: `${formatNutrientValue(key, cmp.current.average)} per day over ${cmp.current.daysWithValue} days` },
          { label: `Last week (${fmtRange(prev)})`, value: `${formatNutrientValue(key, cmp.previous.average)} per day over ${cmp.previous.daysWithValue} days` },
        ],
        chart: { type: "line", title: `${NUTRIENTS[key].name} per day`, unit: NUTRIENTS[key].unit, data: dailySeries(subSliceOf(ctx.slice, { start: prev.start, end: cur.end }), key).map((d) => ({ label: formatLocalDate(d.date, "short"), value: d.value, date: d.date })) },
        mealIds: [],
        range: { start: prev.start, end: cur.end },
        dataNote: note(subSliceOf(ctx.slice, { start: prev.start, end: cur.end }), [key]),
        insufficient,
      };
    },
  }),
  Q({
    id: "last_seven_days",
    category: "history",
    label: "What did I eat during the last seven days?",
    params: [],
    defaultDays: 7,
    run: (ctx) => {
      const r = { start: subLocalDays(ctx.today, 6), end: ctx.today };
      const s = subSliceOf(ctx.slice, r);
      const byDay = s.days.map((d) => ({ date: d, meals: mealsOnDate(s, d) }));
      return {
        questionId: "last_seven_days",
        question: "What did I eat during the last seven days?",
        headline: s.meals.length ? `${s.meals.length} meals over ${s.loggedDays.length} days, ${foodVariety(s).distinctFoods} distinct foods.` : "Nothing was logged in the last seven days.",
        evidence: byDay.map((d) => ({ label: formatLocalDate(d.date, "short"), value: d.meals.length ? d.meals.map((m) => m.title).join(", ") : "nothing logged", mealIds: d.meals.map((m) => m.id), date: d.date })),
        chart: { type: "bar", title: "Meals per day", data: byDay.map((d) => ({ label: formatLocalDate(d.date, "short"), value: d.meals.length, date: d.date })) },
        mealIds: s.meals.map((m) => m.id),
        range: r,
        dataNote: note(s),
        insufficient: s.meals.length === 0,
      };
    },
  }),
  Q({
    id: "foods_on_high_days",
    category: "history",
    label: "Which foods are associated with my higher-fiber days?",
    params: ["nutrient", "range"],
    defaultDays: 30,
    run: (ctx, p) => {
      const key = nutrientOf(p, "fiber");
      const r = rangeFor(ctx, p, 30);
      const s = subSliceOf(ctx.slice, r);
      const { days, foods } = foodsOnHighDays(s, key, 3);
      const name = NUTRIENTS[key].name.toLowerCase();
      return {
        questionId: "foods_on_high_days",
        question: `Which foods are associated with my higher-${name} days?`,
        headline: days.length ? `On your ${days.length} highest-${name} days (${days.map((d) => formatLocalDate(d.date, "short")).join(", ")}), the most common foods were ${foods.slice(0, 3).map((f) => f.name).join(", ")}.` : `No days with recorded ${name} in this range.`,
        detail: "Association only: these foods appeared on those days; the analysis does not attribute cause.",
        evidence: foods.map((f) => ({ label: f.name, value: `${f.count} meal${f.count === 1 ? "" : "s"}`, mealIds: f.mealIds })),
        chart: { type: "bar", title: `${NUTRIENTS[key].name} on top days`, unit: NUTRIENTS[key].unit, data: days.map((d) => ({ label: formatLocalDate(d.date, "short"), value: totalValue(d.totals, key), date: d.date })) },
        mealIds: foods.flatMap((f) => f.mealIds).slice(0, 20),
        range: r,
        dataNote: note(s, [key]),
        insufficient: days.length === 0,
      };
    },
  }),
  Q({
    id: "times_eaten",
    category: "history",
    label: "How many times have I eaten a selected ingredient?",
    params: ["food", "range"],
    defaultDays: 30,
    run: (ctx, p) => {
      const r = rangeFor(ctx, p, 30);
      const s = subSliceOf(ctx.slice, r);
      const food = (p.food ?? "").trim();
      const t = food ? timesEaten(s, food) : { count: 0, mealIds: [], matchedNames: [] };
      return {
        questionId: "times_eaten",
        question: food ? `How many times have I eaten ${food}?` : "How many times have I eaten a selected ingredient?",
        headline: !food ? "Type an ingredient to count." : t.count ? `${t.count} meal${t.count === 1 ? "" : "s"} included ${food} between ${fmtRange(r)}.` : `No logged meal included "${food}" in this range.`,
        evidence: t.matchedNames.map((n) => ({ label: "Matched ingredient", value: n })),
        mealIds: t.mealIds,
        range: r,
        dataNote: note(s),
        insufficient: !food || t.count === 0,
      };
    },
  }),
];

export const QUESTION_BY_ID: Record<string, QuestionDef> = Object.fromEntries(QUESTIONS.map((q) => [q.id, q]));

export const CATEGORY_LABELS: Record<QuestionCategory, string> = {
  habits: "Eating habits",
  nutrition: "Nutritional analysis",
  comparison: "Meal comparisons",
  history: "Historical questions",
};

/** General food-source facts used only as optional, non-prescriptive suggestions. */
export const COMMON_SOURCES: Partial<Record<NutrientKey, string[]>> = {
  fiber: ["beans and lentils", "oats", "whole grains", "berries", "vegetables", "chia and flax seeds"],
  iron: ["lean red meat", "lentils and beans", "tofu", "spinach", "fortified cereals", "pumpkin seeds"],
  calcium: ["milk and yogurt", "cheese", "fortified plant milks", "sardines", "tofu set with calcium", "leafy greens"],
  potassium: ["potatoes", "bananas", "beans", "yogurt", "spinach", "salmon"],
  magnesium: ["pumpkin seeds", "almonds", "spinach", "black beans", "whole grains", "dark chocolate"],
  vitamin_d: ["salmon and other oily fish", "fortified milk", "egg yolks", "mushrooms exposed to UV light"],
  vitamin_c: ["citrus fruit", "bell peppers", "strawberries", "broccoli", "kiwi"],
  vitamin_a: ["sweet potatoes", "carrots", "spinach", "liver", "eggs", "red peppers"],
  vitamin_e: ["sunflower seeds", "almonds", "spinach", "avocado", "vegetable oils"],
  vitamin_k: ["kale", "spinach", "broccoli", "brussels sprouts", "natto"],
  folate: ["lentils", "spinach", "asparagus", "avocado", "fortified grains"],
  vitamin_b12: ["meat", "fish", "eggs", "dairy", "fortified foods and nutritional yeast"],
  zinc: ["oysters", "beef", "pumpkin seeds", "chickpeas", "cashews"],
  omega3: ["salmon", "sardines", "walnuts", "chia seeds", "flaxseed"],
  choline: ["eggs", "beef", "chicken", "fish", "soybeans"],
  selenium: ["brazil nuts", "tuna", "sardines", "eggs", "brown rice"],
  protein: ["chicken", "fish", "eggs", "Greek yogurt", "beans and lentils", "tofu"],
  thiamin: ["pork", "whole grains", "beans", "sunflower seeds"],
  riboflavin: ["milk", "eggs", "almonds", "mushrooms"],
  niacin: ["chicken", "tuna", "peanuts", "whole grains"],
  vitamin_b6: ["chickpeas", "salmon", "potatoes", "bananas", "poultry"],
  phosphorus: ["dairy", "meat", "fish", "beans", "nuts"],
  copper: ["shellfish", "nuts and seeds", "whole grains", "dark chocolate"],
  manganese: ["whole grains", "nuts", "legumes", "tea"],
  iodine: ["seaweed", "fish", "dairy", "iodised salt"],
  pantothenic_acid: ["chicken", "beef", "mushrooms", "avocado", "whole grains"],
  biotin: ["eggs", "almonds", "sweet potatoes", "salmon"],
};

export function runQuestion(id: string, ctx: QuestionContext, params: QuestionParams = {}): Answer | null {
  const q = QUESTION_BY_ID[id];
  if (!q) return null;
  return q.run(ctx, params);
}

export { addLocalDays };
