"use client";
import { useState, type FormEvent } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Button, Input, Label, Select, Textarea } from "@/components/ui/primitives";
import { api } from "@/lib/api-client";
import { NUTRIENTS } from "@/lib/nutrients/registry";
import type { SavedFood } from "@/lib/saved-foods/service";
import { EDIT_MACROS, draftOf, emptyIngredient, toBody, withValue, type FoodDraft } from "./draft";
import { IngredientRow } from "./ingredient-row";

const KINDS: SavedFood["kind"][] = ["food", "recipe", "meal", "restaurant", "supplement"];

/** Create (food = null) or edit a saved food. Mount it only while open so the draft starts fresh. */
export function FoodEditor({ food, onClose, onSaved }: { food: SavedFood | null; onClose: () => void; onSaved: (name: string) => void }) {
  const [draft, setDraft] = useState<FoodDraft>(() => draftOf(food));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof FoodDraft>(key: K, value: FoodDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  async function save(e: FormEvent) {
    e.preventDefault();
    const body = toBody(draft);
    if (!body.name || body.ingredients.some((i) => !i.name)) {
      setError("Give the food and every ingredient a name.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api(food ? `/api/saved-foods/${food.id}` : "/api/saved-foods", { method: food ? "PATCH" : "POST", json: body });
      onSaved(body.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
      setSaving(false);
    }
  }

  return (
    <Dialog open onClose={onClose} title={food ? "Edit saved food" : "New saved food"} wide>
      <form onSubmit={save} className="space-y-3">
        <Label>
          Name
          <Input required maxLength={120} value={draft.name} onChange={(e) => set("name", e.target.value)} />
        </Label>
        <div className="grid grid-cols-2 gap-2">
          <Label>
            Kind
            <Select value={draft.kind} onChange={(e) => set("kind", e.target.value as SavedFood["kind"])}>
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </Select>
          </Label>
          <Label>
            Serving label
            <Input maxLength={80} value={draft.servingLabel} onChange={(e) => set("servingLabel", e.target.value)} />
          </Label>
          <Label>
            Serving grams
            <Input type="number" inputMode="decimal" min="0" step="any" value={draft.servingGrams} onChange={(e) => set("servingGrams", e.target.value)} />
          </Label>
          <Label>
            Servings per recipe
            <Input type="number" inputMode="decimal" min="1" max="100" step="any" value={draft.servingsPerRecipe} onChange={(e) => set("servingsPerRecipe", e.target.value)} />
          </Label>
        </div>
        <Label>
          Notes
          <Textarea rows={2} maxLength={1000} value={draft.notes} onChange={(e) => set("notes", e.target.value)} />
        </Label>

        {draft.ingredients.length === 0 ? (
          <fieldset>
            <legend className="caps">Per serving (leave blank if unknown)</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {EDIT_MACROS.map((k) => (
                <Label key={k}>
                  {NUTRIENTS[k].shortName}
                  <Input type="number" inputMode="decimal" min="0" step="any" placeholder="unknown" value={draft.nutrients[k]?.value ?? ""} onChange={(e) => set("nutrients", withValue(draft.nutrients, k, e.target.value))} />
                </Label>
              ))}
            </div>
          </fieldset>
        ) : (
          <p className="annotation">Ingredient values are for the whole recipe; each serving is the total divided by servings per recipe.</p>
        )}

        {draft.ingredients.map((row, i) => (
          <IngredientRow
            key={row.key}
            row={row}
            index={i}
            onChange={(next) => setDraft((d) => ({ ...d, ingredients: d.ingredients.map((r) => (r.key === row.key ? next : r)) }))}
            onRemove={() => setDraft((d) => ({ ...d, ingredients: d.ingredients.filter((r) => r.key !== row.key) }))}
          />
        ))}
        <Button onClick={() => set("ingredients", [...draft.ingredients, emptyIngredient()])} disabled={draft.ingredients.length >= 40}>
          Add ingredient
        </Button>

        {error && (
          <p role="alert" className="font-sans text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" data-testid="saved-editor-save" disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
