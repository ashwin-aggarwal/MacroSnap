import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { listDocuments } from "@/lib/documents/service";
import { loadMealsForExport, toCsvExport, toJsonExport } from "@/lib/export";
import { errorResponse } from "@/lib/http/errors";
import { DateSchema } from "@/lib/http/schemas";
import { listSavedFoods } from "@/lib/saved-foods/service";
import { subLocalDays } from "@/lib/time";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Query = z.object({ format: z.enum(["json", "csv", "csv-ingredients"]).default("json"), start: DateSchema.optional(), end: DateSchema.optional() });

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireApiUser();
    const q = Query.parse(Object.fromEntries(req.nextUrl.searchParams));
    const end = q.end ?? ctx.today;
    const start = q.start ?? subLocalDays(end, 365);
    const meals = await loadMealsForExport(ctx.db, ctx.userId, start, end);
    const stamp = `${start}_to_${end}`;
    if (q.format === "json") {
      const body = JSON.stringify(toJsonExport(meals, { exportedAt: new Date().toISOString(), range: { start, end }, timeZone: ctx.timeZone }, await listSavedFoods(ctx.db, ctx.userId), await listDocuments(ctx.db, ctx.userId)), null, 2);
      return new NextResponse(body, { headers: { "content-type": "application/json", "content-disposition": `attachment; filename="macrosnap-${stamp}.json"`, "cache-control": "private, no-store" } });
    }
    const csv = toCsvExport(meals);
    const which = q.format === "csv" ? csv.meals : csv.ingredients;
    return new NextResponse(which, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="macrosnap-${q.format === "csv" ? "meals" : "ingredients"}-${stamp}.csv"`, "cache-control": "private, no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}
