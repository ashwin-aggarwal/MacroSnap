import { formatNutrientValue, type NutrientKey } from "@/lib/nutrients/registry";
import type { AggregatedTotals, NutrientSource } from "@/lib/nutrition/types";

export function fmtNutrient(key: NutrientKey, value: number | null | undefined, withUnit = true): string {
  if (value === null || value === undefined) return "?";
  return formatNutrientValue(key, value, withUnit);
}

export function fmtKcal(value: number | null | undefined): string {
  return value === null || value === undefined ? "? kcal" : `${Math.round(value)} kcal`;
}

export const SOURCE_LABEL: Record<NutrientSource, string> = {
  user: "entered by you",
  label: "from a nutrition label",
  database: "food database",
  ai: "AI estimate",
  unknown: "unknown",
};

export const SOURCE_SHORT: Record<NutrientSource, string> = { user: "you", label: "label", database: "database", ai: "AI", unknown: "?" };

export function coverageLabel(totals: AggregatedTotals, key: NutrientKey): string {
  const t = totals[key];
  if (!t || t.value === null) return "unknown";
  if (t.coverage >= 0.95) return "";
  return `~${Math.round(t.coverage * 100)}% of food covered`;
}

export function macroLine(totals: AggregatedTotals, showCalories = true): string {
  const parts: string[] = [];
  if (showCalories) parts.push(fmtKcal(totals.calories?.value));
  parts.push(`P ${fmtNutrient("protein", totals.protein?.value)}`);
  parts.push(`C ${fmtNutrient("carbs", totals.carbs?.value)}`);
  parts.push(`F ${fmtNutrient("fat", totals.fat?.value)}`);
  return parts.join(" · ");
}

export const MEAL_TYPE_LABEL: Record<string, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack", other: "Other" };

export function relativeDayLabel(localDate: string, today: string): string {
  if (localDate === today) return "Today";
  const d = new Date(`${localDate}T12:00:00Z`);
  const t = new Date(`${today}T12:00:00Z`);
  const diff = Math.round((t.getTime() - d.getTime()) / 86400000);
  if (diff === 1) return "Yesterday";
  if (diff > 1 && diff < 7) return d.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: d.getUTCFullYear() === t.getUTCFullYear() ? undefined : "numeric", timeZone: "UTC" });
}

export function fmtTime12(localTime: string): string {
  const [h, m] = localTime.split(":").map(Number);
  const ampm = h >= 12 ? "pm" : "am";
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m).padStart(2, "0")} ${ampm}`;
}
