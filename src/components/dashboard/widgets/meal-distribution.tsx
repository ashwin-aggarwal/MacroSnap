import { NotebookBarChart } from "@/components/charts/notebook-chart";
import type { DataFor } from "../widget-data";
import { Empty } from "./shell";

export function MealDistribution({ data }: { data: DataFor<"meal_distribution"> }) {
  if (data.mealCount === 0) return <Empty>No meals logged in the last {data.days} days.</Empty>;
  return <NotebookBarChart data={data.points} unit="meals" note={`${data.mealCount} logged meals by hour over the last ${data.days} days.`} />;
}
