import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { MAX_DOCUMENT_FOODS } from "@/lib/ai/schema";
import { saveDocumentFoods } from "@/lib/documents/service";
import { errorResponse } from "@/lib/http/errors";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

const Body = z.object({ rows: z.array(z.number().int().nonnegative()).min(1).max(MAX_DOCUMENT_FOODS) });

/** Add the ticked foods to the library. No AI is used. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireApiUser();
    const { rows } = Body.parse(await req.json());
    return NextResponse.json({ foods: await saveDocumentFoods(ctx.db, ctx.userId, z.string().uuid().parse((await params).id), rows) }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
