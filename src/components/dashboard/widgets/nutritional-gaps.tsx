import Link from "next/link";
import { Tag } from "@/components/ui/primitives";
import type { DataFor } from "../widget-data";
import { Empty, Note } from "./shell";

export function NutritionalGaps({ data }: { data: DataFor<"nutritional_gaps"> }) {
  const flagged = data.items.filter((i) => i.verdict === "possible_gap" || i.verdict === "watch");
  const unknown = data.items.filter((i) => i.verdict === "insufficient_data");
  return (
    <>
      {data.items.length === 0 ? (
        <Empty>No nutrients are enabled for tracking.</Empty>
      ) : unknown.length === data.items.length ? (
        <Empty>Insufficient data to assess yet. Log a few more days.</Empty>
      ) : flagged.length === 0 ? (
        <Empty>Among nutrients with enough data, none were below the reference amounts in your recorded intake.</Empty>
      ) : (
        <ul className="space-y-2">
          {flagged.map((i) => (
            <li key={i.key} className="text-sm">
              <Tag tone={i.verdict === "possible_gap" ? "warn" : "neutral"}>{i.verdict === "possible_gap" ? "possible gap" : "watch"}</Tag> {i.message}
            </li>
          ))}
        </ul>
      )}
      {unknown.length > 0 && <Note>Insufficient data: {unknown.map((i) => i.name).join(", ")}.</Note>}
      <Note>
        Days logged: {data.loggedDays7} of 7, {data.loggedDays30} of 30. A food log cannot diagnose a deficiency.{" "}
        <Link href="/insights?question=consistently_below" className="underline">
          See insights
        </Link>
      </Note>
    </>
  );
}
