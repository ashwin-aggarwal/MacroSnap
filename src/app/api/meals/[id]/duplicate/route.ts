import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/http/errors";
import { duplicateMeal } from "@/lib/meals/service";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireApiUser();
    const { id } = await params;
    const body = z.object({ eatenAt: z.string().datetime({ offset: true }).optional() }).parse(await req.json().catch(() => ({})));
    const meal = await duplicateMeal(ctx.db, ctx.userId, id, body.eatenAt ? new Date(body.eatenAt) : new Date(), ctx.timeZone);
    return NextResponse.json({ meal }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
