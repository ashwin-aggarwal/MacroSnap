import { NextResponse, type NextRequest } from "next/server";
import { errorResponse, HttpError } from "@/lib/http/errors";
import type { NutrientMap } from "@/lib/nutrition/types";
import { deleteSavedFood, getSavedFood, updateSavedFood } from "@/lib/saved-foods/service";
import { requireApiUser } from "@/lib/user/context";
import { SavedFoodBody } from "../route";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const ctx = await requireApiUser();
    const { id } = await params;
    const food = await getSavedFood(ctx.db, ctx.userId, id);
    if (!food) throw new HttpError(404, "Saved food not found", "not_found");
    return NextResponse.json({ food });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const ctx = await requireApiUser();
    const { id } = await params;
    const body = SavedFoodBody.parse(await req.json());
    const food = await updateSavedFood(ctx.db, ctx.userId, id, { ...body, nutrients: body.nutrients as NutrientMap | undefined, ingredients: body.ingredients.map((i) => ({ ...i, nutrients: i.nutrients as NutrientMap })) });
    return NextResponse.json({ food });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    const ctx = await requireApiUser();
    const { id } = await params;
    await deleteSavedFood(ctx.db, ctx.userId, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
