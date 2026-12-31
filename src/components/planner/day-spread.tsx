import Link from "next/link";
import type { ReactNode } from "react";
import { Annotation, Heading } from "@/components/ui/primitives";
import { formatLocalDate, localTimeOf, addLocalDays } from "@/lib/time";
import { relativeDayLabel } from "@/lib/format";
import type { MealListItem } from "@/lib/meals/types";
import { referenceValueFor } from "@/lib/nutrients/reference";
import { sumTotals, totalValue } from "@/lib/nutrition/math";
import { PLANNER_METRICS, hourOf, type PlannerMeal } from "@/lib/planner";
import type { UserContext } from "@/lib/user/context";
import { DayMacros } from "./day-macros";
import { DayTimeline } from "./day-timeline";
import { WeekGrid } from "./week-grid";

function toPlannerMeal(m: MealListItem): PlannerMeal {
  // A failed or unfinished meal has no amounts yet: shown as unknown, not as nothing.
  const values = Object.fromEntries(PLANNER_METRICS.map((k) => [k, m.status === "saved" ? totalValue(m.totals, k) : null])) as PlannerMeal["values"];
  return { id: m.id, date: m.localDate, hour: hourOf(m.localTime), title: m.title, values };
}

/** Two facing pages: one day as a timeline, and when things were eaten across its week. */
export function DaySpread({ ctx, date, days, meals, base, actions, children, below }: { ctx: UserContext; date: string; days: string[]; meals: MealListItem[]; base: string; actions?: ReactNode; children?: ReactNode; below?: ReactNode }) {
  const { view } = ctx;
  const showCalories = ctx.prefs.show_calories;
  const isToday = date === ctx.today;
  const list = meals.filter((m) => m.localDate === date).sort((a, b) => a.eatenAt.localeCompare(b.eatenAt));
  const totals = sumTotals(list.filter((m) => m.status === "saved").map((m) => m.totals));
  const eaten = totalValue(totals, "calories");
  const goal = referenceValueFor("calories", ctx.prefs.reference_system, ctx.customTargets)?.value ?? null;
  const left = showCalories && eaten !== null && goal !== null ? Math.round(goal - eaten) : 0;

  const dayPage = (
      <section key="day" className="min-w-0 space-y-5" aria-label="Day">
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Heading level={1}>{relativeDayLabel(date, ctx.today)}</Heading>
            <p className="text-ink-3">{formatLocalDate(date)}</p>
          </div>
          <nav aria-label="Days" className="flex shrink-0 gap-2">
            <Link href={`${base}${addLocalDays(date, -1)}`} className="btn min-h-11 min-w-11" aria-label="Previous day">
              ‹
            </Link>
            {date < ctx.today && (
              <Link href={`${base}${addLocalDays(date, 1)}`} className="btn min-h-11 min-w-11" aria-label="Next day">
                ›
              </Link>
            )}
          </nav>
        </header>
        {list.length > 0 && view.macroBars === "on" && <DayMacros totals={totals} showCalories={showCalories} referenceSystem={ctx.prefs.reference_system} customTargets={ctx.customTargets} />}
        {actions}
        {children}
        {list.length === 0 && <Annotation>{isToday ? "Nothing logged yet today." : "Nothing logged this day, so its intake is unknown."}</Annotation>}
        {(list.length > 0 || isToday) && <DayTimeline meals={list} showCalories={showCalories} showPhotos={view.photos === "on"} showIngredients={view.ingredients === "on"} showRunningTotal={view.runningTotal === "on"} now={isToday ? localTimeOf(new Date(), ctx.timeZone) : undefined} nowNote={left > 0 ? `${left.toLocaleString("en-US")} left` : undefined} />}
      </section>
  );
  const weekPage = (view.weekChart === "on" || below) && (
      <section key="week" className="min-w-0 space-y-5" aria-label="Week">
        {view.weekChart === "on" && (
          <>
        <Heading level={2}>{days.at(-1) === ctx.today ? "When I ate this week" : `When I ate, ${formatLocalDate(days[0], "short")} to ${formatLocalDate(days[6], "short")}`}</Heading>
        <WeekGrid key={view.circles} initialMetric={view.circles} days={days} meals={meals.map(toPlannerMeal)} selected={date} today={ctx.today} showCalories={showCalories} base={base} />
          </>
        )}
        {below}
      </section>
  );
  return <div className={weekPage ? "spread" : ""}>{view.pageOrder === "week_first" ? [weekPage, dayPage] : [dayPage, weekPage]}</div>;
}
