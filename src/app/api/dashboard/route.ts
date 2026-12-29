import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/http/errors";
import { getLayout, LayoutSchema, saveLayout } from "@/lib/dashboard/repo";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const ctx = await requireApiUser();
    return NextResponse.json({ layout: await getLayout(ctx.db, ctx.userId) });
  } catch (err) {
    return errorResponse(err);
  }
}

/** Persist the whole layout (order, sizes, config, hidden flags). Synchronises across devices. */
export async function PUT(req: NextRequest) {
  try {
    const ctx = await requireApiUser();
    const { widgets } = LayoutSchema.parse(await req.json());
    return NextResponse.json({ layout: await saveLayout(ctx.db, ctx.userId, widgets) });
  } catch (err) {
    return errorResponse(err);
  }
}
