import "server-only";
import { randomUUID } from "node:crypto";
import { simpleProviderFor, visionProviderFor } from "@/lib/ai/credentials";
import { CORRECTION_PROMPT_VERSION, CORRECTION_SYSTEM_PROMPT, LABEL_PROMPT_VERSION, LABEL_SYSTEM_PROMPT, VISION_PROMPT_VERSION, VISION_SYSTEM_PROMPT, correctionUserText, visionUserText, type KnownFoods } from "@/lib/ai/prompts";
import { AiCorrectionSchema, AiLabelSchema, AiMealEstimateSchema, type AiIngredient, type AiMealEstimate } from "@/lib/ai/schema";
import { AiProviderError, type ImageInput } from "@/lib/ai/types";
import { env } from "@/lib/env";
import { missingWords, searchBundledFoods, type FoodMatch } from "@/lib/food-db/search";
import { lookupUsda } from "@/lib/food-db/usda";
import { processUpload } from "@/lib/images/process";
import { HttpError } from "@/lib/http/errors";
import { parseServingText, servingsFor, servingsForIngredient } from "@/lib/library/amount";
import { recordLookups } from "@/lib/library/lookups";
import { parseKnownMeal, type KnownAmount } from "@/lib/library/match";
import { labelRows, labelWarnings, type FoodDraftData } from "@/lib/library/product";
import { displayName, type LibraryFood, type StaplePick } from "@/lib/library/types";
import { scaleNutrients } from "@/lib/nutrition/math";
import type { EstimationMeta, IngredientInput, NutrientMap } from "@/lib/nutrition/types";
import { estimateFromLibrary, libraryIngredient, resolveEstimate, type LibraryContext, type MatchFn, type ResolvedEstimate } from "@/lib/nutrition/estimate";
import { photoPath, uploadPhoto } from "@/lib/photos/storage";
import { safeTimeZone, type MealType } from "@/lib/time";
import { getSavedFood, listSavedFoods, touchSavedFoods } from "@/lib/saved-foods/service";
import type { UserContext } from "@/lib/user/context";
import { checkInferenceLimits, recordInference } from "@/lib/usage/limits";
import { createMeal, getMeal, replaceIngredients, softDeleteMeal, updateMeal } from "./service";
import type { Meal } from "./types";

export interface LogRequest {
  photos: Buffer[];
  context: string | null;
  eatenAt: Date | null;
  mealType: MealType | null;
  source: Meal["source"];
  /** When true, return a preview instead of saving (review-before-save). */
  review: boolean;
  /** Optional idempotency hint for duplicate prevention (sha256 of the first photo). */
  dedupeWindowMinutes?: number;
  /** Saved foods the person says are in the meal. */
  staples?: StaplePick[];
}

export interface LogPreview {
  kind: "preview";
  photoIds: string[];
  estimate: ResolvedEstimate;
  estimation: EstimationMeta;
  eatenAt: string;
  mealType: MealType | null;
  context: string | null;
}

export interface LogSaved {
  kind: "saved";
  meal: Meal;
  clarifyingQuestion: string | null;
  isMock: boolean;
}

export type LogResult = LogPreview | LogSaved;

function makeMatcher(ctx: UserContext): MatchFn {
  const key = env().USDA_FDC_API_KEY;
  return async (name: string): Promise<FoodMatch[]> => {
    const local = searchBundledFoods(name, 5);
    const missing = (f: FoodMatch | undefined) => (f ? missingWords(name, f.description).length : Infinity);
    // Ask USDA only when the built-in list is unsure or leaves part of the name unexplained.
    if (((local[0]?.score ?? 0) >= 0.5 && missing(local[0]) === 0) || !key || !ctx.admin) return local;
    try {
      const [best] = await lookupUsda(ctx.admin, name, key, 3);
      if (best && Object.keys(best.per100g).length >= 4 && ((local[0]?.score ?? 0) < 0.35 || missing(best) < missing(local[0]))) return [best, ...local];
    } catch {
      // USDA lookups are best-effort; the bundled dataset is the fallback.
    }
    return local;
  };
}

async function storePhotos(ctx: UserContext, photos: Buffer[]): Promise<{ ids: string[]; images: ImageInput[]; sha: string | null }> {
  const ids: string[] = [];
  const images: ImageInput[] = [];
  let sha: string | null = null;
  for (const [i, buf] of photos.entries()) {
    const processed = await processUpload(buf);
    const id = randomUUID();
    const path = photoPath(ctx.userId, id);
    await uploadPhoto(ctx.db, path, processed.stored);
    const { error } = await ctx.db.from("meal_photos").insert({
      id,
      user_id: ctx.userId,
      meal_id: null,
      storage_path: path,
      content_type: "image/jpeg",
      width: processed.storedWidth,
      height: processed.storedHeight,
      bytes: processed.stored.length,
      sha256: processed.sha256,
      position: i,
    });
    if (error) throw new Error(`Could not record photo: ${error.message}`);
    ids.push(id);
    images.push({ base64: processed.inference.toString("base64"), mimeType: "image/jpeg" });
    if (i === 0) sha = processed.sha256;
  }
  return { ids, images, sha };
}

/** Returns an existing recent meal with the same first photo, to prevent accidental double submissions. */
export async function findDuplicateByPhoto(ctx: UserContext, sha: string, windowMinutes: number, context: string | null = null, staples: StaplePick[] = []): Promise<Meal | null> {
  const since = new Date(Date.now() - windowMinutes * 60_000).toISOString();
  const { data } = await ctx.db.from("meal_photos").select("meal_id").eq("user_id", ctx.userId).eq("sha256", sha).gte("created_at", since).not("meal_id", "is", null).limit(5);
  for (const row of data ?? []) {
    if (!row.meal_id) continue;
    try {
      const meal = await getMeal(ctx.db, ctx.userId, row.meal_id);
      // Only a successfully saved meal with the same note and staples counts as a double submission.
      const same = JSON.stringify(meal.estimation.staples ?? []) === JSON.stringify(staples);
      if (same && meal.status === "saved" && !meal.deletedAt && (meal.userContext ?? "") === (context ?? "")) return meal;
    } catch {
      // deleted or inaccessible: not a duplicate
    }
  }
  return null;
}

/** A failed attempt at this same meal (same note, same first photo) from the last day. */
async function findFailedAttempt(ctx: UserContext, sha: string | null, context: string | null): Promise<string | null> {
  const since = new Date(Date.now() - 86_400_000).toISOString();
  let q = ctx.db.from("meals").select("id, meal_photos(sha256, position)").eq("user_id", ctx.userId).eq("status", "failed").is("deleted_at", null).gte("created_at", since).limit(20);
  q = context === null ? q.is("user_context", null) : q.eq("user_context", context);
  const { data } = await q;
  return data?.find((m) => (m.meal_photos.find((p) => p.position === 0)?.sha256 ?? null) === sha)?.id ?? null;
}

/** A ceiling, not a target: only tokens used are billed. The model's own thinking counts toward it. */
const MAX_OUTPUT_TOKENS = 4000;

async function runVision(ctx: UserContext, images: ImageInput[], context: string | null, known: KnownFoods, mealIdForRecord?: string | null): Promise<{ estimate: AiMealEstimate; meta: EstimationMeta; inferenceRecordId: string | null }> {
  const provider = await (images.length ? visionProviderFor(ctx) : simpleProviderFor(ctx));
  const limits = await checkInferenceLimits(ctx.db, ctx.userId, ctx.timeZone);
  if (!limits.allowed && provider.id !== "mock") throw new HttpError(429, limits.reason ?? "AI request limit reached", "limit_reached");
  const start = Date.now();
  try {
    const res = await provider.structured({
      system: VISION_SYSTEM_PROMPT,
      text: visionUserText(context, null, known),
      images,
      schema: AiMealEstimateSchema,
      schemaName: "meal_estimate",
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      timeoutMs: 75_000,
    });
    const inferenceRecordId = ctx.admin
      ? await recordInference(ctx.admin, { userId: ctx.userId, purpose: "vision", provider: res.provider, model: res.model, status: provider.id === "mock" ? "mock" : "ok", usage: res.usage, latencyMs: res.latencyMs, mealId: mealIdForRecord ?? null })
      : null;
    const meta: EstimationMeta = {
      provider: res.provider,
      model: res.model,
      isMock: provider.id === "mock",
      confidence: res.data.confidence,
      assumptions: [],
      clarifyingQuestion: res.data.clarifying_question,
      promptVersion: VISION_PROMPT_VERSION,
      estimatedAt: new Date().toISOString(),
    };
    return { estimate: res.data, meta, inferenceRecordId };
  } catch (err) {
    if (ctx.admin) {
      await recordInference(ctx.admin, { userId: ctx.userId, purpose: "vision", provider: provider.id, model: provider.model, status: "error", errorCode: err instanceof AiProviderError ? err.code : "unknown", usage: err instanceof AiProviderError ? err.usage : null, latencyMs: Date.now() - start });
    }
    throw err;
  }
}

async function loadLibrary(ctx: UserContext, picks: StaplePick[], note: string | null): Promise<LibraryContext> {
  const foods: LibraryFood[] = await listSavedFoods(ctx.db, ctx.userId);
  const byId = new Map(foods.map((f) => [f.id, f]));
  for (const p of picks) {
    const food = byId.get(p.id);
    if (!food) throw new HttpError(400, "One of the staples you picked no longer exists. Pick again.", "staple_missing");
    if (p.quantity && servingsFor(food, p.quantity, p.unit ?? "serving") === null) throw new HttpError(400, `"${p.unit}" can't be converted for ${displayName(food)}. Use servings, or add its serving weight or volume.`, "unit");
  }
  return { foods, picks, note };
}

/** Names worth telling the model about. Numbers are never sent: the app looks them up. */
function knownFoods(library: LibraryContext): KnownFoods {
  const picked = new Set(library.picks.map((p) => p.id));
  const byId = new Map(library.foods.map((f) => [f.id, f]));
  return {
    inMeal: library.picks.flatMap((p) => {
      const f = byId.get(p.id);
      return f ? [`${displayName(f)}${p.quantity ? ` (${p.quantity} ${p.unit ?? "serving"})` : ""}`] : [];
    }),
    usual: library.foods.filter((f) => f.isStaple && !picked.has(f.id)).slice(0, 30).map(displayName),
  };
}

/** The whole meal from saved foods alone, when every part and amount is known. */
function knownMeal(req: LogRequest, library: LibraryContext): KnownAmount[] | null {
  if (req.photos.length > 0) return null;
  const note = req.context?.trim() ?? "";
  const fromNote = note ? parseKnownMeal(note, library.foods) : [];
  if (fromNote === null) return null;
  const inNote = new Set(fromNote.map((k) => k.food.id));
  const fromPicks = library.picks
    .filter((p) => !inNote.has(p.id))
    .map((p) => {
      const food = library.foods.find((f) => f.id === p.id)!;
      const quantity = p.quantity ?? 1;
      const unit = p.quantity ? (p.unit ?? "serving") : "serving";
      return { food, quantity, unit, servings: servingsFor(food, quantity, unit)! };
    });
  const all = [...fromNote, ...fromPicks];
  return all.length ? all : null;
}

const usedFoods = (ingredients: IngredientInput[]) => ingredients.flatMap((i) => (i.savedFoodId ? [i.savedFoodId] : []));

/**
 * The core logging flow: validate and store photos, run vision inference,
 * resolve nutrition deterministically, then save (or preview).
 */
export async function logMeal(ctx: UserContext, req: LogRequest): Promise<LogResult> {
  if (req.photos.length === 0 && !req.context?.trim() && !req.staples?.length) throw new HttpError(400, "Add a photo or describe the meal.", "empty");
  const eatenAt = req.eatenAt ?? new Date();
  const staples = req.staples ?? [];
  const library = await loadLibrary(ctx, staples, req.context);
  const { ids: photoIds, images, sha } = await storePhotos(ctx, req.photos);
  if (sha && !req.review) {
    const dup = await findDuplicateByPhoto(ctx, sha, req.dedupeWindowMinutes ?? 10, req.context, staples);
    if (dup) return { kind: "saved", meal: dup, clarifyingQuestion: null, isMock: !!dup.estimation.isMock };
  }

  const failedAttempt = req.review ? null : await findFailedAttempt(ctx, sha, req.context);
  const known = knownMeal(req, library);
  let vision: Awaited<ReturnType<typeof runVision>> | null = null;
  try {
    if (!known) vision = await runVision(ctx, images, req.context, knownFoods(library));
  } catch (err) {
    // Keep the uploaded photos and the user's note: a failed meal can be retried from the journal.
    // Trying again and failing again must not fill the journal with copies.
    if (!req.review && !failedAttempt) {
      const failed = await createMeal(ctx.db, {
        userId: ctx.userId,
        eatenAt,
        timezone: ctx.timeZone,
        title: req.context?.slice(0, 60) || "Unprocessed meal",
        mealType: req.mealType,
        userContext: req.context,
        source: req.source,
        status: "failed",
        reviewStatus: "unreviewed",
        ingredients: [],
        estimation: { error: err instanceof Error ? err.message : "Estimation failed", promptVersion: VISION_PROMPT_VERSION, staples },
        photoIds,
        mealTypeBoundaries: ctx.prefs.meal_type_boundaries as Record<string, string>,
      });
      await updateMeal(ctx.db, ctx.userId, failed.id, { errorMessage: err instanceof Error ? err.message : "Estimation failed" });
    }
    throw err;
  }

  const resolved = vision ? await resolveEstimate(vision.estimate, makeMatcher(ctx), library) : estimateFromLibrary(known!);
  const meta: EstimationMeta = vision?.meta ?? { provider: "saved_food", model: "none", confidence: 1, assumptions: [], promptVersion: "none", estimatedAt: new Date().toISOString() };
  const estimation = { ...meta, assumptions: resolved.assumptions, ...(staples.length > 0 && { staples }) };
  await recordLookups(ctx.admin, ctx.userId, "ingredient", resolved.ingredients.map((i) => i.lookup));
  if (!vision) await recordLookups(ctx.admin, ctx.userId, "meal_without_ai", ["library"]);
  if (!resolved.isFood && resolved.ingredients.length === 0 && !req.context?.trim()) {
    throw new HttpError(422, "That photo does not look like food. If it is a nutrition label, open Saved and tap Save a label. If it is a meal, add a note describing it.", "not_food");
  }

  if (req.review) {
    return { kind: "preview", photoIds, estimate: resolved, estimation, eatenAt: eatenAt.toISOString(), mealType: req.mealType ?? resolved.mealType, context: req.context };
  }

  const meal = await createMeal(ctx.db, {
    userId: ctx.userId,
    eatenAt,
    timezone: ctx.timeZone,
    title: resolved.title,
    mealType: req.mealType ?? resolved.mealType,
    userContext: req.context,
    source: req.source,
    status: "saved",
    reviewStatus: "unreviewed",
    ingredients: resolved.ingredients,
    estimation: estimation as unknown as Record<string, unknown>,
    photoIds,
    inferenceRecordId: vision?.inferenceRecordId ?? null,
    mealTypeBoundaries: ctx.prefs.meal_type_boundaries as Record<string, string>,
  });
  if (failedAttempt) await softDeleteMeal(ctx.db, ctx.userId, failedAttempt);
  await touchSavedFoods(ctx.db, usedFoods(resolved.ingredients));
  if (ctx.admin && vision?.inferenceRecordId) await ctx.admin.from("inference_records").update({ meal_id: meal.id }).eq("id", vision.inferenceRecordId);
  return { kind: "saved", meal, clarifyingQuestion: resolved.clarifyingQuestion, isMock: !!meta.isMock };
}

/** Persist a reviewed preview (after the user edited it in review-before-save mode). */
export async function confirmPreview(ctx: UserContext, input: { photoIds: string[]; title: string; mealType: MealType | null; eatenAt: Date; context: string | null; ingredients: IngredientInput[]; estimation: Record<string, unknown>; source: Meal["source"] }): Promise<Meal> {
  const meal = await createMeal(ctx.db, {
    userId: ctx.userId,
    eatenAt: input.eatenAt,
    timezone: ctx.timeZone,
    title: input.title,
    mealType: input.mealType,
    userContext: input.context,
    source: input.source,
    status: "saved",
    reviewStatus: "reviewed",
    ingredients: input.ingredients,
    estimation: input.estimation,
    photoIds: input.photoIds,
    mealTypeBoundaries: ctx.prefs.meal_type_boundaries as Record<string, string>,
  });
  await touchSavedFoods(ctx.db, usedFoods(input.ingredients));
  return meal;
}

/** Retry estimation for a failed meal using its stored photos. */
export async function retryMeal(ctx: UserContext, mealId: string): Promise<Meal> {
  const meal = await getMeal(ctx.db, ctx.userId, mealId);
  const { downloadPhoto } = await import("@/lib/photos/storage");
  const { data: photos } = await ctx.db.from("meal_photos").select("storage_path").eq("meal_id", mealId).order("position");
  const images: ImageInput[] = [];
  for (const p of photos ?? []) {
    const buf = await downloadPhoto(ctx.db, p.storage_path);
    if (buf) images.push({ base64: buf.toString("base64"), mimeType: "image/jpeg" });
  }
  const foods = await listSavedFoods(ctx.db, ctx.userId);
  const stored = Array.isArray(meal.estimation.staples) ? (meal.estimation.staples as StaplePick[]) : [];
  const library: LibraryContext = { foods, picks: stored.filter((p) => foods.some((f) => f.id === p.id)), note: meal.userContext };
  const vision = await runVision(ctx, images, meal.userContext, knownFoods(library), mealId);
  const resolved = await resolveEstimate(vision.estimate, makeMatcher(ctx), library);
  await recordLookups(ctx.admin, ctx.userId, "ingredient", resolved.ingredients.map((i) => i.lookup));
  await touchSavedFoods(ctx.db, usedFoods(resolved.ingredients));
  await replaceIngredients(ctx.db, ctx.userId, mealId, resolved.ingredients);
  return updateMeal(ctx.db, ctx.userId, mealId, {
    title: resolved.title,
    status: "saved",
    errorMessage: null,
    estimation: { ...vision.meta, assumptions: resolved.assumptions },
  });
}

/** Numbers already on an ingredient, so a correction scales them instead of losing them. */
function knownMacros(n: NutrientMap): AiIngredient["estimated_macros"] {
  const [calories, protein, carbs, fat] = (["calories", "protein", "carbs", "fat"] as const).map((k) => n[k]?.value ?? null);
  return calories === null || protein === null || carbs === null || fat === null ? null : { calories, protein, carbs, fat };
}

/** Natural-language correction: the model rewrites the ingredient list; nutrition is recomputed deterministically. */
export async function correctMeal(ctx: UserContext, mealId: string, correction: string): Promise<{ meal: Meal; summary: string }> {
  const meal = await getMeal(ctx.db, ctx.userId, mealId);
  const provider = await simpleProviderFor(ctx);
  const limits = await checkInferenceLimits(ctx.db, ctx.userId, ctx.timeZone);
  if (!limits.allowed && provider.id !== "mock") throw new HttpError(429, limits.reason ?? "AI request limit reached", "limit_reached");
  const current = {
    title: meal.title,
    portion_multiplier: meal.portionMultiplier,
    ingredients: meal.ingredients.map(
      (i): AiIngredient => ({ name: i.name, quantity: i.quantity, unit: i.unit, grams: i.grams, preparation: i.portionNote, confidence: 1, estimated_macros: knownMacros(i.nutrients) }),
    ),
  };
  const start = Date.now();
  let res;
  try {
    res = await provider.structured({ system: CORRECTION_SYSTEM_PROMPT, text: correctionUserText(JSON.stringify(current), correction), schema: AiCorrectionSchema, schemaName: "meal_correction", maxOutputTokens: MAX_OUTPUT_TOKENS });
  } catch (err) {
    if (ctx.admin) await recordInference(ctx.admin, { userId: ctx.userId, purpose: "correction", provider: provider.id, model: provider.model, status: "error", errorCode: err instanceof AiProviderError ? err.code : "unknown", usage: err instanceof AiProviderError ? err.usage : null, latencyMs: Date.now() - start, mealId });
    throw err;
  }
  if (ctx.admin) await recordInference(ctx.admin, { userId: ctx.userId, purpose: "correction", provider: res.provider, model: res.model, status: provider.id === "mock" ? "mock" : "ok", usage: res.usage, latencyMs: res.latencyMs, mealId });
  const resolved = await resolveEstimate({ ...res.data, is_food: true, title: res.data.title ?? meal.title, meal_type: meal.mealType, assumptions: [], confidence: meal.estimation.confidence ?? 0.7, clarifying_question: null, nutrition_label: null }, makeMatcher(ctx), { foods: await listSavedFoods(ctx.db, ctx.userId), picks: [], note: correction });
  // Keep user-overridden nutrient values for ingredients whose name did not change.
  const previousByName = new Map(meal.ingredients.map((i) => [i.name.toLowerCase(), i]));
  const merged = resolved.ingredients.map((ing) => {
    const prev = previousByName.get(ing.name.toLowerCase());
    // A saved food stays on the version this meal used; only its amount can change here.
    if (prev?.savedFoodId) {
      const factor = prev.grams && ing.grams ? ing.grams / prev.grams : prev.quantity && ing.quantity && prev.unit === ing.unit ? ing.quantity / prev.quantity : 1;
      return { ...ing, grams: prev.grams === null ? ing.grams : Math.round(prev.grams * factor * 10) / 10, nutrients: scaleNutrients(prev.nutrients, factor), savedFoodId: prev.savedFoodId, savedFoodVersion: prev.savedFoodVersion, libraryCandidates: prev.libraryCandidates, foodReferenceId: null, matchConfidence: null };
    }
    // Numbers from a package label are never replaced by a database match or a guess.
    if (prev && Object.values(prev.nutrients).some((n) => n?.source === "label")) {
      const factor = prev.grams && ing.grams ? ing.grams / prev.grams : prev.quantity && ing.quantity && prev.unit === ing.unit ? ing.quantity / prev.quantity : 1;
      return { ...ing, nutrients: scaleNutrients(prev.nutrients, factor), foodReferenceId: null, matchConfidence: null };
    }
    if (prev && prev.grams === ing.grams && Object.values(prev.nutrients).some((n) => n?.source === "user")) return { ...ing, nutrients: prev.nutrients };
    return ing;
  });
  await replaceIngredients(ctx.db, ctx.userId, mealId, merged);
  const updated = await updateMeal(ctx.db, ctx.userId, mealId, {
    title: res.data.title ?? meal.title,
    // The model returns 1 unless the correction mentions a fraction; keep the user's multiplier otherwise.
    portionMultiplier: res.data.portion_multiplier === 1 ? meal.portionMultiplier : res.data.portion_multiplier,
    reviewStatus: "reviewed",
    estimation: { lastCorrection: correction.slice(0, 300), correctionPromptVersion: CORRECTION_PROMPT_VERSION, assumptions: [...(meal.estimation.assumptions ?? []).filter((a) => a.kind !== "ingredient"), ...resolved.assumptions] },
  });
  return { meal: updated, summary: res.data.summary_of_change };
}

/** Answer "which milk was this?": copy a saved food's numbers onto one ingredient, or say it was none of them. No AI. */
export async function chooseSavedFood(ctx: UserContext, mealId: string, ingredientId: string, savedFoodId: string | null): Promise<Meal> {
  const meal = await getMeal(ctx.db, ctx.userId, mealId);
  const target = meal.ingredients.find((i) => i.id === ingredientId);
  if (!target) throw new HttpError(404, "That ingredient has changed. Reload the meal.", "not_found");
  let next: IngredientInput = { ...target, libraryCandidates: [] };
  if (savedFoodId) {
    const food = await getSavedFood(ctx.db, ctx.userId, savedFoodId);
    if (!food) throw new HttpError(404, "Saved food not found", "not_found");
    const portion = servingsForIngredient(food, target);
    const chosen = libraryIngredient(food, portion?.servings ?? 1, { quantity: portion ? (target.quantity ?? portion.servings) : 1, unit: portion && target.quantity !== null ? target.unit : "serving", grams: portion ? target.grams : null, note: portion ? portion.note : "Amount could not be converted: counted as one serving." });
    const others = target.libraryCandidates.filter((c) => c.id !== savedFoodId);
    next = { ...chosen, included: target.included, gramsSource: target.gramsSource, libraryCandidates: target.savedFoodId && target.savedFoodId !== savedFoodId ? [...others, { id: target.savedFoodId, name: target.name }] : others };
  }
  const updated = await replaceIngredients(ctx.db, ctx.userId, mealId, meal.ingredients.map((i) => (i.id === ingredientId ? next : i)));
  if (savedFoodId) await touchSavedFoods(ctx.db, [savedFoodId]);
  return updated;
}

export interface LabelScan {
  draft: FoodDraftData;
  /** A saved food with the same barcode or name, to update instead of adding a second one. */
  existing: { id: string; name: string } | null;
  isMock: boolean;
}

/** Read a package label into a draft. Nothing is saved to the library until the person confirms it. */
export async function scanLabel(ctx: UserContext, photos: Buffer[]): Promise<LabelScan> {
  if (photos.length === 0) throw new HttpError(400, "Add a photo of the label.", "empty");
  // Read once and reused every time after, so a wrong digit matters more than the cost.
  const provider = await visionProviderFor(ctx);
  const limits = await checkInferenceLimits(ctx.db, ctx.userId, ctx.timeZone);
  if (!limits.allowed && provider.id !== "mock") throw new HttpError(429, limits.reason ?? "AI request limit reached", "limit_reached");
  const { ids, images } = await storePhotos(ctx, photos);
  const start = Date.now();
  let res;
  try {
    res = await provider.structured({ system: LABEL_SYSTEM_PROMPT, text: "Transcribe this label.", images, schema: AiLabelSchema, schemaName: "food_label", effort: "medium", maxOutputTokens: MAX_OUTPUT_TOKENS, timeoutMs: 75_000 });
  } catch (err) {
    if (ctx.admin) await recordInference(ctx.admin, { userId: ctx.userId, purpose: "label", provider: provider.id, model: provider.model, status: "error", errorCode: err instanceof AiProviderError ? err.code : "unknown", usage: err instanceof AiProviderError ? err.usage : null, latencyMs: Date.now() - start });
    throw err;
  }
  if (ctx.admin) await recordInference(ctx.admin, { userId: ctx.userId, purpose: "label", provider: res.provider, model: res.model, status: provider.id === "mock" ? "mock" : "ok", usage: res.usage, latencyMs: res.latencyMs });
  const nutrients = labelRows(res.data.nutrients);
  if (!res.data.readable || Object.keys(nutrients).length === 0) throw new HttpError(422, "The numbers on that label could not be read. Try again closer, flat and in good light.", "unreadable_label");
  const serving = parseServingText(res.data.serving_size_text);
  const name = res.data.product_name?.trim() ?? "";
  const brand = res.data.brand?.trim() || null;
  const draft: FoodDraftData = {
    name,
    brand,
    barcode: null,
    servingLabel: res.data.serving_size_text?.trim() || "1 serving",
    ...serving,
    dataSource: "label",
    sourceDetail: { readBy: `${res.provider} ${res.model}`, promptVersion: LABEL_PROMPT_VERSION },
    nutrients,
    warnings: labelWarnings(nutrients, { servingLabel: "", ...serving }),
    photoId: ids[ids.length - 1],
  };
  const same = name ? (await listSavedFoods(ctx.db, ctx.userId)).find((f) => f.name.toLowerCase() === name.toLowerCase() && (f.brand ?? "").toLowerCase() === (brand ?? "").toLowerCase()) : undefined;
  return { draft, existing: same ? { id: same.id, name: displayName(same) } : null, isMock: provider.id === "mock" };
}

export { safeTimeZone };
