import "server-only";
import { randomUUID } from "node:crypto";
import { getVisionProvider } from "@/lib/ai/registry";
import { CORRECTION_PROMPT_VERSION, CORRECTION_SYSTEM_PROMPT, VISION_PROMPT_VERSION, VISION_SYSTEM_PROMPT, correctionUserText, visionUserText } from "@/lib/ai/prompts";
import { AiCorrectionSchema, AiMealEstimateSchema, type AiIngredient, type AiMealEstimate } from "@/lib/ai/schema";
import { AiProviderError, type ImageInput } from "@/lib/ai/types";
import { env } from "@/lib/env";
import { searchBundledFoods, type FoodMatch } from "@/lib/food-db/search";
import { cacheFoodReference, searchUsda } from "@/lib/food-db/usda";
import { processUpload } from "@/lib/images/process";
import { HttpError } from "@/lib/http/errors";
import type { EstimationMeta, IngredientInput } from "@/lib/nutrition/types";
import { resolveEstimate, type MatchFn, type ResolvedEstimate } from "@/lib/nutrition/estimate";
import { photoPath, uploadPhoto } from "@/lib/photos/storage";
import { safeTimeZone, type MealType } from "@/lib/time";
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
    if ((local[0]?.score ?? 0) >= 0.5 || !key || !ctx.admin) return local;
    try {
      const remote = await searchUsda(name, key, 3);
      const best = remote[0];
      if (best && Object.keys(best.per100g).length >= 4) {
        await cacheFoodReference(ctx.admin, best);
        return [best, ...local];
      }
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
export async function findDuplicateByPhoto(ctx: UserContext, sha: string, windowMinutes: number, context: string | null = null): Promise<Meal | null> {
  const since = new Date(Date.now() - windowMinutes * 60_000).toISOString();
  const { data } = await ctx.db.from("meal_photos").select("meal_id").eq("user_id", ctx.userId).eq("sha256", sha).gte("created_at", since).not("meal_id", "is", null).limit(5);
  for (const row of data ?? []) {
    if (!row.meal_id) continue;
    try {
      const meal = await getMeal(ctx.db, ctx.userId, row.meal_id);
      // Only a successfully saved meal with the same note counts as a double submission.
      if (meal.status === "saved" && !meal.deletedAt && (meal.userContext ?? "") === (context ?? "")) return meal;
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

async function runVision(ctx: UserContext, images: ImageInput[], context: string | null, mealIdForRecord?: string | null): Promise<{ estimate: AiMealEstimate; meta: EstimationMeta; inferenceRecordId: string | null }> {
  const provider = getVisionProvider();
  const limits = await checkInferenceLimits(ctx.db, ctx.userId, ctx.timeZone);
  if (!limits.allowed && provider.id !== "mock") throw new HttpError(429, limits.reason ?? "AI request limit reached", "limit_reached");
  const start = Date.now();
  try {
    const res = await provider.structured({
      system: VISION_SYSTEM_PROMPT,
      text: visionUserText(context),
      images,
      schema: AiMealEstimateSchema,
      schemaName: "meal_estimate",
      maxOutputTokens: 1500,
      timeoutMs: 75_000,
    });
    const inferenceRecordId = ctx.admin
      ? await recordInference(ctx.admin, { userId: ctx.userId, purpose: images.length ? "vision" : "label", provider: res.provider, model: res.model, status: provider.id === "mock" ? "mock" : "ok", usage: res.usage, latencyMs: res.latencyMs, mealId: mealIdForRecord ?? null })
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
      await recordInference(ctx.admin, { userId: ctx.userId, purpose: "vision", provider: provider.id, model: provider.model, status: "error", errorCode: err instanceof AiProviderError ? err.code : "unknown", latencyMs: Date.now() - start });
    }
    throw err;
  }
}

/**
 * The core logging flow: validate and store photos, run vision inference,
 * resolve nutrition deterministically, then save (or preview).
 */
export async function logMeal(ctx: UserContext, req: LogRequest): Promise<LogResult> {
  if (req.photos.length === 0 && !req.context?.trim()) throw new HttpError(400, "Add a photo or describe the meal.", "empty");
  const eatenAt = req.eatenAt ?? new Date();
  const { ids: photoIds, images, sha } = await storePhotos(ctx, req.photos);
  if (sha && !req.review) {
    const dup = await findDuplicateByPhoto(ctx, sha, req.dedupeWindowMinutes ?? 10, req.context);
    if (dup) return { kind: "saved", meal: dup, clarifyingQuestion: null, isMock: !!dup.estimation.isMock };
  }

  const failedAttempt = req.review ? null : await findFailedAttempt(ctx, sha, req.context);
  let vision: Awaited<ReturnType<typeof runVision>>;
  try {
    vision = await runVision(ctx, images, req.context);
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
        estimation: { error: err instanceof Error ? err.message : "Estimation failed", promptVersion: VISION_PROMPT_VERSION },
        photoIds,
        mealTypeBoundaries: ctx.prefs.meal_type_boundaries as Record<string, string>,
      });
      await updateMeal(ctx.db, ctx.userId, failed.id, { errorMessage: err instanceof Error ? err.message : "Estimation failed" });
    }
    throw err;
  }

  const resolved = await resolveEstimate(vision.estimate, makeMatcher(ctx));
  const estimation: EstimationMeta = { ...vision.meta, assumptions: resolved.assumptions };
  if (!resolved.isFood && resolved.ingredients.length === 0 && !req.context?.trim()) {
    throw new HttpError(422, "That photo does not look like food. Add a note describing the meal if it is.", "not_food");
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
    inferenceRecordId: vision.inferenceRecordId,
    mealTypeBoundaries: ctx.prefs.meal_type_boundaries as Record<string, string>,
  });
  if (failedAttempt) await softDeleteMeal(ctx.db, ctx.userId, failedAttempt);
  if (ctx.admin && vision.inferenceRecordId) await ctx.admin.from("inference_records").update({ meal_id: meal.id }).eq("id", vision.inferenceRecordId);
  return { kind: "saved", meal, clarifyingQuestion: resolved.clarifyingQuestion, isMock: !!vision.meta.isMock };
}

/** Persist a reviewed preview (after the user edited it in review-before-save mode). */
export async function confirmPreview(ctx: UserContext, input: { photoIds: string[]; title: string; mealType: MealType | null; eatenAt: Date; context: string | null; ingredients: IngredientInput[]; estimation: Record<string, unknown>; source: Meal["source"] }): Promise<Meal> {
  return createMeal(ctx.db, {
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
  const vision = await runVision(ctx, images, meal.userContext, mealId);
  const resolved = await resolveEstimate(vision.estimate, makeMatcher(ctx));
  await replaceIngredients(ctx.db, ctx.userId, mealId, resolved.ingredients);
  return updateMeal(ctx.db, ctx.userId, mealId, {
    title: resolved.title,
    status: "saved",
    errorMessage: null,
    estimation: { ...vision.meta, assumptions: resolved.assumptions },
  });
}

/** Natural-language correction: the model rewrites the ingredient list; nutrition is recomputed deterministically. */
export async function correctMeal(ctx: UserContext, mealId: string, correction: string): Promise<{ meal: Meal; summary: string }> {
  const meal = await getMeal(ctx.db, ctx.userId, mealId);
  const provider = getVisionProvider();
  const limits = await checkInferenceLimits(ctx.db, ctx.userId, ctx.timeZone);
  if (!limits.allowed && provider.id !== "mock") throw new HttpError(429, limits.reason ?? "AI request limit reached", "limit_reached");
  const current = {
    title: meal.title,
    portion_multiplier: meal.portionMultiplier,
    ingredients: meal.ingredients.map(
      (i): AiIngredient => ({ name: i.name, quantity: i.quantity, unit: i.unit, grams: i.grams, preparation: i.portionNote, confidence: 1, estimated_macros: null }),
    ),
  };
  const res = await provider.structured({
    system: CORRECTION_SYSTEM_PROMPT,
    text: correctionUserText(JSON.stringify(current), correction),
    schema: AiCorrectionSchema,
    schemaName: "meal_correction",
    maxOutputTokens: 1200,
  });
  if (ctx.admin) await recordInference(ctx.admin, { userId: ctx.userId, purpose: "correction", provider: res.provider, model: res.model, status: provider.id === "mock" ? "mock" : "ok", usage: res.usage, latencyMs: res.latencyMs, mealId });
  const resolved = await resolveEstimate({ ...res.data, is_food: true, title: res.data.title ?? meal.title, meal_type: meal.mealType, assumptions: [], confidence: meal.estimation.confidence ?? 0.7, clarifying_question: null, nutrition_label: null }, makeMatcher(ctx));
  // Keep user-overridden nutrient values for ingredients whose name did not change.
  const previousByName = new Map(meal.ingredients.map((i) => [i.name.toLowerCase(), i]));
  const merged = resolved.ingredients.map((ing) => {
    const prev = previousByName.get(ing.name.toLowerCase());
    if (prev && prev.grams === ing.grams && Object.values(prev.nutrients).some((n) => n?.source === "user")) return { ...ing, nutrients: prev.nutrients };
    return ing;
  });
  await replaceIngredients(ctx.db, ctx.userId, mealId, merged);
  const updated = await updateMeal(ctx.db, ctx.userId, mealId, {
    title: res.data.title ?? meal.title,
    // The model returns 1 unless the correction mentions a fraction; keep the user's multiplier otherwise.
    portionMultiplier: res.data.portion_multiplier === 1 ? meal.portionMultiplier : res.data.portion_multiplier,
    reviewStatus: "reviewed",
    estimation: { lastCorrection: correction.slice(0, 300), correctionPromptVersion: CORRECTION_PROMPT_VERSION, assumptions: [...(meal.estimation.assumptions ?? []), ...resolved.assumptions] },
  });
  return { meal: updated, summary: res.data.summary_of_change };
}

export { safeTimeZone };
