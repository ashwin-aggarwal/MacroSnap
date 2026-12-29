import "server-only";
import { NUTRIENT_KEYS, type NutrientKey } from "@/lib/nutrients/registry";
import { aggregateIngredients, scaleNutrients } from "@/lib/nutrition/math";
import type { IngredientInput, NutrientMap, NutrientSource } from "@/lib/nutrition/types";
import type { Db } from "@/lib/supabase/server";
import type { Database, Json } from "@/lib/supabase/database.types";
import { createMeal, getMeal } from "@/lib/meals/service";
import type { Meal } from "@/lib/meals/types";
import type { MealType } from "@/lib/time";

export type SavedFoodRow = Database["public"]["Tables"]["saved_foods"]["Row"];

export interface SavedFood {
  id: string;
  name: string;
  kind: SavedFoodRow["kind"];
  servingLabel: string;
  servingGrams: number | null;
  servingsPerRecipe: number;
  /** Nutrients for one serving. */
  nutrients: NutrientMap;
  notes: string | null;
  sourceMealId: string | null;
  useCount: number;
  lastUsedAt: string | null;
  ingredients: { id: string; name: string; quantity: number | null; unit: string | null; grams: number | null; foodReferenceId: string | null; nutrients: NutrientMap }[];
}

function parseMap(raw: unknown): NutrientMap {
  const out: NutrientMap = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!(NUTRIENT_KEYS as readonly string[]).includes(k) || !v || typeof v !== "object") continue;
    const o = v as { value?: unknown; source?: unknown };
    out[k as NutrientKey] = { value: typeof o.value === "number" ? o.value : null, source: (typeof o.source === "string" ? o.source : "unknown") as NutrientSource };
  }
  return out;
}

export async function listSavedFoods(db: Db, userId: string, limit = 100): Promise<SavedFood[]> {
  const { data: rows } = await db.from("saved_foods").select("*").eq("user_id", userId).order("last_used_at", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false }).limit(limit);
  const ids = (rows ?? []).map((r) => r.id);
  const { data: ings } = ids.length ? await db.from("saved_food_ingredients").select("*").in("saved_food_id", ids).order("position") : { data: [] };
  const byFood = new Map<string, NonNullable<typeof ings>>();
  for (const i of ings ?? []) byFood.set(i.saved_food_id, [...(byFood.get(i.saved_food_id) ?? []), i]);
  return (rows ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    kind: r.kind,
    servingLabel: r.serving_label,
    servingGrams: r.serving_grams === null ? null : Number(r.serving_grams),
    servingsPerRecipe: Number(r.servings_per_recipe),
    nutrients: parseMap(r.nutrients),
    notes: r.notes,
    sourceMealId: r.source_meal_id,
    useCount: r.use_count,
    lastUsedAt: r.last_used_at,
    ingredients: (byFood.get(r.id) ?? []).map((i) => ({ id: i.id, name: i.name, quantity: i.quantity === null ? null : Number(i.quantity), unit: i.unit, grams: i.grams === null ? null : Number(i.grams), foodReferenceId: i.food_reference_id, nutrients: parseMap(i.nutrients) })),
  }));
}

export async function getSavedFood(db: Db, userId: string, id: string): Promise<SavedFood | null> {
  const all = await listSavedFoods(db, userId, 500);
  return all.find((f) => f.id === id) ?? null;
}

export interface SavedFoodInput {
  name: string;
  kind: SavedFoodRow["kind"];
  servingLabel: string;
  servingGrams: number | null;
  servingsPerRecipe: number;
  notes: string | null;
  ingredients: { name: string; quantity: number | null; unit: string | null; grams: number | null; foodReferenceId: string | null; nutrients: NutrientMap }[];
  /** Explicit per-serving nutrients (used when there are no ingredients, e.g. a restaurant order). */
  nutrients?: NutrientMap;
  sourceMealId?: string | null;
}

/** Per-serving nutrients: sum of ingredients divided by servings, or the explicit map. */
export function perServingNutrients(input: SavedFoodInput): NutrientMap {
  if (input.ingredients.length === 0) return input.nutrients ?? {};
  const totals = aggregateIngredients(input.ingredients.map((i) => ({ ...i, gramsSource: "user" as const, included: true })));
  const map: NutrientMap = {};
  for (const key of Object.keys(totals) as NutrientKey[]) {
    const t = totals[key];
    if (t && t.value !== null) map[key] = { value: t.value, source: t.source };
  }
  return scaleNutrients(map, 1 / Math.max(input.servingsPerRecipe, 1));
}

export async function createSavedFood(db: Db, userId: string, input: SavedFoodInput): Promise<SavedFood> {
  const { data, error } = await db
    .from("saved_foods")
    .insert({
      user_id: userId,
      name: input.name.slice(0, 120),
      kind: input.kind,
      serving_label: input.servingLabel.slice(0, 80) || "1 serving",
      serving_grams: input.servingGrams,
      servings_per_recipe: input.servingsPerRecipe,
      nutrients: perServingNutrients(input) as unknown as NonNullable<Json>,
      notes: input.notes,
      source_meal_id: input.sourceMealId ?? null,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Could not save food");
  if (input.ingredients.length) {
    const { error: iErr } = await db.from("saved_food_ingredients").insert(
      input.ingredients.map((i, idx) => ({ saved_food_id: data.id, user_id: userId, position: idx, name: i.name.slice(0, 200), quantity: i.quantity, unit: i.unit, grams: i.grams, food_reference_id: i.foodReferenceId, nutrients: i.nutrients as unknown as NonNullable<Json> })),
    );
    if (iErr) throw new Error(iErr.message);
  }
  return (await getSavedFood(db, userId, data.id))!;
}

export async function updateSavedFood(db: Db, userId: string, id: string, input: SavedFoodInput): Promise<SavedFood> {
  const { error } = await db
    .from("saved_foods")
    .update({
      name: input.name.slice(0, 120),
      kind: input.kind,
      serving_label: input.servingLabel.slice(0, 80) || "1 serving",
      serving_grams: input.servingGrams,
      servings_per_recipe: input.servingsPerRecipe,
      nutrients: perServingNutrients(input) as unknown as NonNullable<Json>,
      notes: input.notes,
    })
    .eq("id", id)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  await db.from("saved_food_ingredients").delete().eq("saved_food_id", id).eq("user_id", userId);
  if (input.ingredients.length) {
    const { error: iErr } = await db.from("saved_food_ingredients").insert(
      input.ingredients.map((i, idx) => ({ saved_food_id: id, user_id: userId, position: idx, name: i.name.slice(0, 200), quantity: i.quantity, unit: i.unit, grams: i.grams, food_reference_id: i.foodReferenceId, nutrients: i.nutrients as unknown as NonNullable<Json> })),
    );
    if (iErr) throw new Error(iErr.message);
  }
  return (await getSavedFood(db, userId, id))!;
}

export async function deleteSavedFood(db: Db, userId: string, id: string): Promise<void> {
  const { error } = await db.from("saved_foods").delete().eq("id", id).eq("user_id", userId);
  if (error) throw new Error(error.message);
}

/** Save an existing meal as a reusable food (recipe-style, keeps its ingredients). */
export async function saveMealAsFood(db: Db, userId: string, mealId: string, name?: string, kind: SavedFoodRow["kind"] = "meal"): Promise<SavedFood> {
  const meal = await getMeal(db, userId, mealId);
  const ingredients = meal.ingredients.filter((i) => i.included).map((i) => ({ name: i.name, quantity: i.quantity, unit: i.unit, grams: i.grams, foodReferenceId: i.foodReferenceId, nutrients: scaleNutrients(i.nutrients, meal.portionMultiplier) }));
  return createSavedFood(db, userId, { name: name ?? meal.title, kind, servingLabel: "1 meal", servingGrams: null, servingsPerRecipe: 1, notes: null, ingredients, sourceMealId: meal.id });
}

/** Log a saved food without any AI call. Verified nutrition is reused and scaled. */
export async function logSavedFood(db: Db, userId: string, food: SavedFood, servings: number, eatenAt: Date, timezone: string, mealType: MealType | null, boundaries: Record<string, string>): Promise<Meal> {
  const factor = servings / Math.max(food.servingsPerRecipe, 1);
  const ingredients: IngredientInput[] =
    food.ingredients.length > 0
      ? food.ingredients.map((i) => ({ name: i.name, quantity: i.quantity === null ? null : i.quantity * factor, unit: i.unit, grams: i.grams === null ? null : i.grams * factor, gramsSource: "user" as const, foodReferenceId: i.foodReferenceId, included: true, nutrients: scaleNutrients(i.nutrients, factor) }))
      : [{ name: food.name, quantity: servings, unit: food.servingLabel, grams: food.servingGrams === null ? null : food.servingGrams * servings, gramsSource: "user" as const, foodReferenceId: null, included: true, nutrients: scaleNutrients(food.nutrients, servings) }];
  const meal = await createMeal(db, {
    userId,
    eatenAt,
    timezone,
    title: servings === 1 ? food.name : `${food.name} ×${servings}`,
    mealType,
    userContext: null,
    source: "saved_food",
    status: "saved",
    reviewStatus: "reviewed",
    ingredients,
    estimation: { provider: "saved_food", model: "none", confidence: 1, assumptions: [{ text: `Logged from saved ${food.kind} "${food.name}" (${servings} ${servings === 1 ? "serving" : "servings"}).`, kind: "other" }] },
    savedFoodId: food.id,
    mealTypeBoundaries: boundaries,
  });
  await db.from("saved_foods").update({ use_count: food.useCount + 1, last_used_at: new Date().toISOString() }).eq("id", food.id).eq("user_id", userId);
  return meal;
}
