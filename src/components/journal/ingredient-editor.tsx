"use client";
import { useState } from "react";
import { Button, Input, Spinner } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import type { OwnResult } from "@/components/saved/ingredient-row";
import { api } from "@/lib/api-client";
import { fmtKcal } from "@/lib/format";
import type { MealIngredient } from "@/lib/meals/types";
import { scaleNutrients, scalePer100g } from "@/lib/nutrition/math";
import type { NutrientMap, NutrientNumbers } from "@/lib/nutrition/types";
import { toIngredientBody } from "./ingredient-input";
import { useMutation } from "./use-mutation";

interface FoodResult {
  id: string;
  description: string;
  category: string | null;
  per100g: NutrientNumbers;
  portions: { label: string; grams: number }[];
}

/** An editable row. Nutrients are always derived from the base amount, so repeated edits do not drift. */
interface Draft {
  key: string;
  row: MealIngredient;
  quantity: string;
  grams: string;
  baseQuantity: number | null;
  baseGrams: number | null;
  baseNutrients: NutrientMap;
}

const num = (s: string): number | null => {
  const n = Number(s);
  return s.trim() !== "" && Number.isFinite(n) && n >= 0 ? n : null;
};

const round1 = (n: number) => Math.round(n * 10) / 10;

function toDraft(row: MealIngredient, key: string): Draft {
  return { key, row, quantity: row.quantity?.toString() ?? "", grams: row.grams?.toString() ?? "", baseQuantity: row.quantity, baseGrams: row.grams, baseNutrients: row.nutrients };
}

function nutrientsOf(d: Draft): NutrientMap {
  const grams = num(d.grams);
  const quantity = num(d.quantity);
  // No weight on record (a saved food measured in servings): scale by the count instead.
  if (!d.baseGrams) return d.row.savedFoodId && d.baseQuantity && quantity !== null ? scaleNutrients(d.baseNutrients, quantity / d.baseQuantity) : d.baseNutrients;
  // Had a weight and it was cleared: the amount is now unknown, so are the nutrients.
  if (grams === null) return {};
  if (grams === d.baseGrams) return d.baseNutrients;
  return scaleNutrients(d.baseNutrients, grams / d.baseGrams);
}

const emptyRow = (): MealIngredient => ({
  id: "",
  position: 0,
  name: "",
  quantity: null,
  unit: null,
  grams: null,
  gramsSource: "user",
  foodReferenceId: null,
  foodDescription: null,
  matchConfidence: null,
  matchCandidates: [],
  portionNote: null,
  included: true,
  savedFoodId: null,
  savedFoodVersion: null,
  libraryCandidates: [],
  nutrients: {},
});

function FoodSearch({ initial, candidates, onPick, onPickOwn }: { initial: string; candidates: MealIngredient["matchCandidates"]; onPick: (f: FoodResult) => void; onPickOwn: (f: OwnResult) => void }) {
  const [q, setQ] = useState(initial);
  const [results, setResults] = useState<FoodResult[] | null>(null);
  const [own, setOwn] = useState<OwnResult[]>([]);
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();

  const fetchFoods = (term: string) => api<{ own: OwnResult[]; results: FoodResult[] }>(`/api/foods/search?q=${encodeURIComponent(term.slice(0, 80))}`);

  const guard = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Food search failed", { tone: "error" });
    } finally {
      setBusy(false);
    }
  };
  const search = () =>
    guard(async () => {
      const found = await fetchFoods(q);
      setOwn(found.own);
      setResults(found.results);
    });
  const pickCandidate = (c: { id: string; description: string }) =>
    guard(async () => {
      const hit = (await fetchFoods(c.description)).results.find((r) => r.id === c.id);
      if (hit) onPick(hit);
      else toast("That suggestion is no longer available. Try a search.", { tone: "error" });
    });

  return (
    <div className="sheet-2 space-y-2 p-2">
      {candidates.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="caps">Other matches</span>
          {candidates.map((c) => (
            <button key={c.id} type="button" className="chip min-h-10" disabled={busy} onClick={() => pickCandidate(c)}>
              {c.description}
            </button>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <Input
          type="search"
          aria-label="Search the food database"
          placeholder="Search the food database"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void search();
            }
          }}
        />
        <Button onClick={search} disabled={busy || q.trim().length < 2}>
          Search
        </Button>
      </div>
      {busy && <Spinner label="Searching" />}
      {results && own.length + results.length === 0 && <p className="annotation">no food found</p>}
      {results && own.length + results.length > 0 && (
        <ul className="max-h-56 overflow-y-auto">
          {own.map((f) => (
            <li key={f.id} className="border-t border-line-soft">
              <button type="button" className="flex min-h-10 w-full justify-between gap-2 py-1 text-left font-sans text-sm hover:bg-paper" onClick={() => onPickOwn(f)}>
                <strong>{f.name}</strong>
                <span className="shrink-0 text-xs text-ink-3">yours, per {f.servingLabel}</span>
              </button>
            </li>
          ))}
          {results.map((r) => (
            <li key={r.id} className="border-t border-line-soft">
              <button type="button" className="flex min-h-10 w-full justify-between gap-2 py-1 text-left font-sans text-sm hover:bg-paper" onClick={() => onPick(r)}>
                <span>{r.description}</span>
                <span className="shrink-0 text-xs text-ink-3 tabular">{fmtKcal(r.per100g.calories)} / 100 g</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function IngredientEditor({ mealId, ingredients, onClose }: { mealId: string; ingredients: MealIngredient[]; onClose: () => void }) {
  const [drafts, setDrafts] = useState<Draft[]>(() => ingredients.map((i) => toDraft(i, i.id)));
  const [matching, setMatching] = useState<string | null>(null);
  const [nextKey, setNextKey] = useState(0);
  const { busy, run } = useMutation();

  const patch = (key: string, fn: (d: Draft) => Draft) => setDrafts((list) => list.map((d) => (d.key === key ? fn(d) : d)));
  const patchRow = (key: string, over: Partial<MealIngredient>) => patch(key, (d) => ({ ...d, row: { ...d.row, ...over } }));

  const setQuantity = (key: string, value: string) =>
    patch(key, (d) => {
      const q = num(value);
      // Weight follows quantity when both were known to begin with.
      const grams = q !== null && d.baseQuantity && d.baseGrams ? String(round1((d.baseGrams * q) / d.baseQuantity)) : d.grams;
      return { ...d, quantity: value, grams, row: grams === d.grams ? d.row : { ...d.row, gramsSource: "user" } };
    });

  const pick = (key: string, food: FoodResult) => {
    patch(key, (d) => {
      const grams = num(d.grams) || food.portions[0]?.grams || 100;
      return {
        ...d,
        grams: String(grams),
        baseQuantity: num(d.quantity),
        baseGrams: grams,
        baseNutrients: scalePer100g(food.per100g, grams),
        row: { ...d.row, name: d.row.name.trim() || food.description.slice(0, 200), foodReferenceId: food.id, foodDescription: food.description, matchConfidence: null, savedFoodId: null, savedFoodVersion: null, libraryCandidates: [] },
      };
    });
    setMatching(null);
  };

  /** One of the person's own foods: starts at one serving, or the weight already entered. */
  const pickOwn = (key: string, f: OwnResult) => {
    patch(key, (d) => {
      const row = { ...d.row, name: f.name, unit: "serving", foodReferenceId: null, foodDescription: null, matchConfidence: null, savedFoodId: f.id, savedFoodVersion: f.version, libraryCandidates: [] };
      const grams = num(d.grams);
      const servings = f.grams && grams ? grams / f.grams : 1;
      return { ...d, row, quantity: String(Math.round(servings * 100) / 100), grams: f.grams ? String(round1(f.grams * servings)) : "", baseQuantity: 1, baseGrams: f.grams, baseNutrients: f.nutrients };
    });
    setMatching(null);
  };

  const add = () => {
    setDrafts((l) => [...l, toDraft(emptyRow(), `new-${nextKey}`)]);
    setNextKey(nextKey + 1);
  };

  const invalid = drafts.some((d) => !d.row.name.trim()) || drafts.length > 40;

  const save = async () => {
    const body = drafts.map((d) =>
      toIngredientBody({ ...d.row, name: d.row.name.trim(), unit: d.row.unit?.trim() || null, quantity: num(d.quantity), grams: num(d.grams), nutrients: nutrientsOf(d) }),
    );
    if (await run(() => api(`/api/meals/${mealId}/ingredients`, { method: "PUT", json: { ingredients: body } }), "Ingredients saved")) onClose();
  };

  return (
    <div className="space-y-3">
      {drafts.map((d) => (
        <fieldset key={d.key} className="space-y-2 border-b border-line-soft pb-3">
          <legend className="sr-only">{d.row.name || "New ingredient"}</legend>
          <Input aria-label="Ingredient name" placeholder="Ingredient name" maxLength={200} value={d.row.name} onChange={(e) => patchRow(d.key, { name: e.target.value })} />
          <div className="grid grid-cols-3 gap-2">
            <label className="caps">
              Quantity
              <Input type="number" inputMode="decimal" min={0} step="any" value={d.quantity} onChange={(e) => setQuantity(d.key, e.target.value)} />
            </label>
            <label className="caps">
              Unit
              <Input maxLength={32} value={d.row.unit ?? ""} onChange={(e) => patchRow(d.key, { unit: e.target.value })} />
            </label>
            <label className="caps">
              Grams
              <Input type="number" inputMode="decimal" min={0} step="any" value={d.grams} onChange={(e) => patch(d.key, (x) => ({ ...x, grams: e.target.value, row: { ...x.row, gramsSource: "user" } }))} />
            </label>
          </div>
          <p className="font-sans text-xs text-ink-3">
            {d.row.savedFoodId ? "From your saved foods" : d.row.foodReferenceId ? `Database food: ${d.row.foodDescription ?? d.row.foodReferenceId}` : "Not matched to a database food"} · {fmtKcal(nutrientsOf(d).calories?.value)}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex min-h-10 items-center gap-2 font-sans text-sm">
              <input type="checkbox" className="h-5 w-5" checked={d.row.included} onChange={(e) => patchRow(d.key, { included: e.target.checked })} />
              Included
            </label>
            <Button size="sm" className="min-h-10" aria-expanded={matching === d.key} onClick={() => setMatching(matching === d.key ? null : d.key)}>
              {d.row.foodReferenceId ? "Re-match" : "Match food"}
            </Button>
            <Button size="sm" variant="danger" className="min-h-10" onClick={() => setDrafts((l) => l.filter((x) => x.key !== d.key))}>
              Remove
            </Button>
          </div>
          {matching === d.key && <FoodSearch initial={d.row.name} candidates={d.row.matchCandidates} onPick={(f) => pick(d.key, f)} onPickOwn={(f) => pickOwn(d.key, f)} />}
        </fieldset>
      ))}
      <Button onClick={add} disabled={drafts.length >= 40}>
        + Add a row
      </Button>
      <p className="annotation">Nutrients scale with grams. After renaming a food, re-match it so the numbers fit. Unmatched new rows have unknown nutrition.</p>
      <div className="flex justify-end gap-2">
        <Button onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button variant="primary" onClick={save} disabled={busy || invalid}>
          {busy ? "Saving…" : "Save ingredients"}
        </Button>
      </div>
    </div>
  );
}
