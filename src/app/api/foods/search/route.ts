import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { errorResponse } from "@/lib/http/errors";
import { searchBundledFoods } from "@/lib/food-db/search";
import { lookupUsda } from "@/lib/food-db/usda";
import { scaleServing } from "@/lib/library/amount";
import { words } from "@/lib/library/match";
import { displayName } from "@/lib/library/types";
import { listSavedFoods } from "@/lib/saved-foods/service";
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
    if (key && ctx.admin && (req.nextUrl.searchParams.get("remote") === "true" || (results[0]?.score ?? 0) < 0.5)) {
      try {
        const remote = await lookupUsda(ctx.admin, q, key, 5);
        const seen = new Set(results.map((r) => r.id));
        results = [...results, ...remote.filter((r) => !seen.has(r.id))];
      } catch {
        // best effort
      }
    }
    const wanted = words(q);
    const own = (await listSavedFoods(ctx.db, ctx.userId))
      .filter((f) => {
        const have = words([f.name, f.brand ?? "", ...f.aliases].join(" "));
        return wanted.every((w) => have.some((h) => h.startsWith(w)));
      })
      .slice(0, 6)
      .map((f) => ({ id: f.id, name: displayName(f), version: f.version, servingLabel: f.servingLabel, ...scaleServing(f, 1) }));
    return NextResponse.json({ own, results: results.map((r) => ({ id: r.id, description: r.description, category: r.category, source: r.source, score: r.score, per100g: r.per100g, portions: r.portions })) });
  } catch (err) {
    return errorResponse(err);
  }
}
