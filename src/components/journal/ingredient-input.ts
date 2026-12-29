import type { MealIngredient } from "@/lib/meals/types";

/** Body shape for PUT /api/meals/[id]/ingredients (IngredientInputSchema). */
export function toIngredientBody(i: MealIngredient) {
  return {
    name: i.name,
    quantity: i.quantity,
    unit: i.unit,
    grams: i.grams,
    gramsSource: i.gramsSource,
    foodReferenceId: i.foodReferenceId,
    matchConfidence: i.matchConfidence,
    portionNote: i.portionNote,
    included: i.included,
    savedFoodId: i.savedFoodId,
    savedFoodVersion: i.savedFoodVersion,
    libraryCandidates: i.libraryCandidates,
    nutrients: i.nutrients,
    matchCandidates: i.matchCandidates.slice(0, 10),
  };
}
