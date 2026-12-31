import { z } from "zod";

/**
 * Structured output contract shared by every vision provider. Every provider
 * response is validated against this schema before anything is persisted.
 */
export const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack", "other"] as const;

export const AiIngredientSchema = z.object({
  name: z.string().min(1).max(120).describe("Short generic food name, e.g. 'grilled chicken breast'"),
  quantity: z.number().nonnegative().nullable().describe("Estimated count or amount in `unit`"),
  unit: z.string().max(32).nullable().describe("Unit for quantity, e.g. 'g', 'cup', 'piece', 'slice'"),
  grams: z.number().nonnegative().nullable().describe("Best estimate of edible weight in grams for this ingredient"),
  preparation: z.string().max(80).nullable().describe("Cooking method or state, e.g. 'fried in oil', 'raw'"),
  confidence: z.number().min(0).max(1).describe("Confidence that the ingredient is present and the portion is right"),
  estimated_macros: z
    .object({
      calories: z.number().nonnegative(),
      protein: z.number().nonnegative(),
      carbs: z.number().nonnegative(),
      fat: z.number().nonnegative(),
    })
    .nullable()
    .describe("Rough macros for this ingredient's stated amount; used only when no database entry matches"),
});

export const AiLabelNutrientSchema = z.object({
  key: z.string().describe("Nutrient key such as calories, protein, carbs, fat, saturated_fat, fiber, sugar, added_sugar, sodium, calcium, iron, potassium, vitamin_d"),
  value: z.number().nonnegative(),
  unit: z.string().max(10),
});

export const AiMealEstimateSchema = z.object({
  is_food: z.boolean().describe("False when the image does not show food or a nutrition label"),
  title: z.string().min(1).max(80).describe("Short meal title, e.g. 'Chicken rice bowl'"),
  meal_type: z.enum(MEAL_TYPES).nullable(),
  ingredients: z.array(AiIngredientSchema).max(25),
  assumptions: z.array(z.string().max(200)).max(10).describe("Assumptions made about hidden ingredients, oils, portions"),
  confidence: z.number().min(0).max(1).describe("Overall confidence in the estimate"),
  clarifying_question: z
    .string()
    .max(200)
    .nullable()
    .describe("One short question only if the answer would significantly change the estimate; otherwise null"),
  nutrition_label: z
    .object({
      serving_size_text: z.string().max(80).nullable(),
      serving_grams: z.number().nonnegative().nullable(),
      servings_consumed: z.number().positive().nullable(),
      nutrients: z.array(AiLabelNutrientSchema).max(40),
    })
    .nullable()
    .describe("Only when the image is a nutrition facts label; values are per serving"),
});

export type AiMealEstimate = z.infer<typeof AiMealEstimateSchema>;
export type AiIngredient = z.infer<typeof AiIngredientSchema>;

/** Transcription of a package label. Nothing here is estimated. */
export const AiLabelSchema = z.object({
  readable: z.boolean().describe("False when no nutrition panel can be read"),
  product_name: z.string().max(120).nullable().describe("Product name without the brand"),
  brand: z.string().max(80).nullable(),
  serving_size_text: z.string().max(80).nullable().describe("Serving size exactly as printed, e.g. '2/3 cup (55g)'"),
  nutrients: z.array(AiLabelNutrientSchema).max(40).describe("Per-serving amounts. Keys: calories, protein, carbs, fat, saturated_fat, fiber, sugar, added_sugar, sodium, potassium, calcium, iron, magnesium, zinc, phosphorus, selenium, copper, manganese, iodine, choline, vitamin_a, vitamin_c, vitamin_d, vitamin_e, vitamin_k, thiamin, riboflavin, niacin, pantothenic_acid, vitamin_b6, biotin, folate, vitamin_b12, omega3"),
});
export type AiLabel = z.infer<typeof AiLabelSchema>;

/** The most foods taken from one document, so one reading has a known top cost. */
export const MAX_DOCUMENT_FOODS = 40;

/** Foods copied from a menu, chart or PDF. Nothing here is estimated. */
export const AiDocumentSchema = z.object({
  readable: z.boolean().describe("False when the document lists no nutrition values"),
  title: z.string().max(120).nullable().describe("Short title for the document, e.g. 'Campus dining nutrition guide'"),
  foods: z
    .array(AiLabelSchema.pick({ brand: true, serving_size_text: true, nutrients: true }).extend({ name: z.string().max(120).describe("Food name as printed") }))
    .max(MAX_DOCUMENT_FOODS),
  more_foods: z.boolean().describe("True when the document lists more foods than were returned"),
});
export type AiDocument = z.infer<typeof AiDocumentSchema>;

/** One food found on the web. Nothing here is estimated. */
export const AiLookupSchema = AiLabelSchema.pick({ brand: true, serving_size_text: true, nutrients: true }).extend({
  found: z.boolean().describe("False when no page in the results prints nutrition numbers for this food"),
  name: z.string().max(120).describe("Food name without the brand"),
  source_url: z.string().max(600).nullable().describe("Address of the one page every number was copied from"),
});
export type AiLookup = z.infer<typeof AiLookupSchema>;

export const AiCorrectionSchema = z.object({
  ingredients: z.array(AiIngredientSchema).max(25).describe("The full corrected ingredient list"),
  portion_multiplier: z.number().positive().max(10).describe("Whole-meal multiplier, 1 when unchanged, 0.5 for 'ate half'"),
  title: z.string().min(1).max(80).nullable(),
  summary_of_change: z.string().max(200),
});
export type AiCorrection = z.infer<typeof AiCorrectionSchema>;

/** Parse an untrusted JSON string into the meal schema. */
export function parseMealEstimate(raw: unknown): { ok: true; data: AiMealEstimate } | { ok: false; error: string } {
  let value = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(stripCodeFence(raw));
    } catch {
      return { ok: false, error: "Provider returned non-JSON output" };
    }
  }
  const result = AiMealEstimateSchema.safeParse(value);
  if (!result.success) return { ok: false, error: result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  return { ok: true, data: result.data };
}

export function parseCorrection(raw: unknown): { ok: true; data: AiCorrection } | { ok: false; error: string } {
  let value = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(stripCodeFence(raw));
    } catch {
      return { ok: false, error: "Provider returned non-JSON output" };
    }
  }
  const result = AiCorrectionSchema.safeParse(value);
  if (!result.success) return { ok: false, error: result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  return { ok: true, data: result.data };
}

export function stripCodeFence(text: string): string {
  const t = text.trim();
  const m = t.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return m ? m[1] : t;
}

/** JSON Schema (draft 2020-12) for providers that take a raw schema. */
export function mealEstimateJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(AiMealEstimateSchema, { target: "draft-2020-12" }) as Record<string, unknown>;
}
export function correctionJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(AiCorrectionSchema, { target: "draft-2020-12" }) as Record<string, unknown>;
}
