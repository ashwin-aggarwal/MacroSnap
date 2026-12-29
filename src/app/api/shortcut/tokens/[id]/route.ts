import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/http/errors";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

/** Revoke a credential (kept for audit, no longer accepted). */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireApiUser();
    const { id } = await params;
    const { error } = await ctx.db.from("shortcut_credentials").update({ revoked_at: new Date().toISOString() }).eq("id", id).eq("user_id", ctx.userId);
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
