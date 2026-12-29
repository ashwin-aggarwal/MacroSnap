import type { AiIngredient, AiMealEstimate } from "@/lib/ai/schema";
import { bestBundledMatch, searchBundledFoods, type FoodMatch } from "@/lib/food-db/search";
import { isNutrientKey, type NutrientKey } from "@/lib/nutrients/registry";
import { massToGrams, roundNutrient, toCanonicalUnit, volumeToMl } from "@/lib/nutrients/units";
import { aggregateIngredients, scalePer100g } from "./math";
import type { AggregatedTotals, EstimationAssumption, IngredientInput, NutrientMap } from "./types";

export interface ResolvedIngredient extends IngredientInput {
  aiConfidence: number;
  preparation: string | null;
  matchCandidates: { id: string; description: string; score: number }[];
}

export interface ResolvedEstimate {
  title: string;
  mealType: AiMealEstimate["meal_type"];
  ingredients: ResolvedIngredient[];
  totals: AggregatedTotals;
  assumptions: EstimationAssumption[];
  confidence: number;
  clarifyingQuestion: string | null;
  isFood: boolean;
  usedLabel: boolean;
}

export type MatchFn = (name: string) => Promise<FoodMatch[]>;

const defaultMatcher: MatchFn = async (name) => searchBundledFoods(name, 5);

/** Resolve grams from the AI's quantity/unit when it did not give grams. */
export function resolveGrams(ing: AiIngredient, match: FoodMatch | null): { grams: number | null; note: string | null } {
  if (typeof ing.grams === "number" && ing.grams > 0) return { grams: roundNutrient(ing.grams), note: null };
  if (ing.quantity === null || ing.quantity <= 0 || !ing.unit) return { grams: null, note: "No weight could be determined." };
  const mass = massToGrams(ing.quantity, ing.unit);
  if (mass !== null) return { grams: roundNutrient(mass), note: null };
  if (match) {
    const unit = ing.unit.toLowerCase();
    const portion = match.portions.find((p) => p.label.toLowerCase().includes(unit));
    if (portion) return { grams: roundNutrient(portion.grams * ing.quantity), note: `Used database portion "${portion.label}" = ${portion.grams} g.` };
  }
  const ml = volumeToMl(ing.quantity, ing.unit);
  if (ml !== null) return { grams: roundNutrient(ml), note: `Assumed a density of 1 g/ml for ${ing.unit}.` };
  return { grams: null, note: `Could not convert "${ing.quantity} ${ing.unit}" to grams.` };
}

function labelNutrients(estimate: AiMealEstimate): NutrientMap | null {
  const label = estimate.nutrition_label;
  if (!label || label.nutrients.length === 0) return null;
  const servings = label.servings_consumed && label.servings_consumed > 0 ? label.servings_consumed : 1;
  const out: NutrientMap = {};
  for (const n of label.nutrients) {
    const key = n.key.toLowerCase().replace(/\s+/g, "_");
    if (!isNutrientKey(key)) continue;
    const canonical = toCanonicalUnit(key, n.value, n.unit);
    if (canonical === null) continue;
    out[key as NutrientKey] = { value: roundNutrient(canonical * servings), source: "label" };
  }
  return Object.keys(out).length ? out : null;
}

/**
 * Hybrid estimation: the AI recognises foods and portions; nutrition values
 * come from the reference database scaled deterministically. AI macros are a
 * last resort for unmatched ingredients and are labelled as such.
 */
export async function resolveEstimate(estimate: AiMealEstimate, matcher: MatchFn = defaultMatcher): Promise<ResolvedEstimate> {
  const assumptions: EstimationAssumption[] = estimate.assumptions.map((text) => ({ text, kind: "other" as const }));
  const ingredients: ResolvedIngredient[] = [];

  const label = labelNutrients(estimate);
  if (label) {
    const name = estimate.ingredients[0]?.name ?? estimate.title;
    const servings = estimate.nutrition_label?.servings_consumed ?? 1;
    const grams = estimate.nutrition_label?.serving_grams ? roundNutrient(estimate.nutrition_label.serving_grams * servings) : null;
    ingredients.push({
      name,
      quantity: servings,
      unit: "serving",
      grams,
      gramsSource: "label",
      foodReferenceId: null,
      matchConfidence: null,
      portionNote: estimate.nutrition_label?.serving_size_text ? `Label serving: ${estimate.nutrition_label.serving_size_text}` : null,
      included: true,
      nutrients: label,
      aiConfidence: estimate.confidence,
      preparation: null,
      matchCandidates: [],
    });
    assumptions.push({ text: `Values read from the nutrition label for ${servings} serving(s).`, kind: "label" });
  } else {
    for (const ing of estimate.ingredients) {
      const candidates = await matcher(ing.name);
      const best = candidates[0] && candidates[0].score >= 0.35 ? candidates[0] : bestBundledMatch(ing.name);
      const { grams, note } = resolveGrams(ing, best);
      let nutrients: NutrientMap = {};
      let gramsSource: IngredientInput["gramsSource"] = "ai";
      if (best && grams !== null) {
        nutrients = scalePer100g(best.per100g, grams, "database");
      }
      if (Object.keys(nutrients).length === 0 && ing.estimated_macros) {
        nutrients = {
          calories: { value: roundNutrient(ing.estimated_macros.calories), source: "ai" },
          protein: { value: roundNutrient(ing.estimated_macros.protein), source: "ai" },
          carbs: { value: roundNutrient(ing.estimated_macros.carbs), source: "ai" },
          fat: { value: roundNutrient(ing.estimated_macros.fat), source: "ai" },
        };
        assumptions.push({ text: `No database match for "${ing.name}"; macros are an AI estimate.`, kind: "ingredient" });
      } else if (!best) {
        assumptions.push({ text: `No database match for "${ing.name}"; its nutrients are unknown.`, kind: "ingredient" });
      }
      if (note) assumptions.push({ text: `${ing.name}: ${note}`, kind: "portion" });
      if (grams === null) gramsSource = "unknown";
      ingredients.push({
        name: ing.name,
        quantity: ing.quantity,
        unit: ing.unit,
        grams,
        gramsSource,
        foodReferenceId: best?.id ?? null,
        matchConfidence: best?.score ?? null,
        portionNote: ing.preparation,
        included: true,
        nutrients,
        aiConfidence: ing.confidence,
        preparation: ing.preparation,
        matchCandidates: candidates.slice(0, 5).map((c) => ({ id: c.id, description: c.description, score: c.score })),
      });
    }
  }

  return {
    title: estimate.title,
    mealType: estimate.meal_type,
    ingredients,
    totals: aggregateIngredients(ingredients),
    assumptions,
    confidence: estimate.confidence,
    clarifyingQuestion: estimate.clarifying_question,
    isFood: estimate.is_food,
    usedLabel: !!label,
  };
}

/** Re-derive an ingredient's nutrients after the user changes grams or the matched food. */
export function nutrientsForIngredient(match: FoodMatch | null, grams: number | null, fallback: NutrientMap): NutrientMap {
  if (match && grams !== null && grams >= 0) return scalePer100g(match.per100g, grams, "database");
  return fallback;
}
