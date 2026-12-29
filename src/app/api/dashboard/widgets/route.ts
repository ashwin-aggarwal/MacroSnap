import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/http/errors";
import { addWidget, LayoutWidgetSchema } from "@/lib/dashboard/repo";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

/** Add one widget (also used to pin an insight answer). */
export async function POST(req: NextRequest) {
  try {
    const ctx = await requireApiUser();
    const body = LayoutWidgetSchema.omit({ position: true, id: true }).parse(await req.json());
    return NextResponse.json({ layout: await addWidget(ctx.db, ctx.userId, body) }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
