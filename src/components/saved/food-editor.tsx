"use client";
import { useState, type FormEvent } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Annotation, Button, Input, Label, Select, Textarea } from "@/components/ui/primitives";
import { api } from "@/lib/api-client";
import { SOURCE_SHORT } from "@/lib/format";
import { NUTRIENTS, type NutrientKey } from "@/lib/nutrients/registry";
import type { SavedFood } from "@/lib/saved-foods/service";
import { EDIT_MACROS, EDIT_OTHERS, emptyIngredient, hasAiValues, toBody, withValue, type FoodDraft } from "./draft";
import { SourceLink } from "./source-link";
import { IngredientRow } from "./ingredient-row";

const KINDS: SavedFood["kind"][] = ["food", "recipe", "meal", "restaurant", "supplement"];

export interface EditorStart {
  /** Set when an existing food is being changed. */
  id: string | null;
  draft: FoodDraft;
  title: string;
  /** Things to look at twice, from the label or product reader. */
  warnings?: string[];
  photoUrl?: string | null;
  isMock?: boolean;
}

/** Check, correct and save a food. Mount it only while open so the draft starts fresh. */
export function FoodEditor({ start, onClose, onSaved }: { start: EditorStart; onClose: () => void; onSaved: (food: SavedFood) => void }) {
  const [draft, setDraft] = useState<FoodDraft>(start.draft);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof FoodDraft>(key: K, value: FoodDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const scanned = start.warnings !== undefined;
  const othersKnown = EDIT_OTHERS.filter((k) => typeof draft.nutrients[k]?.value === "number").length;
  const ai = hasAiValues(draft);

  async function save(e: FormEvent) {
    e.preventDefault();
    const body = toBody(draft);
    if (!body.name || body.ingredients.some((i) => !i.name)) return setError("Give the food and every ingredient a name.");
    setSaving(true);
    setError(null);
    try {
      const { food } = await api<{ food: SavedFood }>(start.id ? `/api/saved-foods/${start.id}` : "/api/saved-foods", { method: start.id ? "PATCH" : "POST", json: body });
      onSaved(food);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
      setSaving(false);
    }
  }

  const field = (k: NutrientKey) => {
    const v = draft.nutrients[k];
    return (
      <Label key={k}>
        {NUTRIENTS[k].name} <span className="text-xs text-ink-3">{NUTRIENTS[k].unit}{typeof v?.value === "number" ? `, ${SOURCE_SHORT[v.source]}` : ""}</span>
        <Input type="number" inputMode="decimal" min="0" step="any" placeholder="unknown" value={v?.value ?? ""} onChange={(e) => set("nutrients", withValue(draft.nutrients, k, e.target.value))} />
      </Label>
    );
  };

  return (
    <Dialog open onClose={onClose} title={start.title} wide holdsWork>
      <form onSubmit={save} className="space-y-3">
        {scanned && (
          <div className="flex gap-3">
            {start.photoUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- local object URL
              <a href={start.photoUrl} target="_blank" rel="noreferrer" className="photo-print w-24 shrink-0 self-start"><img src={start.photoUrl} alt="The label you photographed (opens larger)" className="h-28 w-full object-cover" /></a>
            )}
            <div className="space-y-1">
              <p className="font-serif">Compare these with {draft.dataSource === "web" ? "the page they came from" : draft.dataSource === "document" ? "the document" : "the package"} and fix anything wrong. Blank means unknown.</p>
              {draft.dataSource === "web" && <p className="font-sans text-sm"><SourceLink detail={draft.sourceDetail} /> Many nutrition sites aren’t run by the restaurant or brand itself.</p>}
              {start.isMock && <Annotation>(mock label: AI_PROVIDER=mock)</Annotation>}
              {start.warnings!.map((w) => (
                <p key={w} className="font-sans text-sm text-rust-ink">{w}</p>
              ))}
            </div>
          </div>
        )}
        <div className="grid gap-2 sm:grid-cols-[2fr_1fr]">
          <Label>
            Name
            <Input required maxLength={120} value={draft.name} onChange={(e) => set("name", e.target.value)} />
          </Label>
          <Label>
            Brand (optional)
            <Input maxLength={80} value={draft.brand} onChange={(e) => set("brand", e.target.value)} />
          </Label>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Label className="col-span-2 sm:col-span-1">
            Serving size
            <Input maxLength={80} placeholder="e.g. 1 cup (240 ml)" value={draft.servingLabel} onChange={(e) => set("servingLabel", e.target.value)} />
          </Label>
          <Label>
            Serving grams
            <Input type="number" inputMode="decimal" min="0" step="any" placeholder="unknown" value={draft.servingGrams} onChange={(e) => set("servingGrams", e.target.value)} />
          </Label>
          <Label>
            Serving ml (liquids)
            <Input type="number" inputMode="decimal" min="0" step="any" placeholder="unknown" value={draft.servingMl} onChange={(e) => set("servingMl", e.target.value)} />
          </Label>
        </div>

        {draft.ingredients.length === 0 ? (
          <fieldset className="space-y-2">
            <legend className="caps">Per serving (leave blank if unknown)</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{EDIT_MACROS.map(field)}</div>
            <details>
              <summary className="min-h-11 cursor-pointer py-3 font-sans text-sm text-ink-2">Vitamins, minerals and more ({othersKnown} known)</summary>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{EDIT_OTHERS.map(field)}</div>
            </details>
          </fieldset>
        ) : (
          <>
            <p className="annotation">Ingredient values are for the whole recipe; each serving is the total divided by the number of servings.</p>
            <Label className="block max-w-48">
              Servings in the recipe
              <Input type="number" inputMode="decimal" min="1" max="100" step="any" value={draft.servingsPerRecipe} onChange={(e) => set("servingsPerRecipe", e.target.value)} />
            </Label>
          </>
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
        {!scanned && (
          <Button onClick={() => set("ingredients", [...draft.ingredients, emptyIngredient()])} disabled={draft.ingredients.length >= 40}>
            Add ingredient
          </Button>
        )}

        <label className="flex min-h-11 items-center gap-3 font-sans text-sm">
          <input type="checkbox" className="h-5 w-5 shrink-0 accent-forest" checked={draft.isStaple} onChange={(e) => set("isStaple", e.target.checked)} />
          <span>This is a staple: use it whenever this kind of food shows up in a meal</span>
        </label>

        <details>
          <summary className="min-h-11 cursor-pointer py-3 font-sans text-sm text-ink-2">More details</summary>
          <div className="grid gap-2 sm:grid-cols-2">
            <Label>
              Also called (comma separated)
              <Input maxLength={300} placeholder="e.g. my oats, porridge" value={draft.aliases} onChange={(e) => set("aliases", e.target.value)} />
            </Label>
            <Label>
              Barcode number
              <Input inputMode="numeric" maxLength={14} value={draft.barcode} onChange={(e) => set("barcode", e.target.value.replace(/\D/g, ""))} />
            </Label>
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
              Notes
              <Textarea rows={2} maxLength={1000} value={draft.notes} onChange={(e) => set("notes", e.target.value)} />
            </Label>
          </div>
        </details>

        {ai && <p className="font-sans text-sm text-rust-ink">Some of these numbers are AI estimates, so this will be saved as unchecked. Type over them to replace them.</p>}
        {start.id && <Annotation>Meals you already logged keep the numbers they were saved with.</Annotation>}
        {error && (
          <p role="alert" className="font-sans text-sm text-danger">
            {error}
          </p>
        )}
        {/* Stays in view, so saving never means scrolling past every field. */}
        <div className="sticky bottom-0 -mx-4 flex justify-end gap-2 border-t border-line-soft bg-paper px-4 py-3 sm:-mx-5 sm:px-5">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" data-testid="saved-editor-save" disabled={saving}>
            {saving ? "Saving…" : scanned ? "Looks right, save" : "Save"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
