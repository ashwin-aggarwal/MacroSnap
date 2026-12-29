import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/http/errors";
import { getMeal, removePhotoFromMeal } from "@/lib/meals/service";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string; photoId: string }> }) {
  try {
    const ctx = await requireApiUser();
    const { id, photoId } = await params;
    await removePhotoFromMeal(ctx.db, ctx.userId, id, photoId);
    return NextResponse.json({ meal: await getMeal(ctx.db, ctx.userId, id) });
  } catch (err) {
    return errorResponse(err);
  }
}
