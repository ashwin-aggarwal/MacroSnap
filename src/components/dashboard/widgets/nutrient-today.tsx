import { InkBar } from "@/components/charts/notebook-chart";
import type { DataFor } from "../widget-data";
import { Empty, Note, referenceText, valueText } from "./shell";

export function NutrientToday({ data }: { data: DataFor<"nutrient_today"> }) {
  const { item, mealCount } = data;
  if (!item) return <Empty>Calories are hidden in your settings.</Empty>;
  if (mealCount === 0)
    return (
      <>
        <Empty>No meals logged today.</Empty>
        <Note>{referenceText(item)}</Note>
      </>
    );
  const fraction = item.value === null || !item.reference ? null : item.value / item.reference.value;
  return (
    <>
      <p className="mb-2 font-serif text-3xl font-semibold tabular">{valueText(item.key, item.value)}</p>
      <InkBar fraction={fraction} tone={item.reference?.isLimit && fraction !== null && fraction > 1 ? "rust" : "forest"} />
      <Note>
        {fraction !== null && `${Math.round(fraction * 100)}% of `}
        {referenceText(item)}
        {item.value !== null && item.coverage < 0.95 && ` · data covers ~${Math.round(item.coverage * 100)}% of logged food`}
      </Note>
    </>
  );
}
