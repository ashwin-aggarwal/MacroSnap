import { NextResponse, type NextRequest } from "next/server";
import { runDiagnostics } from "@/lib/diagnostics";
import { errorResponse } from "@/lib/http/errors";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireApiUser();
    return NextResponse.json({ items: await runDiagnostics(ctx, { probeAi: req.nextUrl.searchParams.get("probe") === "true" }) });
  } catch (err) {
    return errorResponse(err);
  }
}
