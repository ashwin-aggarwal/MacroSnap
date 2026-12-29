import "server-only";
import {
  compareRanges,
  dailySeries,
  dailyTotals,
  foodFrequency,
  foodVariety,
  gapInsights,
  mealsByHour,
  nutrientAverage,
  nutrientContributors,
  subSliceOf,
} from "@/lib/analytics/engine-helpers";
import type { JournalSlice } from "@/lib/analytics/data";
import { runQuestion, type QuestionContext, type QuestionParams } from "@/lib/analytics/questions";
import type { DateSpan, LayoutWidget } from "@/lib/dashboard/widgets";
import type { MealListItem } from "@/lib/meals/types";
import { MICRO_KEYS, type NutrientKey } from "@/lib/nutrients/registry";
import { referenceValueFor } from "@/lib/nutrients/reference";
import { totalCoverage, totalValue } from "@/lib/nutrition/math";
import type { SavedFood } from "@/lib/saved-foods/service";
import { formatLocalDate, subLocalDays, weekStartOf, addLocalDays, dateRange } from "@/lib/time";
import type { UserContext } from "@/lib/user/context";
import type { SummaryData, WidgetData } from "./widget-data";

export interface BuildInput {
  ctx: UserContext;
  /** 90 days up to and including today. */
  slice: JournalSlice;
  /** Recent meals, newest first. */
  meals: MealListItem[];
  savedFoods: SavedFood[];
  daily: SummaryData | null;
  weekly: SummaryData | null;
  monthly: SummaryData | null;
}

const NO_SUMMARY: SummaryData = { text: null, mode: "deterministic", provider: "deterministic", model: "templates", cached: false, fallbackReason: null };

const spanLabel = (s: DateSpan) => `${formatLocalDate(s.start, "short")} to ${formatLocalDate(s.end, "short")}`;

export function buildWidgetData(widget: LayoutWidget, input: BuildInput): WidgetData {
  const { ctx, slice, meals, savedFoods } = input;
  const { today, prefs, customTargets, enabledNutrients } = ctx;
  const config = widget.config;
  const showCalories = prefs.show_calories;
  const allowed = (k: NutrientKey) => showCalories || k !== "calories";
  const lastDays = (n: number, end = today) => subSliceOf(slice, { start: subLocalDays(end, n - 1), end });
  const reference = (k: NutrientKey) => referenceValueFor(k, prefs.reference_system, customTargets);
  const todayTotals = () => dailyTotals(lastDays(1))[0];
  const todayValue = (k: NutrientKey) => {
    const d = todayTotals();
    return { key: k, value: d ? totalValue(d.totals, k) : null, coverage: d ? totalCoverage(d.totals, k) : 0, reference: reference(k) };
  };

  switch (widget.type) {
    case "nutrient_today": {
      const key = config.nutrient ?? "protein";
      return { type: widget.type, mealCount: todayTotals()?.mealCount ?? 0, item: allowed(key) ? todayValue(key) : null };
    }
    case "micronutrient_overview": {
      const days = config.days ?? 7;
      const s = lastDays(days);
      const rows = (config.nutrients ?? MICRO_KEYS).filter(allowed).map((key) => {
        const a = nutrientAverage(s, key);
        return { key, value: a.average, coverage: a.coverage, daysWithValue: a.daysWithValue, reference: reference(key) };
      });
      return { type: widget.type, days, loggedDays: s.loggedDays.length, rows };
    }
    case "nutritional_gaps": {
      const seven = lastDays(7);
      const thirty = lastDays(30);
      const items = gapInsights(seven, thirty, enabledNutrients.filter(allowed), { referenceSystem: prefs.reference_system, customTargets });
      return {
        type: widget.type,
        loggedDays7: seven.loggedDays.length,
        loggedDays30: thirty.loggedDays.length,
        items: items.map(({ key, name, verdict, message }) => ({ key, name, verdict, message })),
      };
    }
    case "meal_timeline":
      return { type: widget.type, showCalories, meals: meals.filter((m) => m.localDate === today).sort((a, b) => a.localTime.localeCompare(b.localTime)) };
    case "recent_photos":
      return {
        type: widget.type,
        photos: meals
          .flatMap((m) => (m.photo?.url ? [{ mealId: m.id, url: m.photo.url, title: m.title, isDemo: m.isDemo }] : []))
          .slice(0, config.limit ?? 6),
      };
    case "daily_summary":
      return { type: widget.type, ...(input.daily ?? NO_SUMMARY) };
    case "weekly_summary":
      return { type: widget.type, ...(input.weekly ?? NO_SUMMARY) };
    case "monthly_summary":
      return { type: widget.type, ...(input.monthly ?? NO_SUMMARY) };
    case "nutrient_trend": {
      const key = config.nutrient ?? "protein";
      const days = config.days ?? 7;
      const s = lastDays(days);
      const show = allowed(key);
      return {
        type: widget.type,
        nutrient: show ? key : null,
        chart: config.chart ?? "line",
        days,
        loggedDays: s.loggedDays.length,
        points: show ? dailySeries(s, key).map((d) => ({ label: formatLocalDate(d.date, "short"), value: d.value, muted: !d.logged, date: d.date })) : [],
        reference: reference(key),
      };
    }
    case "range_comparison": {
      const days = config.compareDays ?? 7;
      const { periodA, periodB } = config;
      const custom = periodA && periodB ? { a: spanLabel(periodA), b: spanLabel(periodB) } : null;
      const current = periodA && periodB ? subSliceOf(slice, periodA) : lastDays(days);
      const previous = periodA && periodB ? subSliceOf(slice, periodB) : lastDays(days, subLocalDays(today, days));
      const rows = (config.nutrients ?? (["protein", "fiber"] as NutrientKey[])).filter(allowed).map((key) => {
        const c = compareRanges(current, previous, key);
        return { key, current: c.current.average, previous: c.previous.average, delta: c.delta, deltaPercent: c.deltaPercent, currentDays: c.current.daysWithValue, previousDays: c.previous.daysWithValue };
      });
      return { type: widget.type, days, custom, rows };
    }
    case "frequent_foods": {
      const days = config.days ?? 30;
      const s = lastDays(days);
      return { type: widget.type, days, loggedDays: s.loggedDays.length, rows: foodFrequency(s, config.limit ?? 8).map(({ name, count }) => ({ name, count })) };
    }
    case "food_variety":
      // Rolling 7-day windows, matching the "variety_change" insight.
      return { type: widget.type, thisWeek: foodVariety(lastDays(7)), lastWeek: foodVariety(lastDays(7, subLocalDays(today, 7))) };
    case "saved_meals":
      return {
        type: widget.type,
        showCalories,
        foods: savedFoods.slice(0, config.limit ?? 6).map((f) => ({
          id: f.id,
          name: f.name,
          servingLabel: f.servingLabel,
          calories: showCalories ? (f.nutrients.calories?.value ?? null) : null,
          protein: f.nutrients.protein?.value ?? null,
        })),
      };
    case "nutrient_contributors": {
      const key = config.nutrient ?? "fiber";
      const days = config.days ?? 7;
      const s = lastDays(days);
      const show = allowed(key);
      return {
        type: widget.type,
        nutrient: show ? key : null,
        days,
        loggedDays: s.loggedDays.length,
        rows: show ? nutrientContributors(s, key).map(({ name, total, share }) => ({ name, total, share })) : [],
      };
    }
    case "targets":
      return {
        type: widget.type,
        mealCount: todayTotals()?.mealCount ?? 0,
        rows: (config.nutrients ?? (["protein", "fiber", "calories"] as NutrientKey[])).filter(allowed).map(todayValue),
      };
    case "pinned_question": {
      const questionId = config.questionId ?? null;
      const qctx: QuestionContext = { today, referenceSystem: prefs.reference_system, customTargets, enabledNutrients: enabledNutrients.filter(allowed), slice };
      // Pinned params store a rolling "days" window; convert it to a concrete range ending today.
      const raw = { ...(config.questionParams ?? {}) } as Record<string, string>;
      const rollingDays = Number(raw.days);
      delete raw.days;
      const params: QuestionParams = { ...(raw as QuestionParams), ...(Number.isFinite(rollingDays) && rollingDays > 0 ? { startDate: subLocalDays(today, rollingDays - 1), endDate: today } : {}) };
      const answer = questionId ? runQuestion(questionId, qctx, params) : null;
      return { type: widget.type, questionId, answer: answer && !showCalories ? withoutCalories(answer) : answer };
    }
    case "logging_calendar": {
      const start = subLocalDays(weekStartOf(today), 49);
      const logged = new Set(slice.loggedDays);
      return { type: widget.type, cells: dateRange(start, addLocalDays(start, 55)).map((date) => ({ date, logged: logged.has(date), future: date > today })) };
    }
    case "meal_distribution": {
      const days = config.days ?? 30;
      const s = lastDays(days);
      return {
        type: widget.type,
        days,
        mealCount: s.meals.length,
        points: mealsByHour(s).map(({ hour, count }) => ({ label: `${hour % 12 === 0 ? 12 : hour % 12}${hour < 12 ? "a" : "p"}`, value: count })),
      };
    }
  }
}

/** Strip calorie figures from an answer for users who turned calories off. */
function withoutCalories<A extends NonNullable<ReturnType<typeof runQuestion>>>(answer: A): A {
  const clean = (s: string) => s.replace(/\s*\([^()]*kcal\)/g, "").replace(/\s*Recorded total: \d+ kcal\./g, "");
  return {
    ...answer,
    evidence: answer.evidence.filter((e) => !/^[\d,.]+ kcal$/.test(e.value)).map((e) => ({ ...e, value: clean(e.value) })),
    chart: answer.chart?.unit === "kcal" ? undefined : answer.chart,
    headline: /kcal/.test(answer.headline) ? "Calorie figures are hidden in your settings." : answer.headline,
    dataNote: clean(answer.dataNote),
  };
}
