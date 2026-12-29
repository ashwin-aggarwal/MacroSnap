import { MICRO_KEYS, NUTRIENTS, type NutrientKey } from "@/lib/nutrients/registry";

/**
 * Widget registry: the catalogue the "Customize dashboard" UI offers and the
 * renderer switches on. Config shapes are validated when saved.
 */
export type WidgetSize = "small" | "medium" | "large" | "full";

export type WidgetType =
  | "nutrient_today"
  | "micronutrient_overview"
  | "nutritional_gaps"
  | "meal_timeline"
  | "recent_photos"
  | "daily_summary"
  | "weekly_summary"
  | "monthly_summary"
  | "nutrient_trend"
  | "range_comparison"
  | "frequent_foods"
  | "food_variety"
  | "saved_meals"
  | "nutrient_contributors"
  | "targets"
  | "pinned_question"
  | "logging_calendar"
  | "meal_distribution";

export interface DateSpan {
  start: string;
  end: string;
}

export interface WidgetConfig {
  nutrient?: NutrientKey;
  nutrients?: NutrientKey[];
  days?: 7 | 14 | 30 | 90;
  chart?: "line" | "bar";
  questionId?: string;
  questionParams?: Record<string, string>;
  compareDays?: 7 | 30;
  /** Fixed periods for a custom comparison; both must be set to take effect. */
  periodA?: DateSpan;
  periodB?: DateSpan;
  limit?: number;
}

export interface WidgetDefinition {
  type: WidgetType;
  name: string;
  description: string;
  defaultSize: WidgetSize;
  allowedSizes: WidgetSize[];
  /** Multiple instances allowed (e.g. trend per nutrient). */
  multiple: boolean;
  configFields: ("nutrient" | "nutrients" | "days" | "chart" | "compareDays" | "limit" | "question")[];
  defaultConfig: WidgetConfig;
  /** Hidden when the user turns off calories entirely. */
  calorieRelated?: boolean;
}

const W = (d: WidgetDefinition) => d;

export const WIDGETS: Record<WidgetType, WidgetDefinition> = {
  nutrient_today: W({ type: "nutrient_today", name: "Nutrient today", description: "Today's recorded total for one nutrient, with its reference amount.", defaultSize: "small", allowedSizes: ["small", "medium"], multiple: true, configFields: ["nutrient"], defaultConfig: { nutrient: "protein" } }),
  micronutrient_overview: W({ type: "micronutrient_overview", name: "Micronutrient overview", description: "Seven-day recorded averages for your vitamins and minerals against the reference amounts.", defaultSize: "large", allowedSizes: ["medium", "large", "full"], multiple: false, configFields: ["nutrients", "days"], defaultConfig: { nutrients: MICRO_KEYS, days: 7 } }),
  nutritional_gaps: W({ type: "nutritional_gaps", name: "Possible nutritional gaps", description: "Nutrients that were low in your recorded intake across both the 7-day and 30-day windows.", defaultSize: "medium", allowedSizes: ["medium", "large"], multiple: false, configFields: [], defaultConfig: {} }),
  meal_timeline: W({ type: "meal_timeline", name: "Today's meals", description: "The meals logged today in order.", defaultSize: "medium", allowedSizes: ["medium", "large", "full"], multiple: false, configFields: [], defaultConfig: {} }),
  recent_photos: W({ type: "recent_photos", name: "Recent photos", description: "Your latest food photos.", defaultSize: "medium", allowedSizes: ["medium", "large", "full"], multiple: false, configFields: ["limit"], defaultConfig: { limit: 6 } }),
  daily_summary: W({ type: "daily_summary", name: "Daily summary", description: "A short written summary of today.", defaultSize: "medium", allowedSizes: ["medium", "large"], multiple: false, configFields: [], defaultConfig: {} }),
  weekly_summary: W({ type: "weekly_summary", name: "Weekly summary", description: "A short written summary of the current week.", defaultSize: "medium", allowedSizes: ["medium", "large"], multiple: false, configFields: [], defaultConfig: {} }),
  monthly_summary: W({ type: "monthly_summary", name: "Monthly summary", description: "A short written summary of this month so far.", defaultSize: "medium", allowedSizes: ["medium", "large"], multiple: false, configFields: [], defaultConfig: {} }),
  nutrient_trend: W({ type: "nutrient_trend", name: "Nutrient trend", description: "Daily recorded values for one nutrient over 7, 14, 30 or 90 days.", defaultSize: "large", allowedSizes: ["medium", "large", "full"], multiple: true, configFields: ["nutrient", "days", "chart"], defaultConfig: { nutrient: "protein", days: 7, chart: "line" } }),
  range_comparison: W({ type: "range_comparison", name: "Period comparison", description: "Two periods side by side for selected nutrients: recent against earlier, or any dates you pick.", defaultSize: "medium", allowedSizes: ["medium", "large"], multiple: true, configFields: ["nutrients", "compareDays"], defaultConfig: { nutrients: ["protein", "fiber"], compareDays: 7 } }),
  frequent_foods: W({ type: "frequent_foods", name: "Frequently eaten foods", description: "The foods that appear most often in your journal.", defaultSize: "medium", allowedSizes: ["medium", "large"], multiple: false, configFields: ["days", "limit"], defaultConfig: { days: 30, limit: 8 } }),
  food_variety: W({ type: "food_variety", name: "Food variety", description: "Distinct foods and food groups this week versus last week.", defaultSize: "small", allowedSizes: ["small", "medium"], multiple: false, configFields: [], defaultConfig: {} }),
  saved_meals: W({ type: "saved_meals", name: "Saved meals", description: "One-tap logging for your saved foods and recipes.", defaultSize: "medium", allowedSizes: ["medium", "large"], multiple: false, configFields: ["limit"], defaultConfig: { limit: 6 } }),
  nutrient_contributors: W({ type: "nutrient_contributors", name: "Nutrient contributors", description: "Which foods supplied most of a nutrient.", defaultSize: "medium", allowedSizes: ["medium", "large"], multiple: true, configFields: ["nutrient", "days"], defaultConfig: { nutrient: "fiber", days: 7 } }),
  targets: W({ type: "targets", name: "Targets", description: "Today's recorded intake against your chosen targets.", defaultSize: "medium", allowedSizes: ["medium", "large"], multiple: false, configFields: ["nutrients"], defaultConfig: { nutrients: ["protein", "fiber", "calories"] }, calorieRelated: true }),
  pinned_question: W({ type: "pinned_question", name: "Pinned insight", description: "An answer from the Insights tab, kept on your dashboard.", defaultSize: "medium", allowedSizes: ["medium", "large", "full"], multiple: true, configFields: ["question"], defaultConfig: { questionId: "most_eaten_week", questionParams: { days: "7" } } }),
  logging_calendar: W({ type: "logging_calendar", name: "Logging calendar", description: "Which days you logged over the last weeks.", defaultSize: "medium", allowedSizes: ["medium", "large"], multiple: false, configFields: [], defaultConfig: {} }),
  meal_distribution: W({ type: "meal_distribution", name: "Meals by time of day", description: "When you tend to eat, over the last 30 days.", defaultSize: "medium", allowedSizes: ["medium", "large"], multiple: false, configFields: ["days"], defaultConfig: { days: 30 } }),
};

export const WIDGET_LIST = Object.values(WIDGETS);

export interface LayoutWidget {
  id: string;
  type: WidgetType;
  position: number;
  size: WidgetSize;
  config: WidgetConfig;
  hidden: boolean;
}

export type PresetId = "minimal" | "macros" | "micronutrients" | "journal" | "full";

export interface Preset {
  id: PresetId;
  name: string;
  description: string;
  widgets: { type: WidgetType; size?: WidgetSize; config?: WidgetConfig }[];
}

export const PRESETS: Record<PresetId, Preset> = {
  minimal: {
    id: "minimal",
    name: "Minimal",
    description: "Today's meals and a protein count. Nothing else.",
    widgets: [
      { type: "meal_timeline", size: "medium" },
      { type: "nutrient_today", config: { nutrient: "protein" } },
      { type: "daily_summary" },
    ],
  },
  macros: {
    id: "macros",
    name: "Macros",
    description: "Calories, protein, carbs, fat and fiber with a weekly trend.",
    widgets: [
      { type: "nutrient_today", config: { nutrient: "calories" } },
      { type: "nutrient_today", config: { nutrient: "protein" } },
      { type: "nutrient_today", config: { nutrient: "carbs" } },
      { type: "nutrient_today", config: { nutrient: "fat" } },
      { type: "nutrient_today", config: { nutrient: "fiber" } },
      { type: "nutrient_trend", config: { nutrient: "protein", days: 7, chart: "line" } },
      { type: "meal_timeline" },
      { type: "weekly_summary" },
    ],
  },
  micronutrients: {
    id: "micronutrients",
    name: "Micronutrients",
    description: "Vitamins and minerals, possible gaps and contributors.",
    widgets: [
      { type: "micronutrient_overview", size: "full" },
      { type: "nutritional_gaps" },
      { type: "nutrient_contributors", config: { nutrient: "iron", days: 7 } },
      { type: "nutrient_contributors", config: { nutrient: "calcium", days: 7 } },
      { type: "meal_timeline" },
    ],
  },
  journal: {
    id: "journal",
    name: "Food journal",
    description: "Photos, timeline, frequent foods and variety. No numbers up front.",
    widgets: [
      { type: "recent_photos", size: "large" },
      { type: "meal_timeline" },
      { type: "frequent_foods" },
      { type: "food_variety" },
      { type: "logging_calendar" },
      { type: "daily_summary" },
    ],
  },
  full: {
    id: "full",
    name: "Full nutrition overview",
    description: "Everything: macros, micronutrients, gaps, trends, summaries and habits.",
    widgets: [
      { type: "nutrient_today", config: { nutrient: "calories" } },
      { type: "nutrient_today", config: { nutrient: "protein" } },
      { type: "nutrient_today", config: { nutrient: "fiber" } },
      { type: "nutrient_today", config: { nutrient: "carbs" } },
      { type: "meal_timeline" },
      { type: "daily_summary" },
      { type: "nutrient_trend", size: "full", config: { nutrient: "protein", days: 14, chart: "line" } },
      { type: "micronutrient_overview", size: "full" },
      { type: "nutritional_gaps" },
      { type: "nutrient_contributors", config: { nutrient: "fiber", days: 7 } },
      { type: "frequent_foods" },
      { type: "food_variety" },
      { type: "range_comparison" },
      { type: "logging_calendar" },
      { type: "meal_distribution" },
      { type: "weekly_summary" },
      { type: "monthly_summary" },
      { type: "recent_photos" },
      { type: "saved_meals" },
    ],
  },
};

export const DEFAULT_PRESET: PresetId = "macros";

export function widgetTitle(w: { type: WidgetType; config: WidgetConfig }): string {
  const def = WIDGETS[w.type];
  switch (w.type) {
    case "nutrient_today":
      return w.config.nutrient ? `${NUTRIENTS[w.config.nutrient].name} today` : def.name;
    case "nutrient_trend":
      return w.config.nutrient ? `${NUTRIENTS[w.config.nutrient].name}, ${w.config.days ?? 7} days` : def.name;
    case "nutrient_contributors":
      return w.config.nutrient ? `${NUTRIENTS[w.config.nutrient].name} sources` : def.name;
    default:
      return def.name;
  }
}
