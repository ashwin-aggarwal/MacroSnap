import type { DataFor } from "../widget-data";
import { Note } from "./shell";

export function FoodVariety({ data }: { data: DataFor<"food_variety"> }) {
  const weeks = [
    { label: "This week", v: data.thisWeek },
    { label: "Last week", v: data.lastWeek },
  ];
  return (
    <>
      <dl className="grid grid-cols-2 gap-2">
        {weeks.map(({ label, v }) => (
          <div key={label}>
            <dt className="caps">{label}</dt>
            <dd className="font-hand text-3xl font-bold tabular">{v.loggedDays ? v.distinctFoods : "?"}</dd>
            <dd className="font-sans text-xs text-ink-3">{v.loggedDays ? `foods, ${v.distinctCategories} groups, ${v.loggedDays} days logged` : "nothing logged"}</dd>
          </div>
        ))}
      </dl>
      <Note>Rolling 7-day windows.</Note>
    </>
  );
}
