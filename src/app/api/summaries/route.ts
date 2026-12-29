import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/http/errors";
import { DateSchema } from "@/lib/http/schemas";
import { getSummary } from "@/lib/summaries/service";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Query = z.object({ kind: z.enum(["daily", "weekly", "monthly"]).default("daily"), date: DateSchema.optional(), mode: z.enum(["deterministic", "local", "cloud"]).optional() });

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireApiUser();
    const q = Query.parse(Object.fromEntries(req.nextUrl.searchParams));
    const mode = q.mode ?? (ctx.prefs.summary_mode === "cloud" && ctx.prefs.cloud_summaries_opt_in ? "cloud" : ctx.prefs.summary_mode === "local" ? "local" : "deterministic");
    const summary = await getSummary(ctx.db, ctx.admin, {
      userId: ctx.userId,
      kind: q.kind,
      date: q.date ?? ctx.today,
      today: ctx.today,
      mode,
      options: { referenceSystem: ctx.prefs.reference_system, customTargets: ctx.customTargets, enabledNutrients: ctx.enabledNutrients, showCalories: ctx.prefs.show_calories },
      timeZone: ctx.timeZone,
      dataRevision: ctx.profile.data_revision,
    });
    return NextResponse.json({ summary });
  } catch (err) {
    return errorResponse(err);
  }
}
