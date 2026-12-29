import type { AiIngredient, AiMealEstimate } from "@/lib/ai/schema";
import { bestBundledMatch, missingWords, searchBundledFoods, type FoodMatch } from "@/lib/food-db/search";
import { scaleServing, servingsFor, servingsForIngredient } from "@/lib/library/amount";
import { coversPick, matchLibrary } from "@/lib/library/match";
import { labelRows } from "@/lib/library/product";
import { displayName, type LibraryCandidate, type LibraryFood, type LookupOutcome, type StaplePick } from "@/lib/library/types";
import { massToGrams, roundNutrient, volumeToMl } from "@/lib/nutrients/units";
import { aggregateIngredients, scaleNutrients, scalePer100g } from "./math";
import type { AggregatedTotals, EstimationAssumption, IngredientInput, NutrientMap } from "./types";

export interface ResolvedIngredient extends IngredientInput {
  aiConfidence: number;
  preparation: string | null;
  matchCandidates: { id: string; description: string; score: number }[];
  libraryCandidates: LibraryCandidate[];
  /** Which source answered for this ingredient. */
  lookup: LookupOutcome;
}

/** The person's own foods, consulted before any database or AI number. */
export interface LibraryContext {
  foods: LibraryFood[];
  picks: StaplePick[];
  note: string | null;
}

const asCandidates = (foods: LibraryFood[]): LibraryCandidate[] => foods.slice(0, 5).map((f) => ({ id: f.id, name: displayName(f) }));

/** An ingredient whose numbers are copied from a saved food and scaled. */
export function libraryIngredient(food: LibraryFood, servings: number, shown: { quantity: number; unit: string | null; grams?: number | null; confidence?: number; note?: string | null; userAmount?: boolean }, others: LibraryFood[] = []): ResolvedIngredient {
  const scaled = scaleServing(food, servings);
  return {
    name: displayName(food),
    quantity: Math.round(shown.quantity * 100) / 100,
    unit: shown.unit ?? "serving",
    grams: scaled.grams ?? shown.grams ?? null,
    gramsSource: shown.userAmount ? "user" : "ai",
    foodReferenceId: null,
    matchConfidence: null,
    portionNote: shown.note ?? null,
    included: true,
    nutrients: scaled.nutrients,
    savedFoodId: food.id,
    savedFoodVersion: food.version,
    libraryCandidates: asCandidates(others),
    aiConfidence: shown.confidence ?? 1,
    preparation: null,
    matchCandidates: [],
    lookup: "library",
  };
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

/** Food cannot weigh less than its own macros, and pure fat, the densest, is 9 kcal a gram (small margin for rounding). */
export function macrosPossible(m: { calories: number; protein: number; carbs: number; fat: number }, grams: number | null): boolean {
  if (!grams) return true;
  return m.calories <= grams * 9.3 && m.protein + m.carbs + m.fat <= grams * 1.1 + 1;
}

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
  const perServing = labelRows(label.nutrients);
  return Object.keys(perServing).length ? scaleNutrients(perServing, servings) : null;
}

/**
 * Hybrid estimation: the AI recognises foods and portions; nutrition values
 * come from the reference database scaled deterministically. AI macros are a
 * last resort for unmatched ingredients and are labelled as such.
 */
export async function resolveEstimate(estimate: AiMealEstimate, matcher: MatchFn = defaultMatcher, library: LibraryContext = { foods: [], picks: [], note: null }): Promise<ResolvedEstimate> {
  const assumptions: EstimationAssumption[] = estimate.assumptions.map((text) => ({ text, kind: "other" as const }));
  const ingredients: ResolvedIngredient[] = [];
  const byId = new Map(library.foods.map((f) => [f.id, f]));
  const waiting = library.picks.flatMap((pick) => {
    const food = byId.get(pick.id);
    return food ? [{ pick, food }] : [];
  });

  /** The person's own amount wins; otherwise use the estimated portion of the ingredient it stands for. */
  const addPick = ({ pick, food }: { pick: StaplePick; food: LibraryFood }, seen: AiIngredient | null) => {
    const stated = pick.quantity ? servingsFor(food, pick.quantity, pick.unit ?? "serving") : null;
    if (pick.quantity && stated) {
      ingredients.push(libraryIngredient(food, stated, { quantity: pick.quantity, unit: pick.unit, userAmount: true }));
      return;
    }
    const portion = seen ? servingsForIngredient(food, seen) : null;
    if (seen && portion) {
      ingredients.push(libraryIngredient(food, portion.servings, { quantity: seen.quantity ?? portion.servings, unit: seen.quantity === null ? "serving" : seen.unit, grams: seen.grams, confidence: seen.confidence, note: portion.note }));
    } else {
      ingredients.push(libraryIngredient(food, 1, { quantity: 1, unit: "serving", note: "Amount not known: counted as one serving." }));
      assumptions.push({ text: `${displayName(food)}: no amount was given, so one serving (${food.servingLabel}) was used.`, kind: "portion" });
    }
  };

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
      libraryCandidates: [],
      lookup: "label",
    });
    assumptions.push({ text: `Values read from the nutrition label for ${servings} serving(s).`, kind: "label" });
  } else {
    for (const ing of estimate.ingredients) {
      const at = waiting.findIndex((w) => coversPick(ing.name, w.food));
      if (at >= 0) {
        addPick(waiting.splice(at, 1)[0], ing);
        continue;
      }
      const own = matchLibrary(ing.name, library.foods, library.note);
      if (own.food) {
        const portion = servingsForIngredient(own.food, ing);
        if (portion) {
          ingredients.push(libraryIngredient(own.food, portion.servings, { quantity: ing.quantity ?? portion.servings, unit: ing.quantity === null ? "serving" : ing.unit, grams: ing.grams, confidence: ing.confidence, note: portion.note }, own.candidates));
          assumptions.push({ text: `Used your saved ${displayName(own.food)} for "${ing.name}".`, kind: "ingredient" });
          continue;
        }
        own.candidates.unshift(own.food);
      }
      const candidates = await matcher(ing.name);
      const best = candidates[0] && candidates[0].score >= 0.35 ? candidates[0] : bestBundledMatch(ing.name);
      const { grams, note } = resolveGrams(ing, best);
      let nutrients: NutrientMap = {};
      let gramsSource: IngredientInput["gramsSource"] = "ai";
      if (best && grams !== null) {
        nutrients = scalePer100g(best.per100g, grams, "database");
        if (best.score < 0.9 && missingWords(ing.name, best.description).length > 0) {
          assumptions.push({ text: `No exact match for "${ing.name}". Used the closest food, "${best.description}"; check it fits.`, kind: "ingredient" });
        }
      }
      const guess = Object.keys(nutrients).length === 0 ? ing.estimated_macros : null;
      if (guess && !macrosPossible(guess, grams)) {
        assumptions.push({ text: `No database match for "${ing.name}", and the AI's guess did not fit its weight, so its nutrients are unknown. Add its label to Saved foods for real numbers.`, kind: "ingredient" });
      } else if (guess) {
        nutrients = {
          calories: { value: roundNutrient(guess.calories), source: "ai" },
          protein: { value: roundNutrient(guess.protein), source: "ai" },
          carbs: { value: roundNutrient(guess.carbs), source: "ai" },
          fat: { value: roundNutrient(guess.fat), source: "ai" },
        };
        assumptions.push({ text: `No database match for "${ing.name}"; macros are an AI estimate.`, kind: "ingredient" });
      } else if (!best) {
        assumptions.push({ text: `No database match for "${ing.name}"; its nutrients are unknown.`, kind: "ingredient" });
      }
      if (note) assumptions.push({ text: `${ing.name}: ${note}`, kind: "portion" });
      if (grams === null) gramsSource = "unknown";
      const sources = Object.values(nutrients).map((n) => n?.source);
      const lookup: LookupOutcome = sources.includes("database") ? (best?.via === "cache" ? "usda_cache" : best?.via === "online" ? "usda_online" : "usda_list") : sources.includes("ai") ? "ai" : "unknown";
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
        libraryCandidates: asCandidates(own.candidates),
        lookup,
      });
    }
  }
  // Staples the person ticked are in the meal even when the estimate missed them.
  for (const w of waiting) addPick(w, null);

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

/** A meal made only of saved foods with known amounts. No AI is involved. */
export function estimateFromLibrary(items: { food: LibraryFood; servings: number; quantity: number; unit: string | null }[]): ResolvedEstimate {
  const ingredients = items.map((i) => libraryIngredient(i.food, i.servings, { quantity: i.quantity, unit: i.unit, userAmount: true }));
  const names = ingredients.map((i) => i.name);
  return {
    title: (names.length > 2 ? `${names.slice(0, 2).join(", ")} and more` : names.join(" and ")).slice(0, 80),
    mealType: null,
    ingredients,
    totals: aggregateIngredients(ingredients),
    assumptions: [{ text: "Worked out from your saved foods. No AI was used.", kind: "other" }],
    confidence: 1,
    clarifyingQuestion: null,
    isFood: true,
    usedLabel: false,
  };
}

/** Re-derive an ingredient's nutrients after the user changes grams or the matched food. */
export function nutrientsForIngredient(match: FoodMatch | null, grams: number | null, fallback: NutrientMap): NutrientMap {
  if (match && grams !== null && grams >= 0) return scalePer100g(match.per100g, grams, "database");
  return fallback;
}
