import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/http/errors";
import { retryMeal } from "@/lib/meals/log";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireApiUser();
    const { id } = await params;
    return NextResponse.json({ meal: await retryMeal(ctx, id) });
  } catch (err) {
    return errorResponse(err);
  }
}
