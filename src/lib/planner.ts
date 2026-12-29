import { dateRange, daysBetween, subLocalDays } from "@/lib/time";

export const PLANNER_METRICS = ["calories", "protein", "carbs", "fat"] as const;
export type PlannerMetric = (typeof PLANNER_METRICS)[number];

/** One meal as the week grid needs it. null means unknown, never zero. */
export interface PlannerMeal {
  id: string;
  date: string;
  hour: number;
  title: string;
  values: Record<PlannerMetric, number | null>;
}

/** "19:15:00" is 19.25. */
export function hourOf(localTime: string): number {
  const [h, m] = localTime.split(":").map(Number);
  return h + (m || 0) / 60;
}

/** The seven days shown beside `date`: the last seven, or an earlier block of seven. Moving within a block keeps it still. */
export function plannerDays(date: string, today: string): string[] {
  const end = subLocalDays(today, Math.max(0, Math.floor(daysBetween(date, today) / 7)) * 7);
  return dateRange(subLocalDays(end, 6), end);
}

/** Waking hours, widened to the whole day when something was eaten outside them. */
export function hourSpan(hours: number[]): { from: number; to: number } {
  return { from: hours.some((h) => h < 6) ? 0 : 6, to: hours.some((h) => h > 22) ? 24 : 22 };
}

/** Space between two timeline entries: longer waits look longer, within reason. */
export function gapHeight(hours: number): number {
  return Math.round(Math.min(96, Math.max(28, hours * 13)));
}

/** Circle area, not width, follows the amount, so twice the food looks like twice the food. */
export function dotRadius(value: number, max: number): number {
  return max > 0 ? 6 + Math.sqrt(Math.max(0, value) / max) * 24 : 6;
}

/** Known values added up. null when nothing is known; `partial` when something is missing. */
export function sumKnown(values: (number | null)[]): { total: number | null; partial: boolean } {
  const known = values.filter((v): v is number => v !== null);
  return { total: known.length ? known.reduce((a, b) => a + b, 0) : null, partial: known.length > 0 && known.length < values.length };
}
