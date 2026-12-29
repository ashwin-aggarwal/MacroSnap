import type { ChartPoint } from "@/components/charts/notebook-chart";
import type { MealListItem } from "@/lib/meals/types";
import type { NutrientKey } from "@/lib/nutrients/registry";
import type { Answer } from "@/lib/analytics/questions";
import type { GapInsight, VarietyStats } from "@/lib/analytics/engine";

/** Plain, serialisable data for each widget, computed on the server. */

export interface Reference {
  value: number;
  source: "custom" | "system";
  isLimit: boolean;
}

export interface NutrientValue {
  key: NutrientKey;
  value: number | null;
  /** 0..1, share of the logged food that has data for this nutrient. */
  coverage: number;
  reference: Reference | null;
}

export interface SummaryData {
  /** The mode chosen in Settings, which may differ from the mode that produced the text. */
  requestedMode?: string;
  text: string | null;
  mode: string;
  provider: string;
  model: string;
  cached: boolean;
  fallbackReason: string | null;
}

export type WidgetData =
  | { type: "nutrient_today"; mealCount: number; item: NutrientValue | null }
  | {
      type: "micronutrient_overview";
      days: number;
      loggedDays: number;
      rows: (NutrientValue & { daysWithValue: number })[];
    }
  | { type: "nutritional_gaps"; loggedDays7: number; loggedDays30: number; items: { key: NutrientKey; name: string; verdict: GapInsight["verdict"]; message: string }[] }
  | { type: "meal_timeline"; meals: MealListItem[]; showCalories: boolean }
  | { type: "recent_photos"; photos: { mealId: string; url: string; title: string; isDemo: boolean }[] }
  | ({ type: "daily_summary" } & SummaryData)
  | ({ type: "weekly_summary" } & SummaryData)
  | ({ type: "monthly_summary" } & SummaryData)
  | { type: "nutrient_trend"; nutrient: NutrientKey | null; chart: "line" | "bar"; days: number; loggedDays: number; points: ChartPoint[]; reference: Reference | null }
  | {
      type: "range_comparison";
      days: number;
      /** Set for a comparison of two chosen periods. */
      custom: { a: string; b: string } | null;
      rows: { key: NutrientKey; current: number | null; previous: number | null; delta: number | null; deltaPercent: number | null; currentDays: number; previousDays: number }[];
    }
  | { type: "frequent_foods"; days: number; loggedDays: number; rows: { name: string; count: number }[] }
  | { type: "food_variety"; thisWeek: VarietyStats; lastWeek: VarietyStats }
  | { type: "saved_meals"; foods: { id: string; name: string; servingLabel: string; calories: number | null; protein: number | null }[]; showCalories: boolean }
  | { type: "nutrient_contributors"; nutrient: NutrientKey | null; days: number; loggedDays: number; rows: { name: string; total: number; share: number }[] }
  | { type: "targets"; mealCount: number; rows: NutrientValue[] }
  | { type: "pinned_question"; questionId: string | null; answer: Answer | null }
  | { type: "logging_calendar"; cells: { date: string; logged: boolean; future: boolean }[] }
  | { type: "meal_distribution"; days: number; mealCount: number; points: ChartPoint[] };

export type DataFor<T extends WidgetData["type"]> = Extract<WidgetData, { type: T }>;
