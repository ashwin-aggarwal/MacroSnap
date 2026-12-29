import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse, HttpError } from "@/lib/http/errors";
import { removeAllPhotos } from "@/lib/photos/storage";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

/** Permanently delete the account: photos, all rows (cascade) and the auth user. */
export async function DELETE(req: NextRequest) {
  try {
    const ctx = await requireApiUser();
    const { confirm } = z.object({ confirm: z.string() }).parse(await req.json());
    if (confirm !== "DELETE") throw new HttpError(400, 'Type DELETE to confirm', "validation");
    // Files first: if this fails nothing else is deleted and the user can retry.
    await removeAllPhotos(ctx.db, ctx.userId);
    const { error } = await ctx.db.rpc("delete_own_account");
    if (error) throw new Error(error.message);
    await ctx.db.auth.signOut();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
