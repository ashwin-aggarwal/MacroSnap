import { NUTRIENTS, NUTRIENT_LIST, formatNutrientValue, type NutrientKey } from "@/lib/nutrients/registry";
import { referenceValueFor } from "@/lib/nutrients/reference";
import type { AggregatedTotals } from "@/lib/nutrition/types";
import { SOURCE_SHORT } from "@/lib/format";
import { InkBar } from "@/components/charts/notebook-chart";

/**
 * Nutrient ledger: value, provenance, coverage and % of reference.
 * Unknown values are shown as "?" and never as zero.
 */
export function NutrientTable({ totals, keys, referenceSystem = "fda_dv_2024", customTargets = {}, compact = false }: { totals: AggregatedTotals; keys: NutrientKey[]; referenceSystem?: string; customTargets?: Partial<Record<NutrientKey, number>>; compact?: boolean }) {
  const rows = NUTRIENT_LIST.filter((n) => keys.includes(n.key));
  return (
    <table className="w-full border-collapse font-sans text-sm">
      <thead>
        <tr className="caps text-left">
          <th className="py-1 font-normal">Nutrient</th>
          <th className="py-1 text-right font-normal">Amount</th>
          {!compact && <th className="py-1 pl-3 font-normal">of reference</th>}
          <th className="py-1 pl-2 text-right font-normal">Source</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((n, idx) => {
          const t = totals[n.key];
          const ref = referenceValueFor(n.key, referenceSystem, customTargets);
          const frac = t && t.value !== null && ref ? t.value / ref.value : null;
          const showCat = idx === 0 || n.category !== rows[idx - 1].category;
          return (
            <tr key={n.key} className={`border-t border-line-soft ${showCat && !compact ? "border-t-line" : ""}`}>
              <td className="py-1 pr-2">
                <span className="font-medium text-ink">{n.name}</span>
                {n.unitNote && <span className="ml-1 text-[0.65rem] text-ink-faint">{n.unitNote}</span>}
              </td>
              <td className="py-1 text-right tabular">
                {t && t.value !== null ? (
                  <>
                    {formatNutrientValue(n.key, t.value, false)} <span className="text-ink-3">{n.unit}</span>
                    {t.coverage < 0.95 && <span className="ml-1 text-[0.65rem] text-mustard" title={`Only ${Math.round(t.coverage * 100)}% of the food had data for this nutrient`}>~{Math.round(t.coverage * 100)}%</span>}
                  </>
                ) : (
                  <span className="text-ink-faint">?</span>
                )}
              </td>
              {!compact && (
                <td className="py-1 pl-3">
                  {ref ? (
                    <div className="flex items-center gap-2">
                      <div className="w-24">
                        <InkBar fraction={frac} tone={ref.isLimit && frac !== null && frac > 1 ? "rust" : "forest"} label={`${n.name} ${frac === null ? "unknown" : Math.round(frac * 100) + "% of reference"}`} />
                      </div>
                      <span className="w-10 text-right text-xs text-ink-3 tabular">{frac === null ? "" : `${Math.round(frac * 100)}%`}</span>
                    </div>
                  ) : (
                    <span className="text-xs text-ink-faint">no reference</span>
                  )}
                </td>
              )}
              <td className="py-1 pl-2 text-right text-xs text-ink-3">{t && t.value !== null ? SOURCE_SHORT[t.source] : ""}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function nutrientName(key: NutrientKey): string {
  return NUTRIENTS[key].name;
}
