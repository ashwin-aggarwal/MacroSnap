import type { WidgetData } from "../widget-data";
import { SummaryText } from "./summary-text";
import { FoodVariety } from "./food-variety";
import { FrequentFoods } from "./frequent-foods";
import { LoggingCalendar } from "./logging-calendar";
import { MealDistribution } from "./meal-distribution";
import { MealTimeline } from "./meal-timeline";
import { MicronutrientOverview } from "./micronutrient-overview";
import { NutrientContributors } from "./nutrient-contributors";
import { NutrientToday } from "./nutrient-today";
import { NutrientTrend } from "./nutrient-trend";
import { NutritionalGaps } from "./nutritional-gaps";
import { PinnedQuestion } from "./pinned-question";
import { RangeComparison } from "./range-comparison";
import { RecentPhotos } from "./recent-photos";
import { SavedMeals } from "./saved-meals";
import { Targets } from "./targets";

export function WidgetBody({ data }: { data: WidgetData }) {
  switch (data.type) {
    case "nutrient_today":
      return <NutrientToday data={data} />;
    case "micronutrient_overview":
      return <MicronutrientOverview data={data} />;
    case "nutritional_gaps":
      return <NutritionalGaps data={data} />;
    case "meal_timeline":
      return <MealTimeline data={data} />;
    case "recent_photos":
      return <RecentPhotos data={data} />;
    case "daily_summary":
      return <SummaryText data={data} kind="daily" />;
    case "weekly_summary":
      return <SummaryText data={data} kind="weekly" />;
    case "monthly_summary":
      return <SummaryText data={data} kind="monthly" />;
    case "nutrient_trend":
      return <NutrientTrend data={data} />;
    case "range_comparison":
      return <RangeComparison data={data} />;
    case "frequent_foods":
      return <FrequentFoods data={data} />;
    case "food_variety":
      return <FoodVariety data={data} />;
    case "saved_meals":
      return <SavedMeals data={data} />;
    case "nutrient_contributors":
      return <NutrientContributors data={data} />;
    case "targets":
      return <Targets data={data} />;
    case "pinned_question":
      return <PinnedQuestion data={data} />;
    case "logging_calendar":
      return <LoggingCalendar data={data} />;
    case "meal_distribution":
      return <MealDistribution data={data} />;
  }
}
