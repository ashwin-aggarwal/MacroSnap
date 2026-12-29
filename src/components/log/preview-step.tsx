"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { NutrientTable } from "@/components/meals/nutrient-table";
import { Annotation, Button, Caps, Heading, Input, Label, Select, Sheet, Tag } from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api-client";
import { MEAL_TYPE_LABEL } from "@/lib/format";
import type { LogPreview } from "@/lib/meals/log";
import type { Meal } from "@/lib/meals/types";
import { MACRO_KEYS, type NutrientKey } from "@/lib/nutrients/registry";
import { aggregateIngredients } from "@/lib/nutrition/math";
import { parseAmount, provenance, toIngredient, toRow, withQuantity, type Row } from "./preview-rows";
import { MAX_CONTEXT, MEAL_TYPES, type Mode } from "./types";

interface Props {
  preview: LogPreview;
  source: Mode;
  showCalories: boolean;
  enabledNutrients: NutrientKey[];
  contextLength: number;
  onRerun: (answer: string) => void;
  onSaved: () => void;
  onBack: () => void;
  onDiscard: () => void;
}

export function PreviewStep({ preview, source, showCalories, enabledNutrients, contextLength, onRerun, onSaved, onBack, onDiscard }: Props) {
  const router = useRouter();
  const { estimate, estimation } = preview;
  const [title, setTitle] = useState(estimate.title);
  const [mealType, setMealType] = useState<string>(preview.mealType ?? "");
  const [rows, setRows] = useState<Row[]>(() => estimate.ingredients.map(toRow));
  const [answer, setAnswer] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ingredients = rows.map(toIngredient);
  const keys = (enabledNutrients.length ? enabledNutrients : MACRO_KEYS).filter((k) => showCalories || k !== "calories");
  const room = Math.max(0, MAX_CONTEXT - contextLength - 2);

  const update = (i: number, next: Row) => setRows((all) => all.map((r, j) => (j === i ? next : r)));

  async function save() {
    if (!title.trim()) return setError("Give the meal a title.");
    if (ingredients.some((i) => !i.name)) return setError("Every ingredient needs a name.");
    if (rows.some((r) => [r.quantity, r.grams].some((v) => v.trim() && parseAmount(v) === null))) return setError("Amounts must be zero or more.");
    setSaving(true);
    setError(null);
    try {
      const { meal } = await api<{ meal: Meal }>("/api/meals/confirm", {
        method: "POST",
        json: {
          photoIds: preview.photoIds,
          title: title.trim(),
          mealType: mealType || null,
          eatenAt: preview.eatenAt,
          context: preview.context,
          ingredients,
          estimation,
          source,
        },
      });
      onSaved();
      router.push(`/meals/${meal.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save. Please try again.");
      setSaving(false);
    }
  }

  return (
    <Sheet className="space-y-5">
      <div className="space-y-1">
        <Heading>Check the estimate</Heading>
        <Annotation>Nothing is in your journal yet.</Annotation>
        {estimation.isMock && <Annotation>(mock estimate: AI_PROVIDER=mock)</Annotation>}
      </div>

      <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
        <div className="space-y-1">
          <Label htmlFor="preview-title">Title</Label>
          <Input id="preview-title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="preview-meal-type">Meal type</Label>
          <Select id="preview-meal-type" value={mealType} onChange={(e) => setMealType(e.target.value)}>
            <option value="">Auto</option>
            {MEAL_TYPES.map((t) => (
              <option key={t} value={t}>
                {MEAL_TYPE_LABEL[t]}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div>
        <Caps>Ingredients</Caps>
        {rows.length === 0 && <Annotation>No ingredients were recognised. Add a note below and re-run.</Annotation>}
        <ul>
          {rows.map((row, i) => {
            const origin = provenance(row.original);
            const id = `ing-${i}`;
            const renamed = row.name.trim() !== row.original.name;
            const unitChanged = row.unit !== (row.original.unit ?? "") && row.grams === (row.original.grams === null ? "" : String(row.original.grams));
            return (
              <li key={id} className={`space-y-2 border-t border-line-soft py-3 ${row.included ? "" : "opacity-60"}`}>
                <label className="flex min-h-10 items-center gap-3 font-sans text-sm text-ink-2">
                  <input type="checkbox" className="h-5 w-5 accent-forest" checked={row.included} onChange={(e) => update(i, { ...row, included: e.target.checked })} />
                  Include {row.name || "this ingredient"}
                </label>
                <div className="space-y-1">
                  <Label htmlFor={`${id}-name`}>Name</Label>
                  <Input id={`${id}-name`} value={row.name} maxLength={200} onChange={(e) => update(i, { ...row, name: e.target.value })} />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor={`${id}-qty`}>Quantity</Label>
                    <Input id={`${id}-qty`} type="number" min={0} step="any" inputMode="decimal" value={row.quantity} onChange={(e) => update(i, withQuantity(row, e.target.value))} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`${id}-unit`}>Unit</Label>
                    <Input id={`${id}-unit`} value={row.unit} maxLength={32} onChange={(e) => update(i, { ...row, unit: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`${id}-grams`}>Grams</Label>
                    <Input id={`${id}-grams`} type="number" min={0} step="any" inputMode="decimal" placeholder="unknown" value={row.grams} onChange={(e) => update(i, { ...row, grams: e.target.value })} />
                  </div>
                </div>
                <Tag tone={origin.tone}>{origin.text}</Tag>
                {renamed && <Annotation>Renaming does not change the numbers. To change the food, re-run with a note below.</Annotation>}
                {unitChanged && <Annotation>Units are not converted here. Edit the grams to change the amount.</Annotation>}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="space-y-1">
        {estimate.assumptions.map((a, i) => (
          <Annotation key={i}>~ {a.text}</Annotation>
        ))}
        <p className="font-sans text-sm text-ink-3">Model confidence: {Math.round(estimate.confidence * 100)}% (an estimate, not a measurement)</p>
      </div>

      <form
        className="sheet-2 space-y-2 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (answer.trim()) onRerun(answer.trim());
        }}
      >
        <Label htmlFor="preview-answer">{estimate.clarifyingQuestion ?? "Something missing? Add a note and re-run."}</Label>
        <Input id="preview-answer" value={answer} maxLength={room} disabled={room === 0} onChange={(e) => setAnswer(e.target.value)} />
        <Button type="submit" className="min-h-10" disabled={!answer.trim() || saving}>
          Re-run estimate
        </Button>
        <Annotation>{room === 0 ? "The note is full. Go back to shorten it." : "Re-running replaces your edits above."}</Annotation>
      </form>

      <div>
        <Caps>Totals (estimate)</Caps>
        <NutrientTable totals={aggregateIngredients(ingredients)} keys={keys} compact />
      </div>

      <p role="alert" className="font-sans text-sm text-danger">
        {error}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" className="min-h-10" data-testid="log-preview-save" disabled={saving} onClick={() => void save()}>
          {saving ? "Saving…" : "Save to journal"}
        </Button>
        <Button className="min-h-10" disabled={saving} onClick={onBack}>
          Back to entry
        </Button>
        <Button variant="danger" className="min-h-10" disabled={saving} onClick={onDiscard}>
          Discard
        </Button>
      </div>
    </Sheet>
  );
}
