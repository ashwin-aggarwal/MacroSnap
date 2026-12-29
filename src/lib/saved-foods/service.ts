import "server-only";
import { NUTRIENT_KEYS, type NutrientKey } from "@/lib/nutrients/registry";
import { aggregateIngredients, scaleNutrients } from "@/lib/nutrition/math";
import type { IngredientInput, NutrientMap, NutrientSource } from "@/lib/nutrition/types";
import type { Db } from "@/lib/supabase/server";
import type { Database, Json } from "@/lib/supabase/database.types";
import { fetchAll } from "@/lib/supabase/pages";
import { HttpError } from "@/lib/http/errors";
import { parseServingText, scaleServing, servingsFor } from "@/lib/library/amount";
import { canonicalBarcode, isValidBarcode } from "@/lib/library/product";
import { displayName, type FoodDataSource, type LibraryFood } from "@/lib/library/types";
import { createMeal, getMeal } from "@/lib/meals/service";
import { removePhotos, signPhotoUrls } from "@/lib/photos/storage";
import type { Meal } from "@/lib/meals/types";
import type { MealType } from "@/lib/time";

export type SavedFoodRow = Database["public"]["Tables"]["saved_foods"]["Row"];

export interface SavedFood extends LibraryFood {
  kind: SavedFoodRow["kind"];
  servingsPerRecipe: number;
  barcode: string | null;
  isFavorite: boolean;
  dataSource: FoodDataSource;
  sourceDetail: Record<string, unknown>;
  hasLabelPhoto: boolean;
  verifiedAt: string | null;
  notes: string | null;
  sourceMealId: string | null;
  useCount: number;
  lastUsedAt: string | null;
  createdAt: string;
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

const n = (v: number | null) => (v === null ? null : Number(v));

type FullRow = SavedFoodRow & { saved_food_ingredients: Database["public"]["Tables"]["saved_food_ingredients"]["Row"][] };

function toSavedFood(r: FullRow): SavedFood {
  return {
    id: r.id,
    name: r.name,
    brand: r.brand,
    barcode: r.barcode,
    aliases: r.aliases,
    kind: r.kind,
    isStaple: r.is_staple,
    isFavorite: r.is_favorite,
    servingLabel: r.serving_label,
    servingAmount: n(r.serving_amount),
    servingUnit: r.serving_unit,
    servingGrams: n(r.serving_grams),
    servingMl: n(r.serving_ml),
    servingsPerRecipe: Number(r.servings_per_recipe),
    nutrients: parseMap(r.nutrients),
    dataSource: r.data_source as FoodDataSource,
    sourceDetail: (r.source_detail ?? {}) as Record<string, unknown>,
    hasLabelPhoto: r.label_photo_path !== null,
    verified: r.verified_at !== null,
    verifiedAt: r.verified_at,
    version: r.version,
    notes: r.notes,
    sourceMealId: r.source_meal_id,
    useCount: r.use_count,
    lastUsedAt: r.last_used_at,
    createdAt: r.created_at,
    ingredients: [...r.saved_food_ingredients]
      .sort((a, b) => a.position - b.position)
      .map((i) => ({ id: i.id, name: i.name, quantity: n(i.quantity), unit: i.unit, grams: n(i.grams), foodReferenceId: i.food_reference_id, nutrients: parseMap(i.nutrients) })),
  };
}

/** Every saved food, most recently used first. */
export async function listSavedFoods(db: Db, userId: string, limit = 2000): Promise<SavedFood[]> {
  const rows = await fetchAll(
    (from, to) =>
      db
        .from("saved_foods")
        .select("*, saved_food_ingredients(*)")
        .eq("user_id", userId)
        .order("last_used_at", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    limit,
  );
  return rows.map(toSavedFood);
}

export async function getSavedFood(db: Db, userId: string, id: string): Promise<SavedFood | null> {
  const { data } = await db.from("saved_foods").select("*, saved_food_ingredients(*)").eq("user_id", userId).eq("id", id).maybeSingle();
  return data ? toSavedFood(data) : null;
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
  brand?: string | null;
  barcode?: string | null;
  aliases?: string[];
  isStaple?: boolean;
  isFavorite?: boolean;
  servingAmount?: number | null;
  servingUnit?: string | null;
  servingMl?: number | null;
  dataSource?: FoodDataSource;
  sourceDetail?: Record<string, unknown>;
  /** The person has looked at these numbers and confirmed them. */
  verified?: boolean;
  /** A label photo stored by the scan step, kept with the food. */
  photoId?: string | null;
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

const hasAiValue = (map: NutrientMap) => Object.values(map).some((v) => v?.source === "ai");

/** Column values for a food. Refuses to call AI guesses verified. */
function toRow(input: SavedFoodInput) {
  const nutrients = perServingNutrients(input);
  if (input.verified && hasAiValue(nutrients)) throw new HttpError(400, "Some of these numbers are AI estimates. Replace them before marking this food as checked.", "ai_values");
  if (input.barcode && !isValidBarcode(input.barcode)) throw new HttpError(400, "That barcode number has a typo. Check the digits.", "bad_barcode");
  return {
    name: input.name.trim().slice(0, 120),
    kind: input.kind,
    brand: input.brand?.trim().slice(0, 80) || null,
    barcode: input.barcode ? canonicalBarcode(input.barcode) : null,
    aliases: [...new Set((input.aliases ?? []).map((a) => a.trim().slice(0, 80)).filter(Boolean))].slice(0, 10),
    is_staple: input.isStaple ?? false,
    is_favorite: input.isFavorite ?? false,
    serving_label: input.servingLabel.slice(0, 80) || "1 serving",
    serving_grams: input.servingGrams,
    serving_ml: input.servingMl ?? null,
    serving_amount: input.servingAmount ?? null,
    serving_unit: input.servingUnit?.trim().toLowerCase().slice(0, 32) || null,
    servings_per_recipe: input.servingsPerRecipe,
    nutrients: nutrients as unknown as NonNullable<Json>,
    notes: input.notes,
    data_source: input.dataSource ?? (input.kind === "recipe" ? "recipe" : "manual"),
    source_detail: (input.sourceDetail ?? {}) as NonNullable<Json>,
    verified_at: input.verified ? new Date().toISOString() : null,
  };
}

const toIngredientRow = (i: SavedFoodInput["ingredients"][number]) => ({ name: i.name.slice(0, 200), quantity: i.quantity, unit: i.unit, grams: i.grams, food_reference_id: i.foodReferenceId, nutrients: i.nutrients as unknown as NonNullable<Json> });

/** Only a photo from this person's own unfinished scan can be attached. */
async function scanPhotoPath(db: Db, userId: string, photoId: string | null | undefined): Promise<string | null> {
  if (!photoId) return null;
  const { data } = await db.from("meal_photos").select("storage_path").eq("id", photoId).eq("user_id", userId).is("meal_id", null).maybeSingle();
  return data?.storage_path ?? null;
}

/** The food now owns the file, so the daily clean-up of unused uploads must not see it. */
async function claimPhoto(db: Db, userId: string, photoId: string): Promise<void> {
  const { error } = await db.from("meal_photos").delete().eq("id", photoId).eq("user_id", userId).is("meal_id", null);
  if (error) throw new Error(error.message);
}

export async function createSavedFood(db: Db, userId: string, input: SavedFoodInput): Promise<SavedFood> {
  const photo = await scanPhotoPath(db, userId, input.photoId);
  const { data, error } = await db
    .from("saved_foods")
    .insert({ ...toRow(input), user_id: userId, source_meal_id: input.sourceMealId ?? null, label_photo_path: photo })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Could not save food");
  if (input.ingredients.length) {
    const { error: iErr } = await db.from("saved_food_ingredients").insert(input.ingredients.map((i, position) => ({ ...toIngredientRow(i), saved_food_id: data.id, user_id: userId, position })));
    if (iErr) {
      // A recipe without its ingredients would look complete; remove it so saving again starts clean.
      await db.from("saved_foods").delete().eq("id", data.id).eq("user_id", userId);
      throw new Error(iErr.message);
    }
  }
  if (photo && input.photoId) await claimPhoto(db, userId, input.photoId);
  return (await getSavedFood(db, userId, data.id))!;
}

/** Replace a food's profile. The database keeps the previous version; meals already logged are not touched. */
export async function updateSavedFood(db: Db, userId: string, id: string, input: SavedFoodInput): Promise<SavedFood> {
  const { data: before } = await db.from("saved_foods").select("label_photo_path").eq("id", id).eq("user_id", userId).maybeSingle();
  if (!before) throw new HttpError(404, "Saved food not found", "not_found");
  const photo = await scanPhotoPath(db, userId, input.photoId);
  const { error } = await db.rpc("update_saved_food", { p_id: id, p_food: { ...toRow(input), label_photo_path: photo ?? before.label_photo_path }, p_ingredients: input.ingredients.map(toIngredientRow) });
  if (error) throw new Error(error.message);
  if (photo && input.photoId) await claimPhoto(db, userId, input.photoId);
  return (await getSavedFood(db, userId, id))!;
}

/** Star or staple a food without touching its numbers. */
export async function setSavedFoodFlags(db: Db, userId: string, id: string, flags: { isFavorite?: boolean; isStaple?: boolean }): Promise<SavedFood> {
  const patch = { ...(flags.isFavorite !== undefined && { is_favorite: flags.isFavorite }), ...(flags.isStaple !== undefined && { is_staple: flags.isStaple }) };
  if (Object.keys(patch).length) {
    const { error } = await db.from("saved_foods").update(patch).eq("id", id).eq("user_id", userId);
    if (error) throw new Error(error.message);
  }
  const food = await getSavedFood(db, userId, id);
  if (!food) throw new HttpError(404, "Saved food not found", "not_found");
  return food;
}

export interface SavedFoodVersion {
  version: number;
  replacedAt: string;
  name: string;
  servingLabel: string;
  verified: boolean;
  nutrients: NutrientMap;
}

export async function listVersions(db: Db, userId: string, id: string): Promise<SavedFoodVersion[]> {
  const { data, error } = await db.from("saved_food_versions").select("version, replaced_at, snapshot").eq("saved_food_id", id).eq("user_id", userId).order("version", { ascending: false }).limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []).map((v) => {
    const s = v.snapshot as Record<string, unknown>;
    return { version: v.version, replacedAt: v.replaced_at, name: String(s.name ?? ""), servingLabel: String(s.serving_label ?? ""), verified: !!s.verified_at, nutrients: parseMap(s.nutrients) };
  });
}

export async function labelPhotoUrl(db: Db, userId: string, id: string): Promise<string | null> {
  const { data } = await db.from("saved_foods").select("label_photo_path").eq("id", id).eq("user_id", userId).maybeSingle();
  if (!data?.label_photo_path) return null;
  return (await signPhotoUrls(db, [data.label_photo_path])).get(data.label_photo_path) ?? null;
}

export async function deleteSavedFood(db: Db, userId: string, id: string): Promise<void> {
  const [{ data: food }, { data: old }] = await Promise.all([
    db.from("saved_foods").select("label_photo_path").eq("id", id).eq("user_id", userId).maybeSingle(),
    db.from("saved_food_versions").select("snapshot").eq("saved_food_id", id).eq("user_id", userId),
  ]);
  const paths = new Set([food?.label_photo_path, ...(old ?? []).map((v) => (v.snapshot as { label_photo_path?: string | null }).label_photo_path)].filter((p): p is string => !!p));
  const { error } = await db.from("saved_foods").delete().eq("id", id).eq("user_id", userId);
  if (error) throw new Error(error.message);
  await removePhotos(db, [...paths]);
}

/** Count a use of each food (recent foods, one-tap order). */
export async function touchSavedFoods(db: Db, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await db.rpc("touch_saved_foods", { p_ids: [...new Set(ids)] });
  if (error) console.error("[library] use not counted:", error.message);
}

/** An existing meal as an unsaved reusable food. A single food keeps its own serving; several become a recipe. */
export async function mealAsFoodInput(db: Db, userId: string, mealId: string, name?: string, kind?: SavedFoodRow["kind"]): Promise<SavedFoodInput> {
  const meal = await getMeal(db, userId, mealId);
  const eaten = meal.ingredients.filter((i) => i.included);
  const base = { notes: null, servingsPerRecipe: 1, sourceMealId: meal.id, verified: false };
  if (eaten.length === 1) {
    const [i] = eaten;
    const servings = i.quantity && i.unit === "serving" ? i.quantity : 1;
    const printed = i.portionNote?.match(/^Label serving: (.+)$/)?.[1] ?? null;
    const fromLabel = Object.values(i.nutrients).some((v) => v?.source === "label");
    const read = parseServingText(printed);
    return {
      ...base,
      name: name ?? i.name,
      kind: kind ?? "food",
      servingLabel: printed ?? (i.quantity && i.unit && i.unit !== "serving" ? `${i.quantity} ${i.unit}` : "1 serving"),
      servingAmount: printed ? read.servingAmount : i.unit !== "serving" ? i.quantity : null,
      servingUnit: printed ? read.servingUnit : i.unit !== "serving" ? i.unit : null,
      servingMl: read.servingMl,
      servingGrams: i.grams === null ? null : Math.round((i.grams / servings) * 10) / 10,
      nutrients: scaleNutrients(i.nutrients, 1 / servings),
      ingredients: [],
      dataSource: fromLabel ? "label" : "meal",
    };
  }
  const ingredients = eaten.map((i) => ({ name: i.name, quantity: i.quantity === null ? null : i.quantity * meal.portionMultiplier, unit: i.unit, grams: i.grams === null ? null : i.grams * meal.portionMultiplier, foodReferenceId: i.foodReferenceId, nutrients: scaleNutrients(i.nutrients, meal.portionMultiplier) }));
  return { ...base, name: name ?? meal.title, kind: kind ?? "meal", servingLabel: "1 meal", servingGrams: null, ingredients, dataSource: "meal" };
}

/** Log a saved food without any AI call. Its numbers are copied into the meal, so later edits to the food never change it. */
export async function logSavedFood(db: Db, userId: string, food: SavedFood, amount: { quantity: number; unit: string | null }, eatenAt: Date, timezone: string, mealType: MealType | null, boundaries: Record<string, string>): Promise<Meal> {
  const servings = servingsFor(food, amount.quantity, amount.unit ?? "serving");
  if (!servings) throw new HttpError(400, `"${amount.unit}" can't be converted for ${food.name}. Use servings, or add the serving weight or volume to the food.`, "unit");
  const from = { savedFoodId: food.id, savedFoodVersion: food.version, included: true, gramsSource: "user" as const };
  const factor = servings / Math.max(food.servingsPerRecipe, 1);
  const ingredients: IngredientInput[] =
    food.ingredients.length > 0
      ? food.ingredients.map((i) => ({ ...from, name: i.name, quantity: i.quantity === null ? null : i.quantity * factor, unit: i.unit, grams: i.grams === null ? null : i.grams * factor, foodReferenceId: i.foodReferenceId, nutrients: scaleNutrients(i.nutrients, factor) }))
      : [{ ...from, name: displayName(food), quantity: amount.quantity, unit: amount.unit ?? "serving", foodReferenceId: null, ...scaleServing(food, servings) }];
  const inServings = !amount.unit || amount.unit === "serving";
  const label = inServings ? (servings === 1 ? "" : ` ×${servings}`) : `, ${amount.quantity} ${amount.unit}`;
  const meal = await createMeal(db, {
    userId,
    eatenAt,
    timezone,
    title: `${food.name}${label}`,
    mealType,
    userContext: null,
    source: "saved_food",
    status: "saved",
    reviewStatus: "reviewed",
    ingredients,
    estimation: { provider: "saved_food", model: "none", confidence: 1, assumptions: [{ text: `Logged from saved ${food.kind} "${food.name}" (${inServings ? `${servings} ${servings === 1 ? "serving" : "servings"}` : `${amount.quantity} ${amount.unit}`}).`, kind: "other" }] },
    savedFoodId: food.id,
    mealTypeBoundaries: boundaries,
  });
  await touchSavedFoods(db, [food.id]);
  return meal;
}
