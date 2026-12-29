import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse, HttpError } from "@/lib/http/errors";
import { isValidTimeZone } from "@/lib/time";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

const Patch = z.object({ timezone: z.string().max(64).optional(), display_name: z.string().max(60).nullable().optional(), onboarding_completed: z.boolean().optional() });

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await requireApiUser();
    const body = Patch.parse(await req.json());
    if (body.timezone && !isValidTimeZone(body.timezone)) throw new HttpError(400, "Unknown time zone", "validation");
    const { data, error } = await ctx.db.from("profiles").update(body).eq("id", ctx.userId).select("*").single();
    if (error) throw new Error(error.message);
    return NextResponse.json({ profile: data });
  } catch (err) {
    return errorResponse(err);
  }
}
