"use client";
import { useRouter } from "next/navigation";
import { NotebookBarChart, NotebookLineChart, type ChartPoint } from "@/components/charts/notebook-chart";
import { NUTRIENTS } from "@/lib/nutrients/registry";
import type { DataFor } from "../widget-data";
import { Empty } from "./shell";

export function NutrientTrend({ data }: { data: DataFor<"nutrient_trend"> }) {
  const router = useRouter();
  if (!data.nutrient) return <Empty>Calories are hidden in your settings.</Empty>;
  if (data.loggedDays === 0) return <Empty>No meals logged in the last {data.days} days.</Empty>;
  const Chart = data.chart === "bar" ? NotebookBarChart : NotebookLineChart;
  const open = (p: ChartPoint) => p.date && router.push(`/journal?date=${p.date}`);
  return (
    <Chart
      data={data.points}
      unit={NUTRIENTS[data.nutrient].unit}
      reference={data.reference?.value}
      referenceLabel={data.reference?.source === "custom" ? "your target" : data.reference?.isLimit ? "limit" : "reference"}
      note={`${data.loggedDays} of ${data.days} days logged; unlogged days are gaps, not zero.`}
      {...(data.chart === "bar" ? { onBarClick: open } : { onPointClick: open })}
    />
  );
}
