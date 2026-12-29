import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/http/errors";
import { IngredientInputSchema, MealTypeSchema, toIngredientInput } from "@/lib/http/schemas";
import { confirmPreview } from "@/lib/meals/log";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

const Body = z.object({
  photoIds: z.array(z.string().uuid()).max(4).default([]),
  title: z.string().min(1).max(120),
  mealType: MealTypeSchema.nullable().default(null),
  eatenAt: z.string().datetime({ offset: true }),
  context: z.string().max(1000).nullable().default(null),
  ingredients: z.array(IngredientInputSchema).max(40),
  estimation: z.record(z.string(), z.unknown()).default({}),
  source: z.enum(["photo", "text", "label", "manual"]).default("photo"),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireApiUser();
    const body = Body.parse(await req.json());
    const meal = await confirmPreview(ctx, { ...body, eatenAt: new Date(body.eatenAt), ingredients: body.ingredients.map(toIngredientInput) });
    return NextResponse.json({ meal }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
