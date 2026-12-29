import Link from "next/link";
import { MealCard } from "@/components/meals/meal-card";
import type { DataFor } from "../widget-data";
import { Empty } from "./shell";

export function MealTimeline({ data }: { data: DataFor<"meal_timeline"> }) {
  if (data.meals.length === 0)
    return (
      <div className="space-y-2">
        <Empty>No meals logged today.</Empty>
        <Link href="/log" className="btn">
          Log a meal
        </Link>
      </div>
    );
  return (
    <ul className="space-y-2">
      {data.meals.map((m) => (
        <li key={m.id}>
          <MealCard meal={m} showCalories={data.showCalories} />
        </li>
      ))}
    </ul>
  );
}
