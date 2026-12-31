import Link from "next/link";
import { MEAL_TYPE_LABEL, fmtTime12 } from "@/lib/format";
import type { MealListItem } from "@/lib/meals/types";
import { sumKnown } from "@/lib/planner";
import { formatLocalDate } from "@/lib/time";

const SHOWN = 4;
const TYPES = ["breakfast", "lunch", "dinner", "snack", "other"] as const;

/** "12:30:00" is "12:30p", "08:00:00" is "8a". */
function shortTime(t: string): string {
  return fmtTime12(t).replace(":00", "").replace(/\s*([ap])m$/i, (_, p: string) => p.toLowerCase());
}

/** A month at a glance. Wide screens list the meals; phones show a colour bar for each, and the day opens on a tap. */
export function MonthGrid({ weeks, month, meals, today, showCalories, filtered, dayHref }: { weeks: string[][]; month: string; meals: MealListItem[]; today: string; showCalories: boolean; filtered: boolean; dayHref: (date: string) => string }) {
  const byDay = Map.groupBy(meals, (m) => m.localDate);
  return (
    <div className="space-y-3">
      <table className="month-grid" data-testid="month-grid">
        <caption className="sr-only">Meals in {formatLocalDate(`${month}-01`, "month")}</caption>
        <thead>
          <tr>
            {weeks[0].map((d) => (
              <th key={d} scope="col">
                <span aria-hidden>{formatLocalDate(d, "weekday").slice(0, 3)}</span>
                <span className="sr-only">{formatLocalDate(d, "weekday")}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]}>
              {week.map((d) => {
                const list = byDay.get(d) ?? [];
                const kcal = sumKnown(list.map((m) => m.totals.calories?.value ?? null));
                const amount = kcal.total === null ? (list.length ? "?" : "") : `${Math.round(kcal.total).toLocaleString("en-US")}${kcal.partial ? "+" : ""}`;
                const label = `${formatLocalDate(d)}: ${list.length === 0 ? (filtered ? "no matching meals" : "nothing logged") : `${list.length} ${list.length === 1 ? "meal" : "meals"}${showCalories ? `, ${kcal.total === null ? "calories unknown" : `${amount} calories`}` : ""}`}`;
                const shown = list.length > SHOWN ? list.slice(0, SHOWN - 1) : list;
                return (
                  <td key={d} data-date={d} className={`${d.startsWith(month) ? "" : "month-out"} ${d === today ? "month-today" : ""}`}>
                    <div className="month-cell">
                      {d > today ? (
                        <span className="month-head">
                          <span className="month-num">{Number(d.slice(8))}</span>
                        </span>
                      ) : (
                        <Link href={dayHref(d)} className="month-head month-open" aria-label={label} aria-current={d === today ? "date" : undefined}>
                          <span className="month-num">{Number(d.slice(8))}</span>
                          {showCalories && <span className="month-kcal">{amount}</span>}
                        </Link>
                      )}
                      <span className="month-bars" aria-hidden>
                        {list.slice(0, 6).map((m) => (
                          <i key={m.id} data-type={m.mealType ?? "other"} />
                        ))}
                      </span>
                      <ul className="month-meals">
                        {shown.map((m) => (
                          <li key={m.id}>
                            <Link href={`/meals/${m.id}`} data-type={m.mealType ?? "other"} title={m.title}>
                              {shortTime(m.localTime)} {m.title}
                            </Link>
                          </li>
                        ))}
                        {list.length > shown.length && (
                          <li>
                            <Link href={dayHref(d)} className="month-more">
                              {list.length - shown.length} more
                            </Link>
                          </li>
                        )}
                      </ul>
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-2">
        {TYPES.map((t) => (
          <span key={t} className="month-key" data-type={t}>
            {MEAL_TYPE_LABEL[t]}
          </span>
        ))}
        <span className="text-ink-3 sm:ml-auto">{showCalories ? "The number is that day’s calories. “?” means unknown. " : ""}Tap a day to open it.</span>
      </div>
    </div>
  );
}
