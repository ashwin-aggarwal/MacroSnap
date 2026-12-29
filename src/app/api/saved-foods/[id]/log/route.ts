import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse, HttpError } from "@/lib/http/errors";
import { MealTypeSchema } from "@/lib/http/schemas";
import { recordLookups } from "@/lib/library/lookups";
import { getSavedFood, logSavedFood } from "@/lib/saved-foods/service";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

/** One-tap logging of a saved food. No AI call is made. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireApiUser();
    const { id } = await params;
    const body = z.object({ servings: z.number().positive().max(50).default(1), quantity: z.number().positive().max(10_000).optional(), unit: z.string().max(32).optional(), eatenAt: z.string().datetime({ offset: true }).optional(), mealType: MealTypeSchema.nullable().optional() }).parse(await req.json().catch(() => ({})));
    const food = await getSavedFood(ctx.db, ctx.userId, id);
    if (!food) throw new HttpError(404, "Saved food not found", "not_found");
    const meal = await logSavedFood(ctx.db, ctx.userId, food, body.quantity ? { quantity: body.quantity, unit: body.unit ?? "serving" } : { quantity: body.servings, unit: "serving" }, body.eatenAt ? new Date(body.eatenAt) : new Date(), ctx.timeZone, body.mealType ?? null, ctx.prefs.meal_type_boundaries as Record<string, string>);
    await recordLookups(ctx.admin, ctx.userId, "meal_without_ai", ["library"]);
    return NextResponse.json({ meal }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
