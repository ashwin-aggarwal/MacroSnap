import { InkBar } from "@/components/charts/notebook-chart";
import { fmtNutrient } from "@/lib/format";
import { referenceValueFor } from "@/lib/nutrients/reference";
import type { NutrientKey } from "@/lib/nutrients/registry";
import { totalValue } from "@/lib/nutrition/math";
import type { AggregatedTotals } from "@/lib/nutrition/types";

const MACROS = [
  ["protein", "Protein"],
  ["carbs", "Carbs"],
  ["fat", "Fat"],
] as const;

/** The day's calories and three macros against the person's own targets, or the label reference values. */
export function DayMacros({ totals, showCalories, referenceSystem, customTargets }: { totals: AggregatedTotals; showCalories: boolean; referenceSystem: string; customTargets: Partial<Record<NutrientKey, number>> }) {
  const goal = (key: NutrientKey) => referenceValueFor(key, referenceSystem, customTargets)?.value ?? null;
  const calories = totalValue(totals, "calories");
  const target = goal("calories");
  return (
    <div className="space-y-2">
      {showCalories && (
        <p>
          <span className="hl tabular">{calories === null ? "? calories" : `${Math.round(calories).toLocaleString("en-US")} calories`}</span>
          {target !== null && <span className="text-ink-3"> of {target.toLocaleString("en-US")}</span>}
        </p>
      )}
      <div className="grid grid-cols-3 gap-x-4 sm:gap-x-6">
        {MACROS.map(([key, label]) => {
          const value = totalValue(totals, key);
          const g = goal(key);
          return (
            <div key={key}>
              <p className="flex flex-col justify-between whitespace-nowrap text-sm sm:flex-row sm:gap-2">
                <span>{label}</span>
                <span className="text-ink-3 tabular">
                  {fmtNutrient(key, value, g === null)}
                  {g !== null && ` of ${g} g`}
                </span>
              </p>
              <InkBar fraction={value === null || g === null ? null : value / g} label={`${label}: ${fmtNutrient(key, value)}${g === null ? "" : ` of ${g} g`}`} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
