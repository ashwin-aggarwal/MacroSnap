import type { QuestionCategory, QuestionDef } from "@/lib/analytics/questions";

export type CatalogueQuestion = { id: string; category: QuestionCategory; label: string; params: QuestionDef["params"]; defaultDays: number };

/** Parameters as they appear in the URL and in a pinned widget (all strings). */
export type InsightParams = { nutrient?: string; mealType?: string; date?: string; food?: string; days?: string; start?: string; end?: string };
