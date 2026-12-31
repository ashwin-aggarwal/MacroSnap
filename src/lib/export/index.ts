import "server-only";
import { NUTRIENT_LIST, type NutrientKey } from "@/lib/nutrients/registry";
import { getMeal, listMeals } from "@/lib/meals/service";
import type { NutritionDocument } from "@/lib/documents/types";
import type { Meal } from "@/lib/meals/types";
import type { SavedFood } from "@/lib/saved-foods/service";
import type { Db } from "@/lib/supabase/server";

export async function loadMealsForExport(db: Db, userId: string, start: string, end: string): Promise<Meal[]> {
  const items = await listMeals(db, userId, { startDate: start, endDate: end, limit: 20_000 });
  const out: Meal[] = [];
  for (let i = 0; i < items.length; i += 10) out.push(...(await Promise.all(items.slice(i, i + 10).map((item) => getMeal(db, userId, item.id)))));
  return out;
}

export function toJsonExport(meals: Meal[], meta: { exportedAt: string; range: { start: string; end: string }; timeZone: string }, savedFoods: SavedFood[] = [], documents: NutritionDocument[] = []) {
  return {
    app: "MacroSnap",
    exportedAt: meta.exportedAt,
    timeZone: meta.timeZone,
    range: meta.range,
    nutrients: NUTRIENT_LIST.map((n) => ({ key: n.key, name: n.name, unit: n.unitNote ? `${n.unit} ${n.unitNote}` : n.unit })),
    savedFoods: savedFoods,
    documents,
    meals: meals.map((m) => ({
      id: m.id,
      eatenAt: m.eatenAt,
      localDate: m.localDate,
      localTime: m.localTime,
      timezone: m.timezone,
      mealType: m.mealType,
      title: m.title,
      userNote: m.userContext,
      notes: m.notes,
      source: m.source,
      reviewStatus: m.reviewStatus,
      isDemo: m.isDemo,
      portionMultiplier: m.portionMultiplier,
      estimation: { provider: m.estimation.provider, model: m.estimation.model, isMock: m.estimation.isMock, confidence: m.estimation.confidence, assumptions: m.estimation.assumptions },
      totals: m.totals,
      ingredients: m.ingredients.map((i) => ({ name: i.name, quantity: i.quantity, unit: i.unit, grams: i.grams, gramsSource: i.gramsSource, foodReferenceId: i.foodReferenceId, foodDescription: i.foodDescription, matchConfidence: i.matchConfidence, savedFoodId: i.savedFoodId, savedFoodVersion: i.savedFoodVersion, included: i.included, nutrients: i.nutrients })),
      photos: m.photos.map((p) => ({ id: p.id, width: p.width, height: p.height })),
    })),
  };
}

function csvCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Two CSV tables: meals (one row each) and ingredients (one row each). */
export function toCsvExport(meals: Meal[]): { meals: string; ingredients: string } {
  const keys = NUTRIENT_LIST.map((n) => n.key as NutrientKey);
  const mealHeader = ["meal_id", "local_date", "local_time", "timezone", "meal_type", "title", "user_note", "source", "review_status", "is_demo", "portion_multiplier", "provider", "model", "confidence", "assumptions", ...keys.flatMap((k) => [k, `${k}_coverage`, `${k}_source`])];
  const mealRows = meals.map((m) => [
    m.id,
    m.localDate,
    m.localTime,
    m.timezone,
    m.mealType,
    m.title,
    m.userContext,
    m.source,
    m.reviewStatus,
    m.isDemo,
    m.portionMultiplier,
    m.estimation.provider,
    m.estimation.model,
    m.estimation.confidence,
    (m.estimation.assumptions ?? []).map((a) => (typeof a === "string" ? a : a.text)).join(" | "),
    ...keys.flatMap((k) => {
      const t = m.totals[k];
      return [t?.value ?? "", t ? Math.round(t.coverage * 100) / 100 : "", t?.source ?? ""];
    }),
  ]);
  const ingHeader = ["meal_id", "local_date", "title", "ingredient", "quantity", "unit", "grams", "grams_source", "food_reference_id", "food_description", "match_confidence", "included", ...keys.flatMap((k) => [k, `${k}_source`])];
  const ingRows = meals.flatMap((m) =>
    m.ingredients.map((i) => [m.id, m.localDate, m.title, i.name, i.quantity, i.unit, i.grams, i.gramsSource, i.foodReferenceId, i.foodDescription, i.matchConfidence, i.included, ...keys.flatMap((k) => [i.nutrients[k]?.value ?? "", i.nutrients[k]?.source ?? ""])]),
  );
  const render = (header: string[], rows: unknown[][]) => [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
  return { meals: render(mealHeader, mealRows), ingredients: render(ingHeader, ingRows) };
}
