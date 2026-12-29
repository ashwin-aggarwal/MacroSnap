"use client";
import { useRouter } from "next/navigation";
import { NotebookBarChart } from "@/components/charts/notebook-chart";
import type { DataFor } from "../widget-data";
import { Empty } from "./shell";

export function FrequentFoods({ data }: { data: DataFor<"frequent_foods"> }) {
  const router = useRouter();
  if (data.rows.length === 0) return <Empty>No foods logged in the last {data.days} days.</Empty>;
  return (
    <NotebookBarChart
      layout="horizontal"
      data={data.rows.map((r) => ({ label: r.name, value: r.count }))}
      unit="meals"
      note={`Meals containing each food, ${data.loggedDays} of ${data.days} days logged.`}
      onBarClick={(p) => router.push(`/insights?question=times_eaten&food=${encodeURIComponent(p.label)}`)}
    />
  );
}
