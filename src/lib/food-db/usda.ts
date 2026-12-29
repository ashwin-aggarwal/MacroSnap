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
    score: Math.max(0.3, 0.75 - i * 0.08),
    per100g: toPer100g(f),
    portions: toPortions(f),
  }));
}

/** Persist a USDA result into food_references so ingredient foreign keys resolve. */
export async function cacheFoodReference(admin: Db, match: FoodMatch): Promise<void> {
  await admin.from("food_references").upsert(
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
}
