import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/http/errors";
import { applyPreset } from "@/lib/dashboard/repo";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireApiUser();
    const { preset } = z.object({ preset: z.enum(["minimal", "macros", "micronutrients", "journal", "full"]) }).parse(await req.json());
    return NextResponse.json({ layout: await applyPreset(ctx.db, ctx.userId, preset) });
  } catch (err) {
    return errorResponse(err);
  }
}
