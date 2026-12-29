import { NextResponse, type NextRequest } from "next/server";
import { errorResponse, HttpError } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/ratelimit";
import { MAX_PHOTOS_PER_MEAL, MAX_UPLOAD_BYTES } from "@/lib/images/process";
import { scanLabel } from "@/lib/meals/log";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Read a nutrition label into a draft for the person to check. Saves nothing to the library. */
export async function POST(req: NextRequest) {
  try {
    const ctx = await requireApiUser();
    const rl = await rateLimit(ctx.admin, `log:${ctx.userId}`, 20, 60);
    if (!rl.ok) throw new HttpError(429, "Too many requests. Try again in a moment.", "rate_limited");
    const files = (await req.formData()).getAll("photos").filter((f): f is File => typeof f !== "string");
    if (files.length > MAX_PHOTOS_PER_MEAL) throw new HttpError(400, `At most ${MAX_PHOTOS_PER_MEAL} photos.`, "too_many_photos");
    if (files.some((f) => f.size > MAX_UPLOAD_BYTES)) throw new HttpError(413, "Each photo must be under 12 MB.", "too_large");
    return NextResponse.json(await scanLabel(ctx, await Promise.all(files.map(async (f) => Buffer.from(await f.arrayBuffer())))));
  } catch (err) {
    return errorResponse(err);
  }
}
