"use client";

import { useState } from "react";
import { Button, Caps, Chip, Input, Select } from "@/components/ui/primitives";
import { unitsFor } from "@/lib/library/amount";
import { words } from "@/lib/library/match";
import { displayName, type Serving } from "@/lib/library/types";

export interface PickableFood extends Serving {
  id: string;
  name: string;
  brand: string | null;
  isStaple: boolean;
  isFavorite: boolean;
}

/** Amounts stay text while being typed; empty means "you work it out". */
export interface Picked {
  id: string;
  amount: string;
  unit: string;
}

const SHOWN = 10;

export function StaplePicker({ foods, picked, onChange, onAdd }: { foods: PickableFood[]; picked: Picked[]; onChange: (p: Picked[]) => void; onAdd: () => void }) {
  const [query, setQuery] = useState("");
  const chosen = new Set(picked.map((p) => p.id));
  const rank = (f: PickableFood) => (f.isStaple ? 0 : f.isFavorite ? 1 : 2);
  const wanted = words(query);
  const listed = query.trim()
    ? foods.filter((f) => wanted.every((w) => words(displayName(f)).some((h) => h.startsWith(w))))
    : [...foods].sort((a, b) => rank(a) - rank(b)); // stable: recent first within each group
  const visible = listed.filter((f, i) => i < SHOWN || chosen.has(f.id));
  const toggle = (id: string) => onChange(chosen.has(id) ? picked.filter((p) => p.id !== id) : [...picked, { id, amount: "", unit: "serving" }]);
  const patch = (id: string, over: Partial<Picked>) => onChange(picked.map((p) => (p.id === id ? { ...p, ...over } : p)));

  return (
    <section className="space-y-2" aria-label="Staples in this meal" data-testid="staple-picker">
      <Caps>Which staples are in this? (optional)</Caps>
      {foods.length > SHOWN && <Input type="search" aria-label="Find one of your foods" placeholder="Find one of your foods" value={query} onChange={(e) => setQuery(e.target.value)} />}
      <div className="flex flex-wrap gap-2">
        {visible.map((f) => (
          <Chip key={f.id} active={chosen.has(f.id)} aria-pressed={chosen.has(f.id)} className="min-h-11 !px-3" disabled={!chosen.has(f.id) && picked.length >= 12} onClick={() => toggle(f.id)}>
            {displayName(f)}
          </Chip>
        ))}
        <Button className="min-h-11" data-testid="staple-add" onClick={onAdd}>
          + Add a staple
        </Button>
      </div>
      {foods.length === 0 && <p className="font-sans text-xs text-ink-3">Photograph a label once and its real numbers are used from then on.</p>}
      {picked.length > 0 && (
        <ul className="space-y-1">
          {picked.map((p) => {
            const f = foods.find((x) => x.id === p.id);
            if (!f) return null;
            const name = displayName(f);
            return (
              <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_5.5rem_6.5rem] items-center gap-2 font-sans text-sm">
                <span className="truncate">{name}</span>
                <Input type="number" inputMode="decimal" min="0" step="any" placeholder="amount" aria-label={`How much ${name} (optional)`} value={p.amount} onChange={(e) => patch(p.id, { amount: e.target.value })} />
                <Select aria-label={`Unit for ${name}`} value={p.unit} onChange={(e) => patch(p.id, { unit: e.target.value })}>
                  {unitsFor(f).map((u) => (
                    <option key={u} value={u}>
                      {u === "serving" ? "servings" : u}
                    </option>
                  ))}
                </Select>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
