import { z } from "zod";
import { NUTRIENT_KEYS } from "@/lib/nutrients/registry";
import type { IngredientInput, NutrientMap } from "@/lib/nutrition/types";

export const NutrientSourceSchema = z.enum(["user", "label", "database", "ai", "unknown"]);
export const MealTypeSchema = z.enum(["breakfast", "lunch", "dinner", "snack", "other"]);
export const NutrientKeySchema = z.enum(NUTRIENT_KEYS);

export const NutrientMapSchema = z.partialRecord(
  NutrientKeySchema,
  z.object({ value: z.number().finite().nullable(), source: NutrientSourceSchema }),
);

export const IngredientInputSchema = z.object({
  name: z.string().min(1).max(200),
  quantity: z.number().nonnegative().finite().nullable().default(null),
  unit: z.string().max(32).nullable().default(null),
  grams: z.number().nonnegative().finite().nullable().default(null),
  gramsSource: NutrientSourceSchema.default("user"),
  foodReferenceId: z.string().max(64).nullable().default(null),
  matchConfidence: z.number().min(0).max(1).nullable().default(null),
  portionNote: z.string().max(200).nullable().default(null),
  included: z.boolean().default(true),
  nutrients: NutrientMapSchema.default({}),
  savedFoodId: z.string().uuid().nullable().default(null),
  savedFoodVersion: z.number().int().positive().nullable().default(null),
  libraryCandidates: z.array(z.object({ id: z.string().uuid(), name: z.string().max(220) })).max(10).default([]),
  matchCandidates: z.array(z.object({ id: z.string(), description: z.string(), score: z.number() })).max(10).optional(),
});

export type IngredientInputDto = z.infer<typeof IngredientInputSchema>;

export function toIngredientInput(dto: IngredientInputDto): IngredientInput & { matchCandidates?: { id: string; description: string; score: number }[] } {
  return { ...dto, nutrients: dto.nutrients as NutrientMap };
}

/** Staples the person says are in a meal, each with an optional amount. */
export const StaplePicksSchema = z
  .array(z.object({ id: z.string().uuid(), quantity: z.number().positive().max(10_000).nullable().default(null), unit: z.string().max(32).nullable().default(null) }))
  .max(12);

export const DateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD");
export const TimeSchema = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Expected HH:mm");
