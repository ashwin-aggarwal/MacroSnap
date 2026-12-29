import { NUTRIENT_KEYS, type NutrientKey } from "@/lib/nutrients/registry";
import { roundNutrient } from "@/lib/nutrients/units";
import {
  SOURCE_RANK,
  type AggregatedNutrient,
  type AggregatedTotals,
  type IngredientInput,
  type NutrientMap,
  type NutrientNumbers,
  type NutrientSource,
} from "./types";

/**
 * Deterministic nutrition arithmetic. No AI is involved anywhere in this file.
 */

/** Scale per-100 g database values to a gram amount. Unknown stays unknown. */
export function scalePer100g(per100g: NutrientNumbers, grams: number, source: NutrientSource = "database"): NutrientMap {
  const out: NutrientMap = {};
  if (!Number.isFinite(grams) || grams < 0) return out;
  for (const key of NUTRIENT_KEYS) {
    const v = per100g[key];
    if (typeof v === "number" && Number.isFinite(v)) {
      out[key] = { value: roundNutrient((v * grams) / 100), source };
    }
  }
  return out;
}

/** Multiply every known value by a factor (serving adjustments, "I ate half"). */
export function scaleNutrients(map: NutrientMap, factor: number): NutrientMap {
  const out: NutrientMap = {};
  if (!Number.isFinite(factor) || factor < 0) return map;
  for (const key of Object.keys(map) as NutrientKey[]) {
    const nv = map[key];
    if (!nv) continue;
    out[key] = { value: nv.value === null ? null : roundNutrient(nv.value * factor), source: nv.source };
  }
  return out;
}

function weakerSource(a: NutrientSource, b: NutrientSource): NutrientSource {
  return SOURCE_RANK[a] <= SOURCE_RANK[b] ? a : b;
}

/**
 * Aggregate ingredient nutrients into meal totals. Coverage is weighted by
 * ingredient grams when grams are known for all ingredients, otherwise by count.
 */
export function aggregateIngredients(ingredients: IngredientInput[]): AggregatedTotals {
  const active = ingredients.filter((i) => i.included !== false);
  const allGramsKnown = active.length > 0 && active.every((i) => typeof i.grams === "number" && i.grams > 0);
  const totalWeight = allGramsKnown ? active.reduce((s, i) => s + (i.grams ?? 0), 0) : active.length;
  const totals: AggregatedTotals = {};

  for (const key of NUTRIENT_KEYS) {
    let sum = 0;
    let knownWeight = 0;
    let knownCount = 0;
    let source: NutrientSource | null = null;
    for (const ing of active) {
      const nv = ing.nutrients[key];
      const weight = allGramsKnown ? (ing.grams ?? 0) : 1;
      if (nv && nv.value !== null && Number.isFinite(nv.value)) {
        sum += nv.value;
        knownWeight += weight;
        knownCount += 1;
        source = source === null ? nv.source : weakerSource(source, nv.source);
      }
    }
    const agg: AggregatedNutrient = {
      value: knownCount === 0 ? null : roundNutrient(sum),
      coverage: totalWeight > 0 ? Math.min(1, knownWeight / totalWeight) : 0,
      source: source ?? "unknown",
      knownCount,
      totalCount: active.length,
    };
    if (knownCount > 0 || active.length > 0) totals[key] = agg;
  }
  return totals;
}

/** Apply a whole-meal portion multiplier (e.g. 0.5 for "I only ate half"). */
export function scaleTotals(totals: AggregatedTotals, factor: number): AggregatedTotals {
  const out: AggregatedTotals = {};
  for (const key of Object.keys(totals) as NutrientKey[]) {
    const t = totals[key];
    if (!t) continue;
    out[key] = { ...t, value: t.value === null ? null : roundNutrient(t.value * factor) };
  }
  return out;
}

/** Sum several meal totals (a day, a week). Unknown stays unknown when nothing is known. */
export function sumTotals(list: AggregatedTotals[]): AggregatedTotals {
  const out: AggregatedTotals = {};
  for (const key of NUTRIENT_KEYS) {
    let sum = 0;
    let known = 0;
    let coverageSum = 0;
    let count = 0;
    let source: NutrientSource | null = null;
    for (const totals of list) {
      const t = totals[key];
      if (!t) {
        count += 1;
        continue;
      }
      count += 1;
      coverageSum += t.coverage;
      if (t.value !== null) {
        sum += t.value;
        known += 1;
        source = source === null ? t.source : weakerSource(source, t.source);
      }
    }
    if (count === 0) continue;
    out[key] = {
      value: known === 0 ? null : roundNutrient(sum),
      coverage: count === 0 ? 0 : coverageSum / count,
      source: source ?? "unknown",
      knownCount: known,
      totalCount: count,
    };
  }
  return out;
}

/** Read a total as a plain number or null. */
export function totalValue(totals: AggregatedTotals | null | undefined, key: NutrientKey): number | null {
  const t = totals?.[key];
  return t && t.value !== null ? t.value : null;
}

/** Coverage (0..1) for a nutrient in a totals object. */
export function totalCoverage(totals: AggregatedTotals | null | undefined, key: NutrientKey): number {
  return totals?.[key]?.coverage ?? 0;
}

/** Percent of a reference value, or null when unknown. */
export function percentOfReference(value: number | null, reference: number | null | undefined): number | null {
  if (value === null || !reference || reference <= 0) return null;
  return Math.round((value / reference) * 1000) / 10;
}

/** Convert the stored jsonb totals (loosely typed) into AggregatedTotals. */
export function parseTotals(raw: unknown): AggregatedTotals {
  const out: AggregatedTotals = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!(NUTRIENT_KEYS as readonly string[]).includes(k) || !v || typeof v !== "object") continue;
    const o = v as Record<string, unknown>;
    out[k as NutrientKey] = {
      value: typeof o.value === "number" ? o.value : null,
      coverage: typeof o.coverage === "number" ? o.coverage : 0,
      source: (typeof o.source === "string" ? o.source : "unknown") as NutrientSource,
      knownCount: typeof o.knownCount === "number" ? o.knownCount : 0,
      totalCount: typeof o.totalCount === "number" ? o.totalCount : 0,
    };
  }
  return out;
}

/** Convert a NutrientMap into plain numbers (nulls dropped). */
export function mapToNumbers(map: NutrientMap): NutrientNumbers {
  const out: NutrientNumbers = {};
  for (const key of Object.keys(map) as NutrientKey[]) {
    const nv = map[key];
    if (nv && nv.value !== null) out[key] = nv.value;
  }
  return out;
}

/** Convert plain numbers into a NutrientMap with one source. */
export function numbersToMap(nums: NutrientNumbers, source: NutrientSource): NutrientMap {
  const out: NutrientMap = {};
  for (const key of Object.keys(nums) as NutrientKey[]) {
    const v = nums[key];
    if (typeof v === "number" && Number.isFinite(v)) out[key] = { value: v, source };
  }
  return out;
}

/** Merge two nutrient maps, preferring the higher-trust source per nutrient. */
export function mergeNutrientMaps(base: NutrientMap, overlay: NutrientMap): NutrientMap {
  const out: NutrientMap = { ...base };
  for (const key of Object.keys(overlay) as NutrientKey[]) {
    const o = overlay[key];
    if (!o || o.value === null) continue;
    const b = out[key];
    if (!b || b.value === null || SOURCE_RANK[o.source] >= SOURCE_RANK[b.source]) out[key] = o;
  }
  return out;
}
