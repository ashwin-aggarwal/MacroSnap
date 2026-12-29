import type { Metadata } from "next";
import Link from "next/link";
import { buildWidgetData } from "@/components/dashboard/build-data";
import { DashboardClient } from "@/components/dashboard/dashboard-client";
import type { SummaryData, WidgetData } from "@/components/dashboard/widget-data";
import { Annotation, Heading } from "@/components/ui/primitives";
import { loadSlice } from "@/lib/analytics/loader";
import { getLayout } from "@/lib/dashboard/repo";
import { listMeals } from "@/lib/meals/service";
import { listSavedFoods } from "@/lib/saved-foods/service";
import { getSummary, type SummaryKind } from "@/lib/summaries/service";
import { formatLocalDate, localTimeOf, subLocalDays } from "@/lib/time";
import { requireUser, type UserContext } from "@/lib/user/context";

export const metadata: Metadata = { title: "Dashboard" };

async function loadSummary(ctx: UserContext, kind: SummaryKind): Promise<SummaryData> {
  const mode = ctx.prefs.summary_mode === "cloud" && ctx.prefs.cloud_summaries_opt_in ? "cloud" : ctx.prefs.summary_mode === "local" ? "local" : "deterministic";
  try {
    const s = await getSummary(ctx.db, ctx.admin, {
      userId: ctx.userId,
      kind,
      date: ctx.today,
      today: ctx.today,
      mode,
      options: { referenceSystem: ctx.prefs.reference_system, customTargets: ctx.customTargets, enabledNutrients: ctx.enabledNutrients, showCalories: ctx.prefs.show_calories },
      timeZone: ctx.timeZone,
      dataRevision: ctx.profile.data_revision,
    });
    return { text: s.text, mode: s.mode, provider: s.provider, model: s.model, cached: s.cached, fallbackReason: s.fallbackReason, requestedMode: ctx.prefs.summary_mode };
  } catch (err) {
    console.error(`Dashboard ${kind} summary failed`, err);
    return { text: null, mode, provider: "", model: "", cached: false, fallbackReason: null };
  }
}

function greetingFor(timeZone: string): string {
  const hour = Number(localTimeOf(new Date(), timeZone).slice(0, 2));
  return hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

export default async function DashboardPage() {
  const ctx = await requireUser();
  const layout = await getLayout(ctx.db, ctx.userId);
  const visible = (type: string) => layout.widgets.some((w) => w.type === type && !w.hidden);

  // Custom comparisons may reach further back than the usual 90 days, up to two years.
  const oldest = subLocalDays(ctx.today, 730);
  const sliceStart = layout.widgets
    .flatMap((w) => (w.config.periodA && w.config.periodB ? [w.config.periodA.start, w.config.periodB.start] : []))
    .reduce((min, d) => (d < min ? (d < oldest ? oldest : d) : min), subLocalDays(ctx.today, 89));

  const [slice, meals, savedFoods, daily, weekly, monthly] = await Promise.all([
    loadSlice(ctx.db, ctx.userId, sliceStart, ctx.today),
    listMeals(ctx.db, ctx.userId, { endDate: ctx.today, limit: 60 }),
    layout.widgets.some((w) => w.type === "saved_meals") ? listSavedFoods(ctx.db, ctx.userId) : Promise.resolve([]),
    visible("daily_summary") ? loadSummary(ctx, "daily") : Promise.resolve(null),
    visible("weekly_summary") ? loadSummary(ctx, "weekly") : Promise.resolve(null),
    visible("monthly_summary") ? loadSummary(ctx, "monthly") : Promise.resolve(null),
  ]);

  const widgetsData: Record<string, WidgetData> = {};
  for (const w of layout.widgets) {
    // Hidden summaries are not generated; the widget asks for a save after it is shown again.
    if ((w.type === "daily_summary" && !daily) || (w.type === "weekly_summary" && !weekly) || (w.type === "monthly_summary" && !monthly)) continue;
    widgetsData[w.id] = buildWidgetData(w, { ctx, slice, meals, savedFoods, daily, weekly, monthly });
  }

  const unreviewed = meals.filter((m) => m.localDate === ctx.today && m.status === "saved" && m.reviewStatus === "unreviewed");
  const name = ctx.profile.display_name;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Heading level={1}>
            {greetingFor(ctx.timeZone)}
            {name ? `, ${name}` : ""}
          </Heading>
          <Annotation className="mt-1">{formatLocalDate(ctx.today)}</Annotation>
        </div>
      </header>
      {unreviewed.length > 0 && (
        <p className="sheet-2 px-3 py-2 font-sans text-sm">
          {unreviewed.length} unreviewed meal{unreviewed.length === 1 ? "" : "s"} today. The estimates have not been checked.{" "}
          <Link href={unreviewed.length === 1 ? `/meals/${unreviewed[0].id}` : "/journal"} className="underline">
            Review
          </Link>
        </p>
      )}
      {slice.meals.some((m) => m.isDemo) && <p className="font-sans text-xs text-ink-3">Some figures on this page include demo data.</p>}
      <DashboardClient
        key={layout.widgets.map((w) => w.id).join()}
        layout={{ preset: layout.preset, widgets: layout.widgets }}
        widgetsData={widgetsData}
        showCalories={ctx.prefs.show_calories}
      />
    </div>
  );
}
