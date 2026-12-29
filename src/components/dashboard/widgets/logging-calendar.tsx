import Link from "next/link";
import { formatLocalDate } from "@/lib/time";
import type { DataFor } from "../widget-data";
import { Note } from "./shell";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function LoggingCalendar({ data }: { data: DataFor<"logging_calendar"> }) {
  const logged = data.cells.filter((c) => c.logged).length;
  const past = data.cells.filter((c) => !c.future).length;
  return (
    <>
      <div className="grid max-w-sm grid-cols-7">
        {WEEKDAYS.map((d) => (
          <span key={d} className="caps text-center">
            {d}
          </span>
        ))}
        {data.cells.map((c) =>
          c.future ? (
            <span key={c.date} />
          ) : (
            <Link key={c.date} href={`/journal?date=${c.date}`} className="flex h-10 items-center justify-center" title={`${formatLocalDate(c.date, "short")}: ${c.logged ? "logged" : "not logged"}`} aria-label={`${formatLocalDate(c.date)}: ${c.logged ? "logged" : "not logged"}`}>
              <span className={`h-5 w-5 border ${c.logged ? "border-forest bg-forest" : "border-line bg-paper"}`} />
            </Link>
          ),
        )}
      </div>
      <Note>
        {logged} of {past} days logged over 8 weeks. Filled squares are logged days.
      </Note>
    </>
  );
}
