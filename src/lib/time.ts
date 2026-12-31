import { TZDate } from "@date-fns/tz";
import { addDays, addMonths, differenceInCalendarDays, endOfMonth, endOfWeek, format, parseISO, startOfMonth, startOfWeek, subDays } from "date-fns";

/** Local calendar helpers. All "local" values are computed in the user's IANA timezone. */

export function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function safeTimeZone(tz: string | null | undefined): string {
  return tz && isValidTimeZone(tz) ? tz : "UTC";
}

/** YYYY-MM-DD for an instant in a timezone. */
export function localDateOf(instant: Date | string, timeZone: string): string {
  const d = typeof instant === "string" ? parseISO(instant) : instant;
  return format(new TZDate(d, safeTimeZone(timeZone)), "yyyy-MM-dd");
}

/** HH:mm:ss for an instant in a timezone. */
export function localTimeOf(instant: Date | string, timeZone: string): string {
  const d = typeof instant === "string" ? parseISO(instant) : instant;
  return format(new TZDate(d, safeTimeZone(timeZone)), "HH:mm:ss");
}

/** Build an instant from a local date (YYYY-MM-DD) and time (HH:mm[:ss]) in a timezone. */
export function instantFromLocal(date: string, time: string, timeZone: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm, ss] = time.split(":").map(Number);
  const tz = new TZDate(y, m - 1, d, hh ?? 0, mm ?? 0, ss ?? 0, safeTimeZone(timeZone));
  return new Date(tz.getTime());
}

export function todayLocal(timeZone: string, now: Date = new Date()): string {
  return localDateOf(now, timeZone);
}

export function addLocalDays(date: string, days: number): string {
  return format(addDays(parseISO(date), days), "yyyy-MM-dd");
}

export function subLocalDays(date: string, days: number): string {
  return format(subDays(parseISO(date), days), "yyyy-MM-dd");
}

export function daysBetween(start: string, end: string): number {
  return differenceInCalendarDays(parseISO(end), parseISO(start));
}

/** Inclusive list of YYYY-MM-DD between two dates. */
export function dateRange(start: string, end: string): string[] {
  const out: string[] = [];
  const n = daysBetween(start, end);
  for (let i = 0; i <= n; i++) out.push(addLocalDays(start, i));
  return out;
}

export function weekStartOf(date: string): string {
  return format(startOfWeek(parseISO(date), { weekStartsOn: 1 }), "yyyy-MM-dd");
}

/** Same day in another month, or that month's last day. */
export function addLocalMonths(date: string, months: number): string {
  return format(addMonths(parseISO(date), months), "yyyy-MM-dd");
}

/** The full weeks, Sunday first, that cover the month `date` is in. */
export function monthWeeks(date: string): string[][] {
  const d = parseISO(date);
  const days = dateRange(format(startOfWeek(startOfMonth(d)), "yyyy-MM-dd"), format(endOfWeek(endOfMonth(d)), "yyyy-MM-dd"));
  return Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));
}

export function formatLocalDate(date: string, style: "long" | "short" | "weekday" | "month" = "long"): string {
  const d = parseISO(date);
  if (style === "short") return format(d, "MMM d");
  if (style === "month") return format(d, "MMMM yyyy");
  if (style === "weekday") return format(d, "EEEE");
  return format(d, "EEEE, MMMM d, yyyy");
}

export function formatLocalTime(instant: Date | string, timeZone: string): string {
  const d = typeof instant === "string" ? parseISO(instant) : instant;
  return format(new TZDate(d, safeTimeZone(timeZone)), "h:mm a");
}

export type MealType = "breakfast" | "lunch" | "dinner" | "snack" | "other";

/** Infer a meal type from local time using configurable boundaries (HH:mm). */
export function inferMealType(localTime: string, boundaries: Record<string, string> = {}): MealType {
  const b = { breakfast: "04:00", lunch: "11:00", dinner: "16:30", snack: "21:00", ...boundaries };
  const minutes = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + (m || 0);
  };
  const t = minutes(localTime);
  if (t >= minutes(b.snack) || t < minutes(b.breakfast)) return "snack";
  if (t >= minutes(b.dinner)) return "dinner";
  if (t >= minutes(b.lunch)) return "lunch";
  return "breakfast";
}

export function isoDateSchemaValid(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(parseISO(s).getTime());
}
