import Link from "next/link";
import type { DataFor } from "../widget-data";
import { Empty, Note, NutrientRow } from "./shell";

export function MicronutrientOverview({ data }: { data: DataFor<"micronutrient_overview"> }) {
  if (data.loggedDays === 0) return <Empty>No meals logged in the last {data.days} days.</Empty>;
  return (
    <>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-x-5 gap-y-2">
        {data.rows.map((r) => (
          <li key={r.key}>
            <Link href={`/insights?question=foods_contributing_nutrient&nutrient=${r.key}`} className="block hover:bg-paper-2">
              <NutrientRow item={r} note={r.value === null ? "no data" : r.coverage < 0.95 ? `~${Math.round(r.coverage * 100)}% covered` : undefined} />
            </Link>
          </li>
        ))}
      </ul>
      <Note>
        Recorded average per logged day, {data.loggedDays} of {data.days} days logged. Unlogged food is unknown, not zero.
      </Note>
    </>
  );
}
