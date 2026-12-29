import type { DataFor } from "../widget-data";
import { Empty, Note, NutrientRow } from "./shell";

export function Targets({ data }: { data: DataFor<"targets"> }) {
  if (data.rows.length === 0) return <Empty>No nutrients selected.</Empty>;
  return (
    <>
      <div className="space-y-2">
        {data.rows.map((r) => (
          <NutrientRow key={r.key} item={r} note={data.mealCount && r.value !== null && r.coverage < 0.95 ? `~${Math.round(r.coverage * 100)}% covered` : undefined} />
        ))}
      </div>
      <Note>{data.mealCount === 0 ? "No meals logged today, so intake is unknown." : "Recorded intake today, from logged meals only."}</Note>
    </>
  );
}
