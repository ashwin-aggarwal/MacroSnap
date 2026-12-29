import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/http/errors";
import { labelPhotoUrl, listVersions } from "@/lib/saved-foods/service";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

/** Earlier versions of a food, and its label photo when one was kept. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireApiUser();
    const { id } = await params;
    const [versions, photoUrl] = await Promise.all([listVersions(ctx.db, ctx.userId, id), labelPhotoUrl(ctx.db, ctx.userId, id)]);
    return NextResponse.json({ versions, photoUrl });
  } catch (err) {
    return errorResponse(err);
  }
}
