import { NUTRIENTS, formatNutrientValue } from "@/lib/nutrients/registry";
import type { DataFor } from "../widget-data";
import { Empty, Note, valueText } from "./shell";

export function RangeComparison({ data }: { data: DataFor<"range_comparison"> }) {
  if (data.rows.length === 0) return <Empty>No nutrients selected.</Empty>;
  return (
    <>
      <ul className="space-y-2 font-sans text-sm">
        {data.rows.map((r) => (
          <li key={r.key} className="border-b border-line-soft pb-2">
            <div className="flex justify-between gap-2">
              <span className="font-medium">{NUTRIENTS[r.key].name}</span>
              <span className="tabular">
                {r.delta === null ? "no comparison" : `${r.delta > 0 ? "+" : r.delta < 0 ? "-" : ""}${formatNutrientValue(r.key, Math.abs(r.delta))}`}
                {r.deltaPercent !== null && ` (${r.deltaPercent > 0 ? "+" : ""}${r.deltaPercent}%)`}
              </span>
            </div>
            <p className="text-xs text-ink-3 tabular">
              {data.custom ? "First" : "Now"} {valueText(r.key, r.current)} ({r.currentDays} days) · {data.custom ? "second" : "before"} {valueText(r.key, r.previous)} ({r.previousDays} days)
            </p>
          </li>
        ))}
      </ul>
      <Note>
        {data.custom ? `First period: ${data.custom.a}. Second: ${data.custom.b}.` : `Last ${data.days} days against the ${data.days} before.`} Averages per logged day with a known value.
      </Note>
    </>
  );
}
