import Link from "next/link";
import { DeletedList } from "@/components/journal/deleted-list";
import { DaySpread } from "@/components/planner/day-spread";
import { MonthGrid } from "@/components/planner/month-grid";
import { MealCard } from "@/components/meals/meal-card";
import { NutrientTable } from "@/components/meals/nutrient-table";
import { Annotation, Caps, EmptyState, Heading, Sheet } from "@/components/ui/primitives";
import { MEAL_TYPE_LABEL, fmtTime12, macroLine, relativeDayLabel } from "@/lib/format";
import { listMeals } from "@/lib/meals/service";
import type { MealListItem } from "@/lib/meals/types";
import { plannerDays } from "@/lib/planner";
import { sumTotals } from "@/lib/nutrition/math";
import { addLocalDays, addLocalMonths, dateRange, formatLocalDate, isoDateSchemaValid, monthWeeks, weekStartOf, type MealType } from "@/lib/time";
import { requireUser } from "@/lib/user/context";

export const metadata = { title: "Journal" };

const VIEWS = ["day", "week", "month"] as const;
const TYPES: MealType[] = ["breakfast", "lunch", "dinner", "snack", "other"];

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

function byTime(a: MealListItem, b: MealListItem): number {
  return a.eatenAt.localeCompare(b.eatenAt);
}

function unreviewedCount(meals: MealListItem[]): number {
  return meals.filter((m) => m.status === "saved" && m.reviewStatus === "unreviewed").length;
}

export default async function JournalPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const ctx = await requireUser();
  const showCalories = ctx.prefs.show_calories;

  if (first(sp.deleted) === "1") {
    const { data, error } = await ctx.db
      .from("meals")
      .select("id, title, local_date, local_time, deleted_at")
      .eq("user_id", ctx.userId)
      .not("deleted_at", "is", null)
      .order("deleted_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Heading level={1}>Deleted recently</Heading>
        <Link href="/journal" className="btn btn-sm">
          Back to journal
        </Link>
        <Annotation>Deleted meals are kept for about a week, then removed for good.</Annotation>
        {data && data.length > 0 ? (
          <DeletedList meals={data.map((m) => ({ id: m.id, title: m.title, when: `${formatLocalDate(m.local_date, "short")} · ${fmtTime12(m.local_time)}` }))} />
        ) : (
          <EmptyState title="Nothing deleted recently" />
        )}
      </div>
    );
  }

  const rawDate = first(sp.date);
  const date = isoDateSchemaValid(rawDate) ? rawDate : ctx.today;
  // A link to a date, a search or a chosen view wins over where the journal usually opens.
  const plain = !rawDate && !first(sp.view) && !first(sp.q) && !first(sp.type);
  const view = VIEWS.find((v) => v === first(sp.view)) ?? (plain ? ctx.view.opensOn : "day");
  const type = TYPES.find((t) => t === first(sp.type));
  const q = first(sp.q).trim().slice(0, 80);
  const weeks = view === "month" ? monthWeeks(date) : [];
  const start = view === "month" ? weeks[0][0] : view === "week" ? weekStartOf(date) : date;
  const end = view === "month" ? weeks[weeks.length - 1][6] : view === "week" ? addLocalDays(start, 6) : date;
  const filtered = Boolean(type || q);
  // An unfiltered day is drawn next to its week; a search or type filter gives a plain list.
  const spread = view === "day" && !filtered;
  const days = plannerDays(date, ctx.today);
  const [filteredMeals, week] = await Promise.all([
    spread ? [] : listMeals(ctx.db, ctx.userId, { startDate: start, endDate: end, mealType: type, search: q || undefined, limit: view === "month" ? 2000 : undefined }),
    spread ? listMeals(ctx.db, ctx.userId, { startDate: date < days[0] ? date : days[0], endDate: date > days[6] ? date : days[6] }) : [],
  ]);
  const meals = (spread ? week.filter((m) => m.localDate === date) : filteredMeals).sort(byTime);

  const href = (over: { date?: string; view?: string }) => {
    const p = new URLSearchParams({ date: over.date ?? date, view: over.view ?? view });
    if (type) p.set("type", type);
    if (q) p.set("q", q);
    return `/journal?${p.toString()}`;
  };
  const move = (by: 1 | -1) => (view === "month" ? addLocalMonths(date, by) : addLocalDays(date, by * (view === "week" ? 7 : 1)));
  const unreviewed = unreviewedCount(view === "month" ? meals.filter((m) => m.localDate.startsWith(date.slice(0, 7))) : meals);

  const groups = new Map<string, MealListItem[]>();
  for (const m of meals) {
    const k = m.mealType ?? "other";
    groups.set(k, [...(groups.get(k) ?? []), m]);
  }
  const dayTotals = sumTotals(meals.map((m) => m.totals));
  const ledgerKeys = ctx.enabledNutrients.filter((k) => showCalories || k !== "calories");

  const nav = (
        <nav aria-label="Journal dates" className="flex flex-wrap gap-2">
          {!spread && (
          <Link href={href({ date: move(-1) })} className="btn">
            ← Previous {view}
          </Link>
          )}
          <Link href={href({ date: ctx.today })} className="btn">
            Today
          </Link>
          {!spread && (
          <Link href={href({ date: move(1) })} className="btn">
            Next {view} →
          </Link>
          )}
          <span className="flex gap-1">
            {VIEWS.map((v) => (
              <Link key={v} href={href({ view: v })} className={`chip min-h-10 capitalize ${view === v ? "chip-active" : ""}`} aria-current={view === v ? "page" : undefined}>
                {v}
              </Link>
            ))}
          </span>
        </nav>
  );
  const search = (
        <form method="get" action="/journal" className="space-y-2" role="search">
          <input type="hidden" name="date" value={date} />
          <input type="hidden" name="view" value={view} />
          <div className="flex max-w-xl gap-2">
            <input type="search" name="q" defaultValue={q} placeholder="Search meals or ingredients" aria-label="Search meals or ingredients" className="field" />
            {/* First submit button, so pressing Enter keeps the current type. */}
            <button type="submit" name="type" value={type ?? ""} className="btn">
              Search
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            <button type="submit" name="type" value="" className={`chip min-h-10 ${!type ? "chip-active" : ""}`} aria-pressed={!type}>
              All
            </button>
            {TYPES.map((t) => (
              <button key={t} type="submit" name="type" value={t} className={`chip min-h-10 ${type === t ? "chip-active" : ""}`} aria-pressed={type === t}>
                {MEAL_TYPE_LABEL[t]}
              </button>
            ))}
          </div>
        </form>
  );
  const deletedLink = (
      <Link href="/journal?deleted=1" className="btn btn-ghost btn-sm">
        Deleted recently
      </Link>
  );

  if (spread) {
    return (
      <div className="space-y-8">
        <DaySpread
          ctx={ctx}
          date={date}
          days={days}
          meals={week}
          base="/journal?date="
          below={
            meals.length > 0 && ctx.view.ledger === "on" && (
              <Sheet as="aside" className="space-y-3">
                <Caps>Day ledger · recorded intake (estimates)</Caps>
                <NutrientTable totals={dayTotals} keys={ledgerKeys} referenceSystem={ctx.prefs.reference_system} customTargets={ctx.customTargets} compact />
                <Annotation>“?” means unknown. A percentage beside a value shows how much of the food had data.</Annotation>
              </Sheet>
            )
          }
        >
          {unreviewed > 0 && <p className="text-sm text-mustard">{unreviewed} unreviewed</p>}
        </DaySpread>
        <section aria-label="Find meals" className="space-y-3 border-t-2 border-dashed border-line pt-5">
          {nav}
          {search}
          {deletedLink}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <header className="space-y-3">
        <Heading level={1}>{view === "month" ? formatLocalDate(date, "month") : view === "week" ? `Week of ${formatLocalDate(start, "short")}` : relativeDayLabel(date, ctx.today)}</Heading>
        <p className="font-sans text-sm text-ink-3">
          {view === "month" ? null : view === "week" ? `${formatLocalDate(start, "short")} to ${formatLocalDate(end, "short")}` : formatLocalDate(date)}
          {unreviewed > 0 && <span className={`text-mustard ${view === "month" ? "" : "ml-2"}`}>{unreviewed} unreviewed</span>}
        </p>
        {nav}
        {/* The month should be the first thing seen, so its search goes below it. */}
        {view !== "month" && search}
        {filtered && <Annotation>Filtered view: totals cover only the meals shown.</Annotation>}
      </header>

      {view === "month" ? (
        <MonthGrid weeks={weeks} month={date.slice(0, 7)} meals={meals} today={ctx.today} showCalories={showCalories} filtered={filtered} dayHref={(d) => href({ date: d, view: "day" })} />
      ) : view === "day" ? (
        meals.length === 0 ? (
          <EmptyState title={filtered ? "No matching meals" : "Nothing logged"}>{filtered ? "Try a different search or type." : "This day has no entries, so its intake is unknown."}</EmptyState>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <div className="space-y-4">
              {[...groups.entries()].map(([k, list]) => (
                <section key={k} className="space-y-2">
                  <Heading level={3}>{MEAL_TYPE_LABEL[k]}</Heading>
                  {list.map((m) => (
                    <MealCard key={m.id} meal={m} showCalories={showCalories} showPhoto={ctx.view.photos === "on"} showIngredients={ctx.view.ingredients === "on"} canDelete />
                  ))}
                </section>
              ))}
            </div>
            {ctx.view.ledger === "on" && (
            <Sheet as="aside" className="h-fit space-y-3">
              <Caps>Day ledger · recorded intake (estimates)</Caps>
              <p className="font-sans text-sm tabular">{macroLine(dayTotals, showCalories)}</p>
              <NutrientTable totals={dayTotals} keys={ledgerKeys} referenceSystem={ctx.prefs.reference_system} customTargets={ctx.customTargets} compact />
              <Annotation>“?” means unknown. A percentage beside a value shows how much of the food had data.</Annotation>
            </Sheet>
            )}
          </div>
        )
      ) : (
        <div className="space-y-4">
          {dateRange(start, end).map((d) => {
            const list = meals.filter((m) => m.localDate === d);
            const n = unreviewedCount(list);
            return (
              <Sheet key={d} className="space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Link href={href({ date: d, view: "day" })} className="font-hand text-xl font-semibold">
                    {formatLocalDate(d, "weekday")} <span className="text-ink-3">{formatLocalDate(d, "short")}</span>
                  </Link>
                  {n > 0 && <span className="font-sans text-xs text-mustard">{n} unreviewed</span>}
                </div>
                {list.length === 0 ? (
                  <p className="annotation">{filtered ? "no matching meals" : "nothing logged"}</p>
                ) : (
                  <>
                    <p className="font-sans text-sm text-ink-2 tabular">
                      {filtered ? "Shown: " : "Day total: "}
                      {macroLine(sumTotals(list.map((m) => m.totals)), showCalories)}
                    </p>
                    <div className="grid grid-cols-[minmax(0,1fr)] gap-2 md:grid-cols-2">
                      {list.map((m) => (
                        <MealCard key={m.id} meal={m} showCalories={showCalories} showPhoto={ctx.view.photos === "on"} showIngredients={ctx.view.ingredients === "on"} canDelete />
                      ))}
                    </div>
                  </>
                )}
              </Sheet>
            );
          })}
        </div>
      )}

      {view === "month" && search}
      {deletedLink}
    </div>
  );
}
