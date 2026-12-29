import "server-only";
import { fetchAll } from "@/lib/supabase/pages";
import { NUTRIENTS, NUTRIENT_KEYS, type NutrientKey } from "@/lib/nutrients/registry";
import { aggregateIngredients, parseTotals, scaleTotals } from "@/lib/nutrition/math";
import type { AggregatedTotals, EstimationMeta, IngredientInput, NutrientMap, NutrientSource } from "@/lib/nutrition/types";
import type { ResolvedIngredient } from "@/lib/nutrition/estimate";
import { bundledFoodById } from "@/lib/food-db/bundled";
import { photoPath, removePhotos, signPhotoUrls } from "@/lib/photos/storage";
import type { Db } from "@/lib/supabase/server";
import type { Database, Json } from "@/lib/supabase/database.types";
import { inferMealType, instantFromLocal, localDateOf, localTimeOf, type MealType } from "@/lib/time";
import type { IngredientNutrientRow, IngredientRow, Meal, MealIngredient, MealListItem, MealRow, PhotoRow } from "./types";

type MealInsert = Database["public"]["Tables"]["meals"]["Insert"];

export class MealNotFoundError extends Error {
  constructor() {
    super("Meal not found");
    this.name = "MealNotFoundError";
  }
}

export interface CreateMealInput {
  userId: string;
  eatenAt: Date;
  timezone: string;
  title: string;
  mealType: MealType | null;
  userContext: string | null;
  source: MealRow["source"];
  status: MealRow["status"];
  reviewStatus: MealRow["review_status"];
  ingredients: IngredientInput[];
  estimation: Partial<EstimationMeta> & Record<string, unknown>;
  portionMultiplier?: number;
  photoIds?: string[];
  savedFoodId?: string | null;
  inferenceRecordId?: string | null;
  isDemo?: boolean;
  mealTypeBoundaries?: Record<string, string>;
}

function totalsJson(totals: AggregatedTotals): NonNullable<Json> {
  return totals as unknown as NonNullable<Json>;
}

function computeTotals(ingredients: IngredientInput[], multiplier: number): AggregatedTotals {
  return scaleTotals(aggregateIngredients(ingredients), multiplier);
}

async function insertIngredients(db: Db, userId: string, mealId: string, ingredients: IngredientInput[]): Promise<void> {
  if (ingredients.length === 0) return;
  const rows = ingredients.map((ing, i) => ({
    meal_id: mealId,
    user_id: userId,
    position: i,
    name: ing.name.slice(0, 200),
    quantity: ing.quantity,
    unit: ing.unit,
    grams: ing.grams,
    grams_source: ing.gramsSource,
    food_reference_id: ing.foodReferenceId ?? null,
    match_confidence: ing.matchConfidence ?? null,
    match_candidates: ((ing as Partial<ResolvedIngredient>).matchCandidates ?? []) as unknown as NonNullable<Json>,
    portion_note: ing.portionNote ?? null,
    included: ing.included !== false,
    saved_food_id: ing.savedFoodId ?? null,
    saved_food_version: ing.savedFoodId ? (ing.savedFoodVersion ?? null) : null,
    library_candidates: (ing.libraryCandidates ?? []) as unknown as NonNullable<Json>,
  }));
  const { data: inserted, error } = await db.from("meal_ingredients").insert(rows).select("id, position");
  if (error) throw new Error(`Could not save ingredients: ${error.message}`);
  const nutrientRows: Database["public"]["Tables"]["ingredient_nutrients"]["Insert"][] = [];
  for (const row of inserted ?? []) {
    const ing = ingredients[row.position];
    for (const key of Object.keys(ing.nutrients) as NutrientKey[]) {
      const nv = ing.nutrients[key];
      if (!nv) continue;
      nutrientRows.push({ ingredient_id: row.id, user_id: userId, nutrient_key: key, value: nv.value, unit: NUTRIENTS[key].unit, source: nv.source });
    }
  }
  if (nutrientRows.length) {
    const { error: nErr } = await db.from("ingredient_nutrients").insert(nutrientRows);
    if (nErr) throw new Error(`Could not save nutrient values: ${nErr.message}`);
  }
}

export async function createMeal(db: Db, input: CreateMealInput): Promise<Meal> {
  const localDate = localDateOf(input.eatenAt, input.timezone);
  const localTime = localTimeOf(input.eatenAt, input.timezone);
  const multiplier = input.portionMultiplier ?? 1;
  const row: MealInsert = {
    user_id: input.userId,
    eaten_at: input.eatenAt.toISOString(),
    timezone: input.timezone,
    local_date: localDate,
    local_time: localTime,
    meal_type: input.mealType ?? inferMealType(localTime, input.mealTypeBoundaries),
    title: input.title.slice(0, 120),
    user_context: input.userContext,
    status: input.status,
    review_status: input.reviewStatus,
    source: input.source,
    is_demo: input.isDemo ?? false,
    totals: totalsJson(computeTotals(input.ingredients, multiplier)),
    estimation: input.estimation as NonNullable<Json>,
    portion_multiplier: multiplier,
    saved_food_id: input.savedFoodId ?? null,
    inference_record_id: input.inferenceRecordId ?? null,
  };
  const { data: meal, error } = await db.from("meals").insert(row).select("id").single();
  if (error || !meal) throw new Error(`Could not save meal: ${error?.message}`);
  await insertIngredients(db, input.userId, meal.id, input.ingredients);
  if (input.photoIds?.length) {
    const { error: pErr } = await db.from("meal_photos").update({ meal_id: meal.id }).in("id", input.photoIds).eq("user_id", input.userId);
    if (pErr) throw new Error(`Could not attach photos: ${pErr.message}`);
  }
  return getMeal(db, input.userId, meal.id);
}

function toIngredient(row: IngredientRow & { food_references?: { description: string } | null }, nutrients: IngredientNutrientRow[]): MealIngredient {
  const map: NutrientMap = {};
  for (const n of nutrients) {
    if ((NUTRIENT_KEYS as readonly string[]).includes(n.nutrient_key)) {
      map[n.nutrient_key as NutrientKey] = { value: n.value === null ? null : Number(n.value), source: n.source as NutrientSource };
    }
  }
  const ref = row.food_reference_id ? bundledFoodById(row.food_reference_id) : undefined;
  return {
    id: row.id,
    position: row.position,
    name: row.name,
    quantity: row.quantity === null ? null : Number(row.quantity),
    unit: row.unit,
    grams: row.grams === null ? null : Number(row.grams),
    gramsSource: row.grams_source,
    foodReferenceId: row.food_reference_id,
    foodDescription: ref?.description ?? row.food_references?.description ?? null,
    matchConfidence: row.match_confidence === null ? null : Number(row.match_confidence),
    matchCandidates: Array.isArray(row.match_candidates) ? (row.match_candidates as unknown as MealIngredient["matchCandidates"]) : [],
    portionNote: row.portion_note,
    included: row.included,
    savedFoodId: row.saved_food_id,
    savedFoodVersion: row.saved_food_version,
    libraryCandidates: Array.isArray(row.library_candidates) ? (row.library_candidates as unknown as MealIngredient["libraryCandidates"]) : [],
    nutrients: map,
  };
}

async function toPhotos(db: Db, rows: PhotoRow[]): Promise<Meal["photos"]> {
  const urls = await signPhotoUrls(
    db,
    rows.map((p) => p.storage_path),
  );
  return rows
    .sort((a, b) => a.position - b.position)
    .map((p) => ({ id: p.id, position: p.position, width: p.width, height: p.height, url: urls.get(p.storage_path) ?? null }));
}

function toMeal(row: MealRow, ingredients: MealIngredient[], photos: Meal["photos"]): Meal {
  return {
    id: row.id,
    eatenAt: row.eaten_at,
    timezone: row.timezone,
    localDate: row.local_date,
    localTime: row.local_time,
    mealType: (row.meal_type as MealType | null) ?? null,
    title: row.title,
    userContext: row.user_context,
    notes: row.notes,
    status: row.status,
    reviewStatus: row.review_status,
    source: row.source,
    isDemo: row.is_demo,
    totals: parseTotals(row.totals),
    estimation: (row.estimation ?? {}) as Meal["estimation"],
    portionMultiplier: Number(row.portion_multiplier),
    savedFoodId: row.saved_food_id,
    errorMessage: row.error_message,
    deletedAt: row.deleted_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ingredients,
    photos,
  };
}

export async function getMeal(db: Db, userId: string, mealId: string, opts: { includeDeleted?: boolean } = {}): Promise<Meal> {
  const { data: row } = await db.from("meals").select("*").eq("id", mealId).eq("user_id", userId).maybeSingle();
  if (!row || (row.deleted_at && !opts.includeDeleted)) throw new MealNotFoundError();
  const [{ data: ings }, { data: photos }] = await Promise.all([
    db.from("meal_ingredients").select("*, food_references(description)").eq("meal_id", mealId).order("position"),
    db.from("meal_photos").select("*").eq("meal_id", mealId).order("position"),
  ]);
  const ingredientIds = (ings ?? []).map((i) => i.id);
  const { data: nutrients } = ingredientIds.length
    ? await db.from("ingredient_nutrients").select("*").in("ingredient_id", ingredientIds)
    : { data: [] as IngredientNutrientRow[] };
  const byIng = new Map<string, IngredientNutrientRow[]>();
  for (const n of nutrients ?? []) byIng.set(n.ingredient_id, [...(byIng.get(n.ingredient_id) ?? []), n]);
  return toMeal(
    row,
    (ings ?? []).map((i) => toIngredient(i, byIng.get(i.id) ?? [])),
    await toPhotos(db, photos ?? []),
  );
}

export interface ListMealsOptions {
  startDate?: string;
  endDate?: string;
  mealType?: MealType;
  search?: string;
  limit?: number;
  includeDemo?: boolean;
}

export async function listMeals(db: Db, userId: string, opts: ListMealsOptions = {}): Promise<MealListItem[]> {
  let ingredientHits: string[] = [];
  // Only letters, digits, spaces, hyphens and apostrophes reach the filter expression.
  const term = opts.search?.replace(/[^\p{L}\p{N}\s'-]/gu, "").trim();
  if (term) {
    const { data: hits } = await db.from("meal_ingredients").select("meal_id").eq("user_id", userId).ilike("name", `%${term}%`).order("created_at", { ascending: false }).limit(100);
    ingredientHits = [...new Set((hits ?? []).map((h) => h.meal_id))];
  }
  const rows = await fetchAll((from, to) => {
    let q = db.from("meals").select("*, meal_photos(*), meal_ingredients(name, position, included)").eq("user_id", userId).is("deleted_at", null);
    if (opts.startDate) q = q.gte("local_date", opts.startDate);
    if (opts.endDate) q = q.lte("local_date", opts.endDate);
    if (opts.mealType) q = q.eq("meal_type", opts.mealType);
    if (term) q = ingredientHits.length ? q.or(`title.ilike."%${term}%",id.in.(${ingredientHits.join(",")})`) : q.ilike("title", `%${term}%`);
    return q.order("eaten_at", { ascending: false }).order("id").range(from, to);
  }, opts.limit ?? 500);
  if (rows.length === 0) return [];
  const byPosition = (a: { position: number }, b: { position: number }) => a.position - b.position;
  const firstPhoto = new Map<string, PhotoRow>();
  const names = new Map<string, string[]>();
  for (const r of rows) {
    const photo = [...r.meal_photos].sort(byPosition)[0];
    if (photo) firstPhoto.set(r.id, photo);
    names.set(r.id, [...r.meal_ingredients].sort(byPosition).filter((i) => i.included).map((i) => i.name));
  }
  const urls = await signPhotoUrls(db, [...firstPhoto.values()].map((p) => p.storage_path));
  return rows.map((r) => {
    const p = firstPhoto.get(r.id);
    return {
      id: r.id,
      eatenAt: r.eaten_at,
      localDate: r.local_date,
      localTime: r.local_time,
      mealType: (r.meal_type as MealType | null) ?? null,
      title: r.title,
      status: r.status,
      reviewStatus: r.review_status,
      source: r.source,
      isDemo: r.is_demo,
      totals: parseTotals(r.totals),
      portionMultiplier: Number(r.portion_multiplier),
      photo: p ? { id: p.id, position: p.position, width: p.width, height: p.height, url: urls.get(p.storage_path) ?? null } : null,
      ingredientNames: names.get(r.id) ?? [],
    };
  });
}

/** Recompute and store totals from the stored ingredients. */
export async function recomputeTotals(db: Db, userId: string, mealId: string): Promise<Meal> {
  const meal = await getMeal(db, userId, mealId, { includeDeleted: true });
  const totals = computeTotals(meal.ingredients, meal.portionMultiplier);
  await db.from("meals").update({ totals: totalsJson(totals) }).eq("id", mealId).eq("user_id", userId);
  return { ...meal, totals };
}

/** Replace the ingredient list (manual edits and AI corrections both land here). */
export async function replaceIngredients(db: Db, userId: string, mealId: string, ingredients: IngredientInput[]): Promise<Meal> {
  await getMeal(db, userId, mealId, { includeDeleted: true });
  const { error } = await db.from("meal_ingredients").delete().eq("meal_id", mealId).eq("user_id", userId);
  if (error) throw new Error(error.message);
  await insertIngredients(db, userId, mealId, ingredients);
  return recomputeTotals(db, userId, mealId);
}

export interface UpdateMealFields {
  title?: string;
  notes?: string | null;
  mealType?: MealType | null;
  reviewStatus?: MealRow["review_status"];
  status?: MealRow["status"];
  portionMultiplier?: number;
  localDate?: string;
  localTime?: string;
  timezone?: string;
  estimation?: Record<string, unknown>;
  errorMessage?: string | null;
}

export async function updateMeal(db: Db, userId: string, mealId: string, fields: UpdateMealFields): Promise<Meal> {
  const current = await getMeal(db, userId, mealId, { includeDeleted: true });
  const patch: Database["public"]["Tables"]["meals"]["Update"] = {};
  if (fields.title !== undefined) patch.title = fields.title.slice(0, 120);
  if (fields.notes !== undefined) patch.notes = fields.notes;
  if (fields.mealType !== undefined) patch.meal_type = fields.mealType;
  if (fields.reviewStatus !== undefined) patch.review_status = fields.reviewStatus;
  if (fields.status !== undefined) patch.status = fields.status;
  if (fields.errorMessage !== undefined) patch.error_message = fields.errorMessage;
  if (fields.estimation !== undefined) patch.estimation = { ...current.estimation, ...fields.estimation } as NonNullable<Json>;
  if (fields.portionMultiplier !== undefined && fields.portionMultiplier > 0) patch.portion_multiplier = fields.portionMultiplier;
  if (fields.localDate !== undefined || fields.localTime !== undefined || fields.timezone !== undefined) {
    const tz = fields.timezone ?? current.timezone;
    const date = fields.localDate ?? current.localDate;
    const time = fields.localTime ?? current.localTime;
    const instant = instantFromLocal(date, time, tz);
    patch.eaten_at = instant.toISOString();
    patch.timezone = tz;
    patch.local_date = localDateOf(instant, tz);
    patch.local_time = localTimeOf(instant, tz);
  }
  if (patch.portion_multiplier !== undefined) {
    patch.totals = totalsJson(computeTotals(current.ingredients, Number(patch.portion_multiplier)));
  }
  const { error } = await db.from("meals").update(patch).eq("id", mealId).eq("user_id", userId);
  if (error) throw new Error(error.message);
  return getMeal(db, userId, mealId, { includeDeleted: true });
}

/** Soft delete: the meal stays recoverable for undo until the daily cleanup purges it. */
export async function softDeleteMeal(db: Db, userId: string, mealId: string): Promise<void> {
  const { error } = await db.from("meals").update({ deleted_at: new Date().toISOString() }).eq("id", mealId).eq("user_id", userId);
  if (error) throw new Error(error.message);
}

export async function restoreMeal(db: Db, userId: string, mealId: string): Promise<Meal> {
  const { error } = await db.from("meals").update({ deleted_at: null }).eq("id", mealId).eq("user_id", userId);
  if (error) throw new Error(error.message);
  return getMeal(db, userId, mealId);
}

/** Permanently delete a meal and its photos. */
export async function hardDeleteMeal(db: Db, userId: string, mealId: string): Promise<void> {
  const { data: photos } = await db.from("meal_photos").select("storage_path").eq("meal_id", mealId).eq("user_id", userId);
  await removePhotos(
    db,
    (photos ?? []).map((p) => p.storage_path),
  );
  const { error } = await db.from("meals").delete().eq("id", mealId).eq("user_id", userId);
  if (error) throw new Error(error.message);
}

/** Duplicate a meal (ingredients and nutrients) onto a new timestamp. Photos are not copied. */
export async function duplicateMeal(db: Db, userId: string, mealId: string, eatenAt: Date, timezone: string): Promise<Meal> {
  const src = await getMeal(db, userId, mealId);
  return createMeal(db, {
    userId,
    eatenAt,
    timezone,
    title: src.title,
    mealType: null,
    userContext: src.userContext,
    source: "manual",
    status: "saved",
    reviewStatus: src.reviewStatus,
    ingredients: src.ingredients.map((i) => ({
      name: i.name,
      quantity: i.quantity,
      unit: i.unit,
      grams: i.grams,
      gramsSource: i.gramsSource,
      foodReferenceId: i.foodReferenceId,
      matchConfidence: i.matchConfidence,
      portionNote: i.portionNote,
      included: i.included,
      nutrients: i.nutrients,
      matchCandidates: i.matchCandidates,
      savedFoodId: i.savedFoodId,
      savedFoodVersion: i.savedFoodVersion,
      libraryCandidates: i.libraryCandidates,
    })),
    estimation: { ...src.estimation, duplicatedFrom: src.id },
    portionMultiplier: src.portionMultiplier,
  });
}

export async function removePhotoFromMeal(db: Db, userId: string, mealId: string, photoId: string): Promise<void> {
  const { data: photo } = await db.from("meal_photos").select("storage_path").eq("id", photoId).eq("meal_id", mealId).eq("user_id", userId).maybeSingle();
  if (!photo) return;
  await removePhotos(db, [photo.storage_path]);
  await db.from("meal_photos").delete().eq("id", photoId).eq("user_id", userId);
}

export { photoPath };
