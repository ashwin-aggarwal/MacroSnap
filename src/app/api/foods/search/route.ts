import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { errorResponse } from "@/lib/http/errors";
import { searchBundledFoods } from "@/lib/food-db/search";
import { cacheFoodReference, searchUsda } from "@/lib/food-db/usda";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

/** Search the nutrition database (bundled USDA set, then the USDA API when a key exists). */
export async function GET(req: NextRequest) {
  try {
    const ctx = await requireApiUser();
    const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
    if (q.length < 2) return NextResponse.json({ results: [] });
    let results = searchBundledFoods(q, 10);
    const key = env().USDA_FDC_API_KEY;
    if (key && ctx.admin && req.nextUrl.searchParams.get("remote") === "true") {
      try {
        const remote = await searchUsda(q, key, 5);
        for (const r of remote) await cacheFoodReference(ctx.admin, r);
        const seen = new Set(results.map((r) => r.id));
        results = [...results, ...remote.filter((r) => !seen.has(r.id))];
      } catch {
        // best effort
      }
    }
    return NextResponse.json({ results: results.map((r) => ({ id: r.id, description: r.description, category: r.category, source: r.source, score: r.score, per100g: r.per100g, portions: r.portions })) });
  } catch (err) {
    return errorResponse(err);
  }
}
