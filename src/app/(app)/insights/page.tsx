import { InsightsClient } from "@/components/insights/insights-client";
import type { InsightParams } from "@/components/insights/types";
import { askFreeText, questionContext, type AskResult } from "@/lib/analytics/ask";
import { CATEGORY_LABELS, QUESTIONS, runQuestion, type Answer, type QuestionParams } from "@/lib/analytics/questions";
import { isNutrientKey } from "@/lib/nutrients/registry";
import { isoDateSchemaValid, subLocalDays, type MealType } from "@/lib/time";
import { requireUser } from "@/lib/user/context";

export const metadata = { title: "Insights" };

const MEAL_TYPES: MealType[] = ["breakfast", "lunch", "dinner", "snack", "other"];

export default async function InsightsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requireUser();
  const sp = await searchParams;
  const one = (k: string) => {
    const v = sp[k];
    return typeof v === "string" && v ? v : undefined;
  };

  // Only well-formed values are passed on; anything else is dropped.
  const params: InsightParams = {};
  const nutrient = one("nutrient");
  if (isNutrientKey(nutrient)) params.nutrient = nutrient;
  const mealType = one("mealType") as MealType | undefined;
  if (mealType && MEAL_TYPES.includes(mealType)) params.mealType = mealType;
  const date = one("date");
  if (date && isoDateSchemaValid(date)) params.date = date;
  const food = one("food");
  if (food) params.food = food.slice(0, 60);
  const days = one("days");
  if (days && ["7", "14", "30", "75"].includes(days)) params.days = days;
  const start = one("start");
  const end = one("end");
  if (days === "custom" && start && end && isoDateSchemaValid(start) && isoDateSchemaValid(end) && start <= end) Object.assign(params, { days, start, end });

  const questionId = one("question");
  const text = one("q")?.slice(0, 300);
  let initialAnswer: Answer | null = null;
  let initialAsk: AskResult | null = null;

  if (questionId) {
    const { days: d, start: from, end: to, ...rest } = params;
    const query = { ...rest, ...(d === "custom" ? { startDate: from, endDate: to } : d ? { startDate: subLocalDays(ctx.today, Number(d) - 1), endDate: ctx.today } : {}) } as QuestionParams; // validated above
    initialAnswer = runQuestion(questionId, await questionContext(ctx, query.startDate), query);
  } else if (text && text.trim().length >= 3) {
    initialAsk = await askFreeText(ctx, text.trim());
  }

  return (
    <InsightsClient
      questions={QUESTIONS.map((q) => ({ id: q.id, category: q.category, label: q.label, params: q.params, defaultDays: q.defaultDays }))}
      categories={CATEGORY_LABELS}
      enabledNutrients={ctx.enabledNutrients}
      today={ctx.today}
      initialQuestionId={initialAnswer ? (questionId ?? null) : null}
      initialParams={params}
      initialAnswer={initialAnswer ?? initialAsk?.answer ?? null}
      initialText={text ?? ""}
      initialExplanation={initialAsk?.explanation ?? null}
      initialSuggestions={initialAsk?.suggestions ?? []}
    />
  );
}
