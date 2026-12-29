import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/http/errors";
import { restoreMeal } from "@/lib/meals/service";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireApiUser();
    const { id } = await params;
    return NextResponse.json({ meal: await restoreMeal(ctx.db, ctx.userId, id) });
  } catch (err) {
    return errorResponse(err);
  }
}
