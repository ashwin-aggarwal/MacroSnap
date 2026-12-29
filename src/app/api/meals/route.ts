import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse, HttpError } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/ratelimit";
import { DateSchema, MealTypeSchema, StaplePicksSchema } from "@/lib/http/schemas";
import { MAX_PHOTOS_PER_MEAL, MAX_UPLOAD_BYTES } from "@/lib/images/process";
import { logMeal } from "@/lib/meals/log";
import { listMeals } from "@/lib/meals/service";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const ListQuery = z.object({
  start: DateSchema.optional(),
  end: DateSchema.optional(),
  type: MealTypeSchema.optional(),
  q: z.string().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireApiUser();
    const q = ListQuery.parse(Object.fromEntries(req.nextUrl.searchParams));
    const meals = await listMeals(ctx.db, ctx.userId, { startDate: q.start, endDate: q.end, mealType: q.type, search: q.q, limit: q.limit });
    return NextResponse.json({ meals });
  } catch (err) {
    return errorResponse(err);
  }
}

const LogFields = z.object({
  context: z.string().max(1000).optional(),
  eatenAt: z.string().datetime({ offset: true }).optional(),
  mealType: MealTypeSchema.optional(),
  review: z.enum(["true", "false"]).optional(),
  source: z.enum(["photo", "text", "label"]).optional(),
  /** JSON list of saved foods in the meal; a string because multipart fields are text. */
  staples: z
    .string()
    .max(4000)
    .transform((s, c) => {
      try {
        return JSON.parse(s) as unknown;
      } catch {
        c.addIssue({ code: "custom", message: "Expected JSON" });
        return z.NEVER;
      }
    })
    .pipe(StaplePicksSchema)
    .optional(),
});

/**
 * Log a meal. Accepts multipart/form-data with up to 4 `photos` files plus
 * text fields, or JSON for text-only logging.
 */
export async function POST(req: NextRequest) {
  try {
    const ctx = await requireApiUser();
    const rl = await rateLimit(ctx.admin, `log:${ctx.userId}`, 20, 60);
    if (!rl.ok) throw new HttpError(429, "Too many requests. Try again in a moment.", "rate_limited");

    const photos: Buffer[] = [];
    let fields: Record<string, string> = {};
    const contentType = req.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      for (const [k, v] of form.entries()) {
        if (typeof v === "string") fields[k] = v;
        else if (k === "photos" || k === "photo" || k === "file") {
          if (v.size > MAX_UPLOAD_BYTES) throw new HttpError(413, "Each photo must be under 12 MB.", "too_large");
          if (photos.length >= MAX_PHOTOS_PER_MEAL) throw new HttpError(400, `At most ${MAX_PHOTOS_PER_MEAL} photos per meal.`, "too_many_photos");
          photos.push(Buffer.from(await v.arrayBuffer()));
        }
      }
    } else {
      fields = (await req.json().catch(() => ({}))) as Record<string, string>;
    }
    const parsed = LogFields.parse(fields);
    const review = parsed.review === "true" || (parsed.review === undefined && ctx.prefs.review_before_save);
    const result = await logMeal(ctx, {
      photos,
      context: parsed.context?.trim() || null,
      eatenAt: parsed.eatenAt ? new Date(parsed.eatenAt) : null,
      mealType: parsed.mealType ?? null,
      source: parsed.source ?? (photos.length ? "photo" : "text"),
      review,
      staples: parsed.staples,
    });
    return NextResponse.json(result, { status: result.kind === "saved" ? 201 : 200 });
  } catch (err) {
    return errorResponse(err);
  }
}
