import { z } from "zod";
import type { AiProvider, ProviderResponse, StructuredRequest, TextRequest } from "../types";
import { AiMealEstimateSchema, AiCorrectionSchema, type AiDocument, type AiLabel, type AiLookup } from "../schema";

/**
 * Deterministic mock provider for development, demos and automated tests.
 * Results are keyed off the user note so tests can steer the output.
 */
const MOCK_MEALS: Record<string, z.infer<typeof AiMealEstimateSchema>> = {
  default: {
    is_food: true,
    title: "Chicken rice bowl",
    meal_type: null,
    ingredients: [
      { name: "chicken breast, grilled", quantity: 1, unit: "piece", grams: 150, preparation: "grilled", confidence: 0.85, estimated_macros: null },
      { name: "white rice, cooked", quantity: 1, unit: "cup", grams: 160, preparation: "steamed", confidence: 0.8, estimated_macros: null },
      { name: "broccoli, cooked", quantity: 0.5, unit: "cup", grams: 80, preparation: "steamed", confidence: 0.7, estimated_macros: null },
      { name: "olive oil", quantity: 1, unit: "tsp", grams: 5, preparation: null, confidence: 0.4, estimated_macros: null },
    ],
    assumptions: ["Assumed about a teaspoon of oil was used in cooking.", "Rice portion estimated from bowl size."],
    confidence: 0.72,
    clarifying_question: null,
    nutrition_label: null,
  },
  eggs: {
    is_food: true,
    title: "Scrambled eggs on toast",
    meal_type: "breakfast",
    ingredients: [
      { name: "egg, whole, scrambled", quantity: 2, unit: "large", grams: 100, preparation: "scrambled", confidence: 0.9, estimated_macros: null },
      { name: "bread, whole wheat", quantity: 2, unit: "slice", grams: 56, preparation: "toasted", confidence: 0.85, estimated_macros: null },
      { name: "butter", quantity: 1, unit: "tsp", grams: 5, preparation: null, confidence: 0.5, estimated_macros: null },
    ],
    assumptions: ["Assumed butter on the toast."],
    confidence: 0.8,
    clarifying_question: null,
    nutrition_label: null,
  },
  salmon: {
    is_food: true,
    title: "Salmon with sweet potato and spinach",
    meal_type: "dinner",
    ingredients: [
      { name: "salmon, cooked", quantity: 1, unit: "fillet", grams: 170, preparation: "baked", confidence: 0.85, estimated_macros: null },
      { name: "sweet potato, baked", quantity: 1, unit: "medium", grams: 150, preparation: "baked", confidence: 0.8, estimated_macros: null },
      { name: "spinach, cooked", quantity: 1, unit: "cup", grams: 90, preparation: "sauteed", confidence: 0.7, estimated_macros: null },
      { name: "olive oil", quantity: 2, unit: "tsp", grams: 9, preparation: null, confidence: 0.4, estimated_macros: null },
    ],
    assumptions: ["Assumed oil used for sauteing the spinach."],
    confidence: 0.75,
    clarifying_question: null,
    nutrition_label: null,
  },
  question: {
    is_food: true,
    title: "Cola",
    meal_type: "snack",
    ingredients: [{ name: "cola", quantity: 1, unit: "can", grams: 355, preparation: null, confidence: 0.9, estimated_macros: null }],
    assumptions: ["Assumed regular (sugared) cola."],
    confidence: 0.5,
    clarifying_question: "Was this regular or diet cola?",
    nutrition_label: null,
  },
  label: {
    is_food: true,
    title: "Protein bar",
    meal_type: "snack",
    ingredients: [{ name: "protein bar", quantity: 1, unit: "bar", grams: 60, preparation: null, confidence: 0.95, estimated_macros: { calories: 210, protein: 20, carbs: 22, fat: 7 } }],
    assumptions: [],
    confidence: 0.95,
    clarifying_question: null,
    nutrition_label: {
      serving_size_text: "1 bar (60g)",
      serving_grams: 60,
      servings_consumed: 1,
      nutrients: [
        { key: "calories", value: 210, unit: "kcal" },
        { key: "protein", value: 20, unit: "g" },
        { key: "carbs", value: 22, unit: "g" },
        { key: "fat", value: 7, unit: "g" },
        { key: "saturated_fat", value: 3, unit: "g" },
        { key: "fiber", value: 5, unit: "g" },
        { key: "sugar", value: 6, unit: "g" },
        { key: "added_sugar", value: 4, unit: "g" },
        { key: "sodium", value: 180, unit: "mg" },
        { key: "calcium", value: 150, unit: "mg" },
        { key: "iron", value: 2, unit: "mg" },
      ],
    },
  },
  notfood: {
    is_food: false,
    title: "Not food",
    meal_type: null,
    ingredients: [],
    assumptions: [],
    confidence: 0.9,
    clarifying_question: null,
    nutrition_label: null,
  },
};

function pickMeal(text: string) {
  // Saved-food names are context, not the meal: only the person's note steers the sample.
  const t = (text.match(/User note[^"]*"""([\s\S]*?)"""/)?.[1] ?? (text.includes("No user note") ? "" : text)).toLowerCase();
  for (const key of Object.keys(MOCK_MEALS)) {
    if (key !== "default" && t.includes(key)) return MOCK_MEALS[key];
  }
  if (/\begg/.test(t)) return MOCK_MEALS.eggs;
  if (/salmon|fish/.test(t)) return MOCK_MEALS.salmon;
  if (/cola|soda/.test(t)) return MOCK_MEALS.question;
  if (/nutrition facts|label/.test(t)) return MOCK_MEALS.label;
  return MOCK_MEALS.default;
}

export class MockProvider implements AiProvider {
  id = "mock" as const;
  model = "mock-vision-1";
  supportsImages = true;
  supportsPdf = true;
  supportsWebSearch = true;
  supportsJsonSchema = true;

  async structured<T>(req: StructuredRequest<T>): Promise<ProviderResponse<T>> {
    // "simulate outage" in a note lets tests exercise the failure and retry path.
    if (process.env.MOCK_AI_FAIL === "1" || /simulate outage/i.test(req.text)) {
      const { AiProviderError } = await import("../types");
      throw new AiProviderError("The estimate service is not responding (simulated).", "provider_error", true);
    }
    const start = Date.now();
    let data: unknown;
    if (req.schemaName === "meal_correction") {
      const m = req.text.match(/User correction[^"]*"""([\s\S]*?)"""/);
      const correction = (m?.[1] ?? "").toLowerCase();
      const current = safeJson(req.text.match(/Current meal \(JSON\):\n([\s\S]*?)\n\nUser correction/)?.[1] ?? "{}");
      const ingredients = Array.isArray(current.ingredients) ? (current.ingredients as z.infer<typeof AiCorrectionSchema>["ingredients"]) : [];
      let next = ingredients.map((i) => ({ ...i }));
      let multiplier = 1;
      if (/half/.test(correction)) multiplier = 0.5;
      const remove = correction.match(/remove (?:the )?([a-z ]+)/);
      if (remove) next = next.filter((i) => !i.name.toLowerCase().includes(remove[1].trim()));
      const two = correction.match(/(two|2) (eggs?)/);
      if (two) next = next.map((i) => (/egg/.test(i.name.toLowerCase()) ? { ...i, quantity: 2, grams: 100 } : i));
      if (/more chicken/.test(correction)) next = next.map((i) => (/chicken/.test(i.name.toLowerCase()) ? { ...i, grams: (i.grams ?? 100) * 1.5 } : i));
      data = { ingredients: next, portion_multiplier: multiplier, title: null, summary_of_change: `Applied: ${correction.slice(0, 80)}` } satisfies z.infer<typeof AiCorrectionSchema>;
    } else if (req.schemaName === "journal_plan") {
      data = mockPlan(req.text);
    } else if (req.schemaName === "food_label") {
      data = {
        readable: true,
        product_name: "Oat granola",
        brand: "Mock Mills",
        serving_size_text: "2/3 cup (55g)",
        nutrients: [
          { key: "calories", value: 230, unit: "kcal" },
          { key: "Total Fat", value: 8, unit: "g" },
          { key: "saturated_fat", value: 1, unit: "g" },
          { key: "sodium", value: 160, unit: "mg" },
          { key: "Total Carbohydrate", value: 37, unit: "g" },
          { key: "fiber", value: 4, unit: "g" },
          { key: "sugar", value: 12, unit: "g" },
          { key: "protein", value: 3, unit: "g" },
          { key: "vitamin_d", value: 2, unit: "mcg" },
          { key: "calcium", value: 260, unit: "mg" },
          { key: "iron", value: 8, unit: "mg" },
        ],
      } satisfies AiLabel;
    } else if (req.schemaName === "food_document") {
      data = MOCK_DOCUMENT;
    } else if (req.schemaName === "food_lookup") {
      data = /nowhere/i.test(req.text) ? { ...MOCK_LOOKUP, found: false, nutrients: [] } : MOCK_LOOKUP;
    } else {
      data = pickMeal(req.text);
    }
    const parsed = req.schema.safeParse(data);
    if (!parsed.success) throw new Error("Mock output did not match schema: " + parsed.error.message);
    return {
      data: parsed.data,
      usage: { inputTokens: 900 + (req.images?.length ?? 0) * 1300, outputTokens: 350 },
      provider: "mock",
      model: this.model,
      latencyMs: Date.now() - start,
      sources: req.webSearches ? [MOCK_LOOKUP.source_url!] : undefined,
    };
  }

  async text(req: TextRequest): Promise<ProviderResponse<string>> {
    return {
      data: `[Mock summary] ${req.text.slice(0, 160)}`,
      usage: { inputTokens: 400, outputTokens: 60 },
      provider: "mock",
      model: this.model,
      latencyMs: 5,
    };
  }

  async healthCheck() {
    return { ok: true, message: "Mock provider: deterministic sample results, no API calls." };
  }
}

const MOCK_LOOKUP: AiLookup = {
  found: true,
  name: "Chicken burrito",
  brand: "Mock Grill",
  serving_size_text: "1 burrito (400g)",
  source_url: "https://example.com/mock-grill/nutrition",
  nutrients: [{ key: "calories", value: 760, unit: "kcal" }, { key: "protein", value: 45, unit: "g" }, { key: "total fat", value: 26, unit: "g" }, { key: "carbohydrates", value: 86, unit: "g" }, { key: "sodium", value: 1400, unit: "mg" }],
};

const MOCK_DOCUMENT: AiDocument = {
  readable: true,
  title: "Mock Cafe menu",
  more_foods: false,
  foods: [
    { name: "Turkey club sandwich", brand: "Mock Cafe", serving_size_text: "1 sandwich (250g)", nutrients: [{ key: "calories", value: 520, unit: "kcal" }, { key: "protein", value: 35, unit: "g" }, { key: "carbs", value: 50, unit: "g" }, { key: "fat", value: 20, unit: "g" }, { key: "sodium", value: 1100, unit: "mg" }] },
    { name: "Tomato soup", brand: "Mock Cafe", serving_size_text: "1 bowl (300g)", nutrients: [{ key: "calories", value: 180, unit: "kcal" }, { key: "protein", value: 4, unit: "g" }, { key: "carbs", value: 24, unit: "g" }, { key: "fat", value: 8, unit: "g" }] },
    // Numbers that do not add up, so the warning can be seen and tested.
    { name: "Blueberry muffin", brand: "Mock Cafe", serving_size_text: "1 muffin (110g)", nutrients: [{ key: "calories", value: 90, unit: "kcal" }, { key: "protein", value: 6, unit: "g" }, { key: "carbs", value: 55, unit: "g" }, { key: "fat", value: 16, unit: "g" }] },
  ],
};

/** Understands a few sample phrases, so the layout chat can be tried and tested without a key. */
function mockPlan(text: string) {
  const said = (text.match(/New message[^"]*"""([\s\S]*?)"""/)?.[1] ?? "").toLowerCase();
  const actions: { action: string; target: string | null; value: string | null }[] = [];
  const add = (action: string, target: string | null, value: string | null) => actions.push({ action, target, value });
  if (/week first/.test(said)) add("set_view", "pageOrder", "week_first");
  const colour = said.match(/pink|blue|green|yellow/);
  if (colour) add("set_view", "highlighter", colour[0]);
  if (/hide (the )?photos/.test(said)) add("set_view", "photos", "off");
  if (/compact/.test(said)) add("set_view", "spacing", "compact");
  if (/sodium/.test(said)) add("add_widget", "nutrient_trend", "sodium");
  const rename = said.match(/rename .* to (.+)/);
  if (rename) add("rename_meal", "m1", rename[1]);
  const grams = said.match(/(\d+) ?g\b/);
  if (grams) add("set_ingredient_grams", "m1.1", grams[1]);
  if (/delete/.test(said)) add("delete_meal", "m1", null);
  // A made-up instruction, to show that the app drops what is not on its list.
  if (/break the rules/.test(said)) add("set_view", "customCss", "body{display:none}");
  return { reply: actions.length ? "Here is what I would change." : "I can only change how your journal looks and edit recent meals.", actions };
}

function safeJson(s: string): Record<string, unknown> {
  try {
    return JSON.parse(s) as Record<string, unknown>;
  } catch {
    return {};
  }
}
