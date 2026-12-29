import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/http/errors";
import { correctMeal } from "@/lib/meals/log";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireApiUser();
    const { id } = await params;
    const { text } = z.object({ text: z.string().min(2).max(500) }).parse(await req.json());
    const result = await correctMeal(ctx, id, text);
    return NextResponse.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
