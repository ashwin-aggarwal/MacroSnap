import { NotebookBarChart } from "@/components/charts/notebook-chart";
import { NUTRIENTS } from "@/lib/nutrients/registry";
import type { DataFor } from "../widget-data";
import { Empty } from "./shell";

export function NutrientContributors({ data }: { data: DataFor<"nutrient_contributors"> }) {
  if (!data.nutrient) return <Empty>Calories are hidden in your settings.</Empty>;
  const def = NUTRIENTS[data.nutrient];
  if (data.rows.length === 0)
    return (
      <Empty>
        No recorded {def.name.toLowerCase()} in the last {data.days} days.
      </Empty>
    );
  return (
    <NotebookBarChart
      layout="horizontal"
      data={data.rows.map((r) => ({ label: r.name, value: r.total }))}
      unit={def.unit}
      note={`Total recorded ${def.name.toLowerCase()} (${def.unit}) by food, ${data.loggedDays} of ${data.days} days logged. Foods with unknown values are not counted.`}
    />
  );
}
