import "server-only";
import type { Db } from "@/lib/supabase/server";
import { NUTRIENT_LIST, type NutrientKey } from "@/lib/nutrients/registry";
import { toCanonicalUnit } from "@/lib/nutrients/units";
import type { NutrientNumbers } from "@/lib/nutrition/types";
import type { FoodMatch } from "./search";

/**
 * Optional USDA FoodData Central API lookup, used only when the bundled
 * dataset has no acceptable match and USDA_FDC_API_KEY is configured.
 * Results are cached in food_references so each food is fetched once.
 */
const BASE = "https://api.nal.usda.gov/fdc/v1";

interface FdcFood {
  fdcId: number;
  description: string;
  dataType?: string;
  foodCategory?: string;
  foodNutrients?: { nutrientId?: number; nutrientNumber?: string; unitName?: string; value?: number; nutrient?: { id: number; unitName: string } ; amount?: number }[];
  foodPortions?: { gramWeight?: number; portionDescription?: string; measureUnit?: { name?: string }; amount?: number; modifier?: string }[];
  servingSize?: number;
  servingSizeUnit?: string;
}

function toPer100g(food: FdcFood): NutrientNumbers {
  const out: NutrientNumbers = {};
  const byId = new Map<number, { value: number; unit: string }>();
  for (const n of food.foodNutrients ?? []) {
    const id = n.nutrientId ?? n.nutrient?.id;
    const value = n.value ?? n.amount;
    const unit = n.unitName ?? n.nutrient?.unitName ?? "";
    if (typeof id === "number" && typeof value === "number") byId.set(id, { value, unit });
  }
  for (const def of NUTRIENT_LIST) {
    if (def.key === "omega3") {
      let sum = 0;
      let any = false;
      for (const id of def.usdaNutrientIds) {
        const v = byId.get(id);
        if (v) {
          const c = toCanonicalUnit("omega3", v.value, v.unit);
          if (c !== null) {
            sum += c;
            any = true;
          }
        }
      }
      if (any) out.omega3 = sum;
      continue;
    }
    for (const id of def.usdaNutrientIds) {
      const v = byId.get(id);
      if (v) {
        const c = toCanonicalUnit(def.key as NutrientKey, v.value, v.unit);
        if (c !== null) {
          out[def.key] = c;
          break;
        }
      }
    }
  }
  return out;
}

function toPortions(food: FdcFood): { label: string; grams: number }[] {
  const out: { label: string; grams: number }[] = [];
  for (const p of food.foodPortions ?? []) {
    if (!p.gramWeight) continue;
    const label = p.portionDescription || [p.amount, p.measureUnit?.name, p.modifier].filter(Boolean).join(" ");
    if (label) out.push({ label, grams: p.gramWeight });
    if (out.length >= 6) break;
  }
  if (out.length === 0 && food.servingSize && food.servingSizeUnit?.toLowerCase() === "g") out.push({ label: "1 serving", grams: food.servingSize });
  return out;
}

/** USDA returns results in relevance order; turn the position into a score. */
const rankScore = (i: number) => Math.max(0.3, 0.75 - i * 0.08);

export async function searchUsda(query: string, apiKey: string, limit = 5): Promise<FoodMatch[]> {
  const url = `${BASE}/foods/search?api_key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query: query.slice(0, 100), pageSize: limit, dataType: ["Foundation", "SR Legacy", "Survey (FNDDS)"] }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`USDA API error ${res.status}`);
  const json = (await res.json()) as { foods?: FdcFood[] };
  return (json.foods ?? []).map((f, i) => ({
    id: `fdc-${f.fdcId}`,
    description: f.description,
    category: f.foodCategory ?? null,
    source: "usda_fdc",
    score: rankScore(i),
    per100g: toPer100g(f),
    portions: toPortions(f),
  }));
}

const QUERY_TTL_DAYS = 90;

/** USDA search answered from our own copy when the same words were looked up before (including "nothing found"). */
export async function lookupUsda(admin: Db, query: string, apiKey: string, limit = 5): Promise<FoodMatch[]> {
  const key = query.toLowerCase().replace(/\s+/g, " ").trim().slice(0, 100);
  if (!key) return [];
  const { data: cached } = await admin.from("usda_queries").select("food_ids, fetched_at").eq("query", key).maybeSingle();
  const fromCache = async (): Promise<FoodMatch[]> => {
    if (!cached?.food_ids.length) return [];
    const { data } = await admin.from("food_references").select("*").in("id", cached.food_ids);
    const byId = new Map((data ?? []).map((r) => [r.id, r]));
    return cached.food_ids.flatMap((id, i) => {
      const r = byId.get(id);
      return r ? [{ id, description: r.description, category: r.category, source: r.source, score: rankScore(i), per100g: r.per_100g as NutrientNumbers, portions: r.portions as FoodMatch["portions"], via: "cache" as const }] : [];
    }).slice(0, limit);
  };
  if (cached && Date.now() - Date.parse(cached.fetched_at) < QUERY_TTL_DAYS * 86_400_000) return fromCache();
  let found: FoodMatch[];
  try {
    found = await searchUsda(query, apiKey, 5);
  } catch (err) {
    // An old answer beats none when USDA is unreachable.
    if (cached) return fromCache();
    throw err;
  }
  for (const f of found) await cacheFoodReference(admin, f);
  await admin.from("usda_queries").upsert({ query: key, food_ids: found.map((f) => f.id), fetched_at: new Date().toISOString() });
  return found.slice(0, limit).map((f) => ({ ...f, via: "online" as const }));
}

/** Persist a USDA result into food_references so ingredient foreign keys resolve. */
async function cacheFoodReference(admin: Db, match: FoodMatch): Promise<void> {
  const { error } = await admin.from("food_references").upsert(
    {
      id: match.id,
      source: match.source,
      source_id: match.id.replace("fdc-", ""),
      description: match.description,
      category: match.category,
      per_100g: match.per100g,
      portions: match.portions,
      data_type: "usda_fdc",
      fetched_at: new Date().toISOString(),
    },
    { onConflict: "id" },
  );
  if (error) throw new Error(`Could not keep the USDA result: ${error.message}`);
}
