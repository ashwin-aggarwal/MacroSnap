import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/http/errors";
import { NutrientMapSchema } from "@/lib/http/schemas";
import type { NutrientMap } from "@/lib/nutrition/types";
import { createSavedFood, listSavedFoods } from "@/lib/saved-foods/service";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

export const SavedFoodBody = z.object({
  name: z.string().min(1).max(120),
  kind: z.enum(["food", "recipe", "meal", "restaurant", "supplement"]).default("food"),
  servingLabel: z.string().max(80).default("1 serving"),
  servingGrams: z.number().nonnegative().nullable().default(null),
  servingsPerRecipe: z.number().positive().max(100).default(1),
  notes: z.string().max(1000).nullable().default(null),
  ingredients: z
    .array(z.object({ name: z.string().min(1).max(200), quantity: z.number().nonnegative().nullable().default(null), unit: z.string().max(32).nullable().default(null), grams: z.number().nonnegative().nullable().default(null), foodReferenceId: z.string().max(64).nullable().default(null), nutrients: NutrientMapSchema.default({}) }))
    .max(40)
    .default([]),
  nutrients: NutrientMapSchema.optional(),
  brand: z.string().max(80).nullable().default(null),
  barcode: z.string().regex(/^\d{8,14}$/).nullable().default(null),
  aliases: z.array(z.string().max(80)).max(10).default([]),
  isStaple: z.boolean().default(false),
  isFavorite: z.boolean().default(false),
  servingAmount: z.number().positive().nullable().default(null),
  servingUnit: z.string().max(32).nullable().default(null),
  servingMl: z.number().positive().nullable().default(null),
  dataSource: z.enum(["label", "barcode", "usda", "recipe", "meal", "manual", "document", "web"]).optional(),
  sourceDetail: z.record(z.string().max(40), z.union([z.string().max(600), z.number(), z.null()])).default({}),
  verified: z.boolean().default(false),
  photoId: z.string().uuid().nullable().default(null),
  sourceMealId: z.string().uuid().nullable().default(null),
});

export async function GET() {
  try {
    const ctx = await requireApiUser();
    return NextResponse.json({ foods: await listSavedFoods(ctx.db, ctx.userId) });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireApiUser();
    const body = SavedFoodBody.parse(await req.json());
    const food = await createSavedFood(ctx.db, ctx.userId, { ...body, nutrients: body.nutrients as NutrientMap | undefined, ingredients: body.ingredients.map((i) => ({ ...i, nutrients: i.nutrients as NutrientMap })) });
    return NextResponse.json({ food }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
