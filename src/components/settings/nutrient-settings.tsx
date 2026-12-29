"use client";
import { useState } from "react";
import { Button, Input, Label } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { formatNutrientUnit, formatNutrientValue, NUTRIENTS, type NutrientKey } from "@/lib/nutrients/registry";
import { referenceValueFor } from "@/lib/nutrients/reference";
import { NutrientCheckboxes, toEnabledList } from "./nutrient-checkboxes";
import { useSave } from "./use-save";

const MEALS = ["breakfast", "lunch", "dinner", "snack"] as const;
type Meal = (typeof MEALS)[number];
const DEFAULT_BOUNDARIES: Record<Meal, string> = { breakfast: "04:00", lunch: "11:00", dinner: "16:30", snack: "21:00" };

interface Props {
  enabled: NutrientKey[];
  customTargets: Partial<Record<NutrientKey, number>>;
  showCalories: boolean;
  referenceSystem: string;
  boundaries: Partial<Record<Meal, string>>;
}

export function NutrientSettings({ enabled, customTargets, showCalories, referenceSystem, boundaries }: Props) {
  const [selected, setSelected] = useState(() => new Set<NutrientKey>(enabled.filter((k) => k !== "calories")));
  const [calories, setCalories] = useState(showCalories);
  const [targets, setTargets] = useState<Partial<Record<NutrientKey, string>>>(() => Object.fromEntries(Object.entries(customTargets).map(([k, v]) => [k, String(v)])));
  const [times, setTimes] = useState<Record<Meal, string>>({ ...DEFAULT_BOUNDARIES, ...boundaries });
  const { save, saving } = useSave();
  const { toast } = useToast();
  const list = toEnabledList(selected, calories);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    // Targets for nutrients that are currently switched off are kept.
    const custom: Partial<Record<NutrientKey, number>> = {};
    for (const [key, raw] of Object.entries(targets) as [NutrientKey, string][]) {
      if (raw.trim() === "") continue;
      const n = Number(raw);
      if (!Number.isFinite(n) || n <= 0 || n > 100000) {
        toast(`${NUTRIENTS[key].name}: enter a number above 0, up to 100000, or leave it blank.`, { tone: "error" });
        return;
      }
      custom[key] = n;
    }
    if (!(times.breakfast < times.lunch && times.lunch < times.dinner && times.dinner < times.snack)) {
      toast("Meal start times must be filled in and run in order: breakfast, lunch, dinner, snack.", { tone: "error" });
      return;
    }
    await save("/api/preferences", { enabled_nutrients: list, custom_targets: custom, show_calories: calories, meal_type_boundaries: times }, "Nutrients and targets saved");
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <label className="flex min-h-10 items-center gap-2 font-sans text-sm font-medium">
        <input type="checkbox" className="h-5 w-5 accent-forest" checked={calories} onChange={(e) => setCalories(e.target.checked)} />
        Show calories
      </label>
      <NutrientCheckboxes selected={selected} onChange={setSelected} />

      <div>
        <h3 className="font-hand text-xl font-semibold">Daily targets</h3>
        <p className="font-sans text-xs text-ink-3">Leave a box blank to use the FDA Daily Value. These are label references for the general population, not personal medical requirements.</p>
        {list.length === 0 ? (
          <p className="mt-2 font-sans text-sm text-ink-3">No nutrients are switched on.</p>
        ) : (
          <table className="mt-2 w-full font-sans text-sm">
            <thead>
              <tr className="border-b border-line text-left">
                <th className="caps py-1 pr-2">Nutrient</th>
                <th className="caps py-1 pr-2">FDA DV</th>
                <th className="caps py-1">Your target</th>
              </tr>
            </thead>
            <tbody>
              {list.map((k) => {
                const dv = referenceValueFor(k, referenceSystem);
                return (
                  <tr key={k} className="border-b border-line-soft">
                    <td className="py-1 pr-2">
                      {NUTRIENTS[k].name}
                      {dv?.isLimit && <span className="ml-1 text-xs text-ink-3">(upper limit)</span>}
                    </td>
                    <td className="tabular py-1 pr-2 text-ink-3">{dv ? `${formatNutrientValue(k, dv.value, false)} ${formatNutrientUnit(k)}` : "none published"}</td>
                    <td className="py-1">
                      <div className="flex items-center gap-1">
                        <Input type="number" inputMode="decimal" min={0} max={100000} step="any" className="max-w-28" aria-label={`Custom target for ${NUTRIENTS[k].name} in ${formatNutrientUnit(k)}`} placeholder={dv ? String(dv.value) : ""} value={targets[k] ?? ""} onChange={(e) => setTargets((t) => ({ ...t, [k]: e.target.value }))} />
                        <span className="text-xs text-ink-3">{NUTRIENTS[k].unit}</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <fieldset>
        <legend className="font-hand text-xl font-semibold">Meal times</legend>
        <p className="font-sans text-xs text-ink-3">A new meal is labelled by when it starts. Times after the snack start and before breakfast count as snack.</p>
        <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {MEALS.map((m) => (
            <div key={m}>
              <Label htmlFor={`meal-${m}`} className="capitalize">
                {m} starts
              </Label>
              <Input id={`meal-${m}`} type="time" required value={times[m]} onChange={(e) => setTimes((t) => ({ ...t, [m]: e.target.value.slice(0, 5) }))} />
            </div>
          ))}
        </div>
      </fieldset>

      <Button type="submit" variant="primary" disabled={saving}>
        Save nutrients and targets
      </Button>
    </form>
  );
}
