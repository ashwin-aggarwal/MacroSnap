import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/http/errors";
import { DateSchema, MealTypeSchema, TimeSchema } from "@/lib/http/schemas";
import { getMeal, hardDeleteMeal, softDeleteMeal, updateMeal } from "@/lib/meals/service";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

const Patch = z.object({
  title: z.string().min(1).max(120).optional(),
  notes: z.string().max(2000).nullable().optional(),
  mealType: MealTypeSchema.nullable().optional(),
  reviewStatus: z.enum(["unreviewed", "reviewed"]).optional(),
  portionMultiplier: z.number().positive().max(20).optional(),
  localDate: DateSchema.optional(),
  localTime: TimeSchema.optional(),
});

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const ctx = await requireApiUser();
    const { id } = await params;
    return NextResponse.json({ meal: await getMeal(ctx.db, ctx.userId, id) });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const ctx = await requireApiUser();
    const { id } = await params;
    const body = Patch.parse(await req.json());
    return NextResponse.json({ meal: await updateMeal(ctx.db, ctx.userId, id, body) });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  try {
    const ctx = await requireApiUser();
    const { id } = await params;
    if (req.nextUrl.searchParams.get("permanent") === "true") {
      await hardDeleteMeal(ctx.db, ctx.userId, id);
      return NextResponse.json({ ok: true, permanent: true });
    }
    await softDeleteMeal(ctx.db, ctx.userId, id);
    return NextResponse.json({ ok: true, undoable: true });
  } catch (err) {
    return errorResponse(err);
  }
}
