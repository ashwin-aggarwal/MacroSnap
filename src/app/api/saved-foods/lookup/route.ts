import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse, HttpError } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/ratelimit";
import { lookupOnWeb } from "@/lib/library/web";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";
export const maxDuration = 90;

const Body = z.object({ query: z.string().trim().min(3).max(80) });

/** Find a restaurant or brand-name food on the web, for the person to check. Saves nothing. */
export async function POST(req: NextRequest) {
  try {
    const ctx = await requireApiUser();
    const { query } = Body.parse(await req.json());
    const rl = await rateLimit(ctx.admin, `lookup:${ctx.userId}`, 5, 60);
    if (!rl.ok) throw new HttpError(429, "Too many lookups. Try again in a moment.", "rate_limited");
    return NextResponse.json(await lookupOnWeb(ctx, query));
  } catch (err) {
    return errorResponse(err);
  }
}
