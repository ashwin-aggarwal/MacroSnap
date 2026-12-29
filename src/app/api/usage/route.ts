import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/http/errors";
import { usageReport } from "@/lib/usage/report";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const ctx = await requireApiUser();
    return NextResponse.json({ usage: await usageReport(ctx.db, ctx.userId, ctx.timeZone, ctx.today), limits: { daily_request_limit: ctx.prefs.daily_request_limit, monthly_spend_limit_usd: Number(ctx.prefs.monthly_spend_limit_usd) } });
  } catch (err) {
    return errorResponse(err);
  }
}
