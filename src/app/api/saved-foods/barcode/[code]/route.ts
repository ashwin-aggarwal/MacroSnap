import { NextResponse, type NextRequest } from "next/server";
import { errorResponse, HttpError } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/ratelimit";
import { lookupBarcode } from "@/lib/library/barcode";
import { recordLookups } from "@/lib/library/lookups";
import { canonicalBarcode, isValidBarcode } from "@/lib/library/product";
import { displayName } from "@/lib/library/types";
import { listSavedFoods } from "@/lib/saved-foods/service";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

/** Identify a product: the person's own foods first, then the kept copy, then Open Food Facts. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  try {
    const ctx = await requireApiUser();
    const { code } = await params;
    if (!isValidBarcode(code)) throw new HttpError(400, "That is not a valid barcode number. Check the digits.", "bad_barcode");
    const barcode = canonicalBarcode(code);
    const own = (await listSavedFoods(ctx.db, ctx.userId)).find((f) => f.barcode === barcode);
    if (own) {
      await recordLookups(ctx.admin, ctx.userId, "barcode", ["library"]);
      return NextResponse.json({ existing: { id: own.id, name: displayName(own) }, draft: null });
    }
    const rl = await rateLimit(ctx.admin, `barcode:${ctx.userId}`, 20, 60);
    if (!rl.ok) throw new HttpError(429, "Too many lookups. Try again in a moment.", "rate_limited");
    const { draft, via } = await lookupBarcode(ctx.admin, barcode);
    await recordLookups(ctx.admin, ctx.userId, "barcode", [draft ? via : "unknown"]);
    return NextResponse.json({ existing: null, draft });
  } catch (err) {
    return errorResponse(err);
  }
}
