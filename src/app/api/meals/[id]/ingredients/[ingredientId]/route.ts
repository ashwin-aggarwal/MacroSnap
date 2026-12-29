import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/http/errors";
import { chooseSavedFood } from "@/lib/meals/log";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

/** Say which saved food an ingredient was (or none of them, with null). No AI call is made. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string; ingredientId: string }> }) {
  try {
    const ctx = await requireApiUser();
    const { id, ingredientId } = await params;
    const { savedFoodId } = z.object({ savedFoodId: z.string().uuid().nullable() }).parse(await req.json());
    return NextResponse.json({ meal: await chooseSavedFood(ctx, id, ingredientId, savedFoodId) });
  } catch (err) {
    return errorResponse(err);
  }
}
