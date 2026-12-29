"use client";
import { MACRO_KEYS, MINERAL_KEYS, NUTRIENTS, NUTRIENT_LIST, VITAMIN_KEYS, type NutrientKey } from "@/lib/nutrients/registry";

/** Calories are controlled by the separate "Show calories" toggle. */
const GROUPS: { title: string; keys: NutrientKey[] }[] = [
  { title: "Macros", keys: MACRO_KEYS.filter((k) => k !== "calories") },
  { title: "Vitamins", keys: VITAMIN_KEYS },
  { title: "Minerals", keys: MINERAL_KEYS },
  { title: "Other", keys: NUTRIENT_LIST.filter((n) => n.category === "other").map((n) => n.key) },
];

/** Turn a selection plus the calorie toggle into the ordered list stored in preferences. */
export function toEnabledList(selected: ReadonlySet<NutrientKey>, showCalories: boolean): NutrientKey[] {
  return NUTRIENT_LIST.map((n) => n.key).filter((k) => (k === "calories" ? showCalories : selected.has(k)));
}

export function NutrientCheckboxes({ selected, onChange }: { selected: ReadonlySet<NutrientKey>; onChange: (next: Set<NutrientKey>) => void }) {
  return (
    <div className="space-y-4">
      {GROUPS.map((g) => (
        <fieldset key={g.title}>
          <legend className="font-hand text-xl font-semibold">{g.title}</legend>
          <div className="grid grid-cols-2 gap-x-3 sm:grid-cols-3">
            {g.keys.map((k) => (
              <label key={k} className="flex min-h-10 items-center gap-2 font-sans text-sm">
                <input
                  type="checkbox"
                  className="h-5 w-5 shrink-0 accent-forest"
                  checked={selected.has(k)}
                  onChange={(e) => {
                    const next = new Set(selected);
                    if (e.target.checked) next.add(k);
                    else next.delete(k);
                    onChange(next);
                  }}
                />
                {NUTRIENTS[k].name}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
