"use client";
import { useState } from "react";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import type { Meal, MealIngredient } from "@/lib/meals/types";

/** Ingredients that might be one of the person's saved foods but were not clear enough to use. */
export const undecided = (m: Meal) => m.ingredients.filter((i) => i.included && !i.savedFoodId && i.libraryCandidates.length > 0);

/** "Which milk was this?" One tap copies the saved numbers in; no AI is involved. */
export function WhichFood({ mealId, ingredient, onChanged }: { mealId: string; ingredient: MealIngredient; onChanged: (m: Meal) => void }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const choose = async (savedFoodId: string | null) => {
    setBusy(true);
    try {
      const { meal } = await api<{ meal: Meal }>(`/api/meals/${mealId}/ingredients/${ingredient.id}`, { method: "PATCH", json: { savedFoodId } });
      onChanged(meal);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not change that.", { tone: "error" });
    } finally {
      setBusy(false);
    }
  };
  // "white rice, cooked" reads better as "white rice" in a question.
  const plain = ingredient.name.split(",")[0];
  const several = ingredient.libraryCandidates.length > 1;
  return (
    <div role="group" aria-label={`Which ${plain}?`} className="sheet-2 space-y-2 p-3" data-testid="which-food">
      <p className="font-serif">{several ? `Which ${plain} was this?` : `Was the ${plain} your ${ingredient.libraryCandidates[0].name}?`}</p>
      <div className="flex flex-wrap gap-2">
        {ingredient.libraryCandidates.map((c) => (
          <button key={c.id} type="button" className="chip min-h-11 !px-3" disabled={busy} onClick={() => choose(c.id)}>
            {several ? c.name : "Yes"}
          </button>
        ))}
        <button type="button" className="chip min-h-11 !px-3" disabled={busy} onClick={() => choose(null)}>
          {several ? "None of these" : "No"}
        </button>
      </div>
    </div>
  );
}
