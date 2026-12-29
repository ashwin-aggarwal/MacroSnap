import { NUTRIENTS, type NutrientKey, type NutrientUnit } from "./registry";

/** Mass units convertible to grams. */
const MASS_TO_GRAMS: Record<string, number> = {
  g: 1,
  gram: 1,
  grams: 1,
  kg: 1000,
  mg: 0.001,
  mcg: 0.000001,
  µg: 0.000001,
  ug: 0.000001,
  oz: 28.349523125,
  ounce: 28.349523125,
  ounces: 28.349523125,
  lb: 453.59237,
  lbs: 453.59237,
  pound: 453.59237,
  pounds: 453.59237,
};

/** Volume units to millilitres. Converting to grams needs a density. */
const VOLUME_TO_ML: Record<string, number> = {
  ml: 1,
  milliliter: 1,
  millilitre: 1,
  l: 1000,
  liter: 1000,
  litre: 1000,
  tsp: 4.92892,
  teaspoon: 4.92892,
  teaspoons: 4.92892,
  tbsp: 14.7868,
  tablespoon: 14.7868,
  tablespoons: 14.7868,
  "fl oz": 29.5735,
  floz: 29.5735,
  cup: 236.588,
  cups: 236.588,
  pint: 473.176,
  quart: 946.353,
};

const NUTRIENT_UNIT_TO_BASE: Record<NutrientUnit, number> = { kcal: 1, g: 1, mg: 0.001, mcg: 0.000001 };

export function normalizeUnit(unit: string | null | undefined): string {
  return (unit ?? "").trim().toLowerCase().replace(/\.$/, "");
}

export function isMassUnit(unit: string): boolean {
  return normalizeUnit(unit) in MASS_TO_GRAMS;
}

export function isVolumeUnit(unit: string): boolean {
  return normalizeUnit(unit) in VOLUME_TO_ML;
}

/** Convert a quantity in a mass unit to grams; null when the unit is not a mass unit. */
export function massToGrams(quantity: number, unit: string): number | null {
  const f = MASS_TO_GRAMS[normalizeUnit(unit)];
  return f === undefined ? null : quantity * f;
}

/** Convert a quantity in a volume unit to millilitres; null when not a volume unit. */
export function volumeToMl(quantity: number, unit: string): number | null {
  const f = VOLUME_TO_ML[normalizeUnit(unit)];
  return f === undefined ? null : quantity * f;
}

/**
 * Convert a nutrient amount between units (g, mg, mcg). Returns null when
 * either unit is unknown or the conversion crosses energy/mass.
 */
export function convertNutrientUnit(value: number, from: string, to: NutrientUnit): number | null {
  const f = normalizeUnit(from).replace("µg", "mcg").replace(/^ug$/, "mcg");
  const fromFactor = NUTRIENT_UNIT_TO_BASE[f as NutrientUnit];
  const toFactor = NUTRIENT_UNIT_TO_BASE[to];
  if (fromFactor === undefined || toFactor === undefined) return null;
  if ((f === "kcal") !== (to === "kcal")) return null;
  return (value * fromFactor) / toFactor;
}

/** Convert a nutrient value reported in `unit` into the registry's canonical unit. */
export function toCanonicalUnit(key: NutrientKey, value: number, unit: string): number | null {
  const target = NUTRIENTS[key].unit;
  const u = normalizeUnit(unit);
  if (u === target) return value;
  // Common label conversions for vitamins reported in IU.
  if (u === "iu") {
    if (key === "vitamin_d") return value * 0.025; // 40 IU = 1 mcg
    if (key === "vitamin_a") return value * 0.3; // retinol basis: 1 IU = 0.3 mcg RAE (approximate for retinol)
    if (key === "vitamin_e") return value * 0.67; // natural alpha-tocopherol
    return null;
  }
  return convertNutrientUnit(value, u, target);
}

/** Round to a sensible precision for storage (3 significant decimals max). */
export function roundNutrient(value: number): number {
  if (!Number.isFinite(value)) return value;
  const abs = Math.abs(value);
  if (abs >= 100) return Math.round(value);
  if (abs >= 10) return Math.round(value * 10) / 10;
  if (abs >= 1) return Math.round(value * 100) / 100;
  return Math.round(value * 1000) / 1000;
}
