import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/http/errors";
import { IngredientInputSchema, toIngredientInput } from "@/lib/http/schemas";
import { replaceIngredients, updateMeal } from "@/lib/meals/service";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

/** Replace the ingredient list with manual edits (portions, matches, nutrient overrides). */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireApiUser();
    const { id } = await params;
    const { ingredients } = z.object({ ingredients: z.array(IngredientInputSchema).max(40) }).parse(await req.json());
    await replaceIngredients(ctx.db, ctx.userId, id, ingredients.map(toIngredientInput));
    const meal = await updateMeal(ctx.db, ctx.userId, id, { reviewStatus: "reviewed" });
    return NextResponse.json({ meal });
  } catch (err) {
    return errorResponse(err);
  }
}
