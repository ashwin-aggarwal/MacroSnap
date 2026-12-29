import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse, HttpError } from "@/lib/http/errors";
import { MealTypeSchema } from "@/lib/http/schemas";
import { getSavedFood, logSavedFood } from "@/lib/saved-foods/service";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

/** One-tap logging of a saved food. No AI call is made. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireApiUser();
    const { id } = await params;
    const body = z.object({ servings: z.number().positive().max(50).default(1), eatenAt: z.string().datetime({ offset: true }).optional(), mealType: MealTypeSchema.nullable().optional() }).parse(await req.json().catch(() => ({})));
    const food = await getSavedFood(ctx.db, ctx.userId, id);
    if (!food) throw new HttpError(404, "Saved food not found", "not_found");
    const meal = await logSavedFood(ctx.db, ctx.userId, food, body.servings, body.eatenAt ? new Date(body.eatenAt) : new Date(), ctx.timeZone, body.mealType ?? null, ctx.prefs.meal_type_boundaries as Record<string, string>);
    return NextResponse.json({ meal }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
