import type { ReactNode } from "react";
import { NUTRIENTS, formatNutrientValue, type NutrientKey } from "@/lib/nutrients/registry";
import { InkBar } from "@/components/charts/notebook-chart";
import type { NutrientValue } from "../widget-data";

export function Note({ children }: { children: ReactNode }) {
  return <p className="mt-2 font-sans text-[0.7rem] text-ink-3">{children}</p>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="font-sans text-sm text-ink-3">{children}</p>;
}

export const valueText = (key: NutrientKey, v: number | null) => (v === null ? "unknown" : formatNutrientValue(key, v));

export function referenceText(item: NutrientValue): string {
  if (!item.reference) return "no reference amount";
  const label = item.reference.source === "custom" ? "custom target" : item.reference.isLimit && item.key !== "calories" ? "reference limit" : "reference";
  return `${label} ${formatNutrientValue(item.key, item.reference.value)}`;
}

/** Name, value, reference and bar for one nutrient. */
export function NutrientRow({ item, note }: { item: NutrientValue; note?: string }) {
  const fraction = item.value === null || !item.reference ? null : item.value / item.reference.value;
  return (
    <div className="font-sans">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span>{NUTRIENTS[item.key].name}</span>
        <span className="tabular text-right">
          {valueText(item.key, item.value)}
          {fraction !== null && <span className="text-ink-3"> · {Math.round(fraction * 100)}%</span>}
        </span>
      </div>
      <InkBar fraction={fraction} tone={item.reference?.isLimit && fraction !== null && fraction > 1 ? "rust" : "forest"} />
      <p className="text-[0.7rem] text-ink-3">
        {referenceText(item)}
        {note ? ` · ${note}` : ""}
      </p>
    </div>
  );
}
