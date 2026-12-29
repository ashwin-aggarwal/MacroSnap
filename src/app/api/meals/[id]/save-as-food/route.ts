import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/http/errors";
import { saveMealAsFood } from "@/lib/saved-foods/service";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireApiUser();
    const { id } = await params;
    const body = z.object({ name: z.string().min(1).max(120).optional(), kind: z.enum(["food", "recipe", "meal", "restaurant", "supplement"]).optional() }).parse(await req.json().catch(() => ({})));
    const food = await saveMealAsFood(ctx.db, ctx.userId, id, body.name, body.kind ?? "meal");
    return NextResponse.json({ food }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
