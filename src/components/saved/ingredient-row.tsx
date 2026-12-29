"use client";
import { useState } from "react";
import { Button, Input, Label, Spinner } from "@/components/ui/primitives";
import { api } from "@/lib/api-client";
import { SOURCE_SHORT } from "@/lib/format";
import { NUTRIENTS } from "@/lib/nutrients/registry";
import type { NutrientMap, NutrientNumbers } from "@/lib/nutrition/types";
import { EDIT_MACROS, fromPer100g, num, withGrams, withQuantity, withValue, type IngredientDraft } from "./draft";

interface Result {
  id: string;
  description: string;
  per100g: NutrientNumbers;
}

/** One of the person's own foods, with values for one serving. */
export interface OwnResult {
  id: string;
  name: string;
  version: number;
  servingLabel: string;
  grams: number | null;
  nutrients: NutrientMap;
}

export function IngredientRow({ row, index, onChange, onRemove }: { row: IngredientDraft; index: number; onChange: (r: IngredientDraft) => void; onRemove: () => void }) {
  const [found, setFound] = useState<{ own: OwnResult[]; results: Result[] } | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search() {
    setSearching(true);
    setError(null);
    try {
      setFound(await api<{ own: OwnResult[]; results: Result[] }>(`/api/foods/search?q=${encodeURIComponent(row.name.trim())}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed.");
    } finally {
      setSearching(false);
    }
  }

  function pick(r: Result) {
    const base = { grams: 100, quantity: null, nutrients: fromPer100g(r.per100g) };
    const grams = num(row.grams) ? row.grams : "100";
    onChange(withGrams({ ...row, name: row.name.trim() || r.description, foodReferenceId: r.id, base }, grams));
    setFound(null);
  }

  function pickOwn(f: OwnResult) {
    onChange({ ...row, name: f.name, quantity: "1", unit: "serving", grams: f.grams === null ? "" : String(f.grams), foodReferenceId: null, nutrients: f.nutrients, base: { grams: f.grams, quantity: 1, nutrients: f.nutrients } });
    setFound(null);
  }

  const itemClass = "min-h-11 w-full cursor-pointer px-2 py-1 text-left font-sans text-sm hover:bg-paper-2";
  return (
    <fieldset className="sheet-2 space-y-2 p-3">
      <legend className="caps px-1">Ingredient {index + 1}</legend>
      <Label>
        Name
        <Input required maxLength={200} value={row.name} onChange={(e) => onChange({ ...row, name: e.target.value })} />
      </Label>
      <div className="grid grid-cols-3 gap-2">
        <Label>
          Quantity
          <Input type="number" inputMode="decimal" min="0" step="any" value={row.quantity} onChange={(e) => onChange(withQuantity(row, e.target.value))} />
        </Label>
        <Label>
          Unit
          <Input maxLength={32} value={row.unit} onChange={(e) => onChange({ ...row, unit: e.target.value })} />
        </Label>
        <Label>
          Grams
          <Input type="number" inputMode="decimal" min="0" step="any" value={row.grams} onChange={(e) => onChange(withGrams(row, e.target.value))} />
        </Label>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {EDIT_MACROS.map((k) => {
          const nv = row.nutrients[k];
          return (
            <Label key={k}>
              {NUTRIENTS[k].shortName} {nv && <span className="text-xs text-ink-3">({SOURCE_SHORT[nv.source]})</span>}
              <Input
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                placeholder="unknown"
                value={nv?.value ?? ""}
                onChange={(e) => {
                  const nutrients = withValue(row.nutrients, k, e.target.value);
                  onChange({ ...row, nutrients, base: row.base ? { grams: num(row.grams) || null, quantity: num(row.quantity) || null, nutrients } : null });
                }}
              />
            </Label>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={search} disabled={searching || row.name.trim().length < 2}>
          Find this food
        </Button>
        <Button variant="danger" onClick={onRemove}>
          Remove
        </Button>
        {searching && <Spinner label="Searching" />}
        {row.foodReferenceId && <span className="font-sans text-xs text-ink-3">Linked to a database food</span>}
      </div>
      {error && (
        <p role="alert" className="font-sans text-sm text-danger">
          {error}
        </p>
      )}
      {found && found.own.length + found.results.length === 0 && <p className="font-sans text-sm text-ink-3">No matches. You can enter values by hand.</p>}
      {found && found.own.length + found.results.length > 0 && (
        <ul className="max-h-56 overflow-y-auto border border-line bg-paper">
          {found.own.map((f) => (
            <li key={f.id} className="border-b border-line-soft">
              <button type="button" className={itemClass} onClick={() => pickOwn(f)}>
                <strong>{f.name}</strong> <span className="text-ink-3">yours, per {f.servingLabel}</span>
              </button>
            </li>
          ))}
          {found.results.map((r) => (
            <li key={r.id} className="border-b border-line-soft">
              <button type="button" className={itemClass} onClick={() => pick(r)}>
                {r.description}
              </button>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}
