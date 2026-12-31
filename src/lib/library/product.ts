import { NUTRIENT_KEYS, isNutrientKey, type NutrientKey } from "@/lib/nutrients/registry";
import { roundNutrient, toCanonicalUnit } from "@/lib/nutrients/units";
import type { NutrientMap } from "@/lib/nutrition/types";
import { parseServingText } from "./amount";
import type { FoodDataSource, Serving } from "./types";

/** An unsaved food read from a label, barcode or database, waiting for the person to check it. */
export interface FoodDraftData extends Serving {
  name: string;
  brand: string | null;
  barcode: string | null;
  dataSource: FoodDataSource;
  sourceDetail: Record<string, string | number | null>;
  nutrients: NutrientMap;
  /** Things worth a second look before saving. */
  warnings: string[];
  photoId?: string | null;
}

/** GTIN check digit (EAN-8, UPC-A, EAN-13, GTIN-14): catches misreads and typing slips. */
export function isValidBarcode(code: string): boolean {
  if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(code)) return false;
  const digits = [...code].map(Number);
  const check = digits.pop()!;
  const sum = digits.reverse().reduce((s, d, i) => s + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** The short UPC-E code on small packages stands for a full UPC-A number. */
export function expandUpcE(code: string): string | null {
  const m = code.match(/^([01])(\d{6})(\d)$/);
  if (!m) return null;
  const [, system, d, check] = m;
  const last = d[5];
  const body = "012".includes(last) ? `${d.slice(0, 2)}${last}0000${d.slice(2, 5)}` : last === "3" ? `${d.slice(0, 3)}00000${d.slice(3, 5)}` : last === "4" ? `${d.slice(0, 4)}00000${d[4]}` : `${d.slice(0, 5)}0000${last}`;
  const full = `${system}${body}${check}`;
  return isValidBarcode(full) ? full : null;
}

/** UPC-A and its zero-padded EAN-13 form are the same product. */
export function canonicalBarcode(code: string): string {
  const digits = code.replace(/\D/g, "");
  return digits.length === 13 && digits.startsWith("0") ? digits.slice(1) : digits;
}

const LABEL_KEYS: Record<string, NutrientKey> = {
  energy: "calories", kcal: "calories", total_fat: "fat", total_carbohydrate: "carbs", total_carbohydrates: "carbs", carbohydrate: "carbs", carbohydrates: "carbs",
  dietary_fiber: "fiber", fibre: "fiber", total_sugars: "sugar", total_sugar: "sugar", sugars: "sugar", added_sugars: "added_sugar", vitamin_b1: "thiamin", thiamine: "thiamin", vitamin_b2: "riboflavin",
  vitamin_b3: "niacin", vitamin_b5: "pantothenic_acid", folic_acid: "folate", cobalamin: "vitamin_b12", omega_3: "omega3",
};

/** Printed nutrient rows to canonical units. Anything unrecognised or unconvertible stays unknown. */
export function labelRows(rows: { key: string; value: number; unit: string }[], source: "label" | "database" = "label"): NutrientMap {
  const out: NutrientMap = {};
  for (const r of rows) {
    const raw = r.key.trim().toLowerCase().replace(/[\s-]+/g, "_");
    const key = isNutrientKey(raw) ? raw : LABEL_KEYS[raw];
    if (!key || out[key] || !Number.isFinite(r.value) || r.value < 0) continue;
    const unit = key === "calories" && /^(cal|calories|kcal)?$/i.test(r.unit.trim()) ? "kcal" : r.unit;
    const value = toCanonicalUnit(key, r.value, unit);
    if (value !== null) out[key] = { value: roundNutrient(value), source };
  }
  return out;
}

export const NO_WEIGHT = "No serving weight was found, so amounts in grams can't be used until you add one.";

/** Arithmetic checks that catch most misread labels. */
export function labelWarnings(n: NutrientMap, serving: Serving): string[] {
  const v = (k: NutrientKey) => n[k]?.value ?? null;
  const out: string[] = [];
  const [kcal, p, c, f] = [v("calories"), v("protein"), v("carbs"), v("fat")];
  if (kcal !== null && p !== null && c !== null && f !== null) {
    const expected = 4 * p + 4 * c + 9 * f;
    // Fiber and sugar alcohols carry fewer calories than other carbs, so allow for them.
    const low = expected - 4 * c * 0.6;
    if (kcal > expected * 1.2 + 15 || kcal < Math.min(low, expected * 0.8) - 15) out.push(`Calories (${kcal}) don't fit the protein, carbs and fat (about ${Math.round(expected)}). Check those four.`);
  } else {
    const missing = Object.entries({ calories: kcal, protein: p, carbs: c, fat: f }).flatMap(([name, value]) => (value === null ? [name] : []));
    out.push(`Not found: ${missing.join(", ")}. The other numbers may be in the wrong rows, so check them all.`);
  }
  const parts: [NutrientKey, NutrientKey, string][] = [["saturated_fat", "fat", "Saturated fat is more than total fat."], ["sugar", "carbs", "Sugar is more than total carbs."], ["fiber", "carbs", "Fiber is more than total carbs."], ["added_sugar", "sugar", "Added sugar is more than total sugar."]];
  for (const [part, whole, text] of parts) {
    const a = v(part);
    const b = v(whole);
    if (a !== null && b !== null && a > b + 0.5) out.push(text);
  }
  if (serving.servingGrams !== null && p !== null && c !== null && f !== null && p + c + f > serving.servingGrams * 1.1 + 1) out.push("The nutrients weigh more than the serving. Check the serving size.");
  if (serving.servingGrams === null && serving.servingMl === null) out.push(NO_WEIGHT);
  return out;
}

const OFF_FIELDS: Partial<Record<NutrientKey, string>> = {
  protein: "proteins", carbs: "carbohydrates", fat: "fat", saturated_fat: "saturated-fat", fiber: "fiber", sugar: "sugars", added_sugar: "added-sugars",
  vitamin_a: "vitamin-a", vitamin_c: "vitamin-c", vitamin_d: "vitamin-d", vitamin_e: "vitamin-e", vitamin_k: "vitamin-k", thiamin: "vitamin-b1", riboflavin: "vitamin-b2", niacin: "vitamin-pp",
  pantothenic_acid: "pantothenic-acid", vitamin_b6: "vitamin-b6", biotin: "biotin", folate: "vitamin-b9", vitamin_b12: "vitamin-b12", choline: "choline", calcium: "calcium", iron: "iron",
  magnesium: "magnesium", potassium: "potassium", sodium: "sodium", zinc: "zinc", phosphorus: "phosphorus", selenium: "selenium", copper: "copper", manganese: "manganese", iodine: "iodine", omega3: "omega-3-fat",
};

export interface OffProduct {
  code?: string;
  product_name?: string;
  brands?: string;
  serving_size?: string;
  serving_quantity?: number | string;
  serving_quantity_unit?: string;
  nutriments?: Record<string, unknown>;
}

const numeric = (v: unknown): number | null => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) || Number(v) < 0 ? null : Number(v));

/** Open Food Facts stores mass nutrients in grams per 100 g (or 100 ml). */
export function fromOpenFoodFacts(p: OffProduct, barcode: string): FoodDraftData | null {
  const n = p.nutriments ?? {};
  const read = parseServingText(p.serving_size);
  const quantity = numeric(p.serving_quantity);
  const liquid = (p.serving_quantity_unit ?? "").toLowerCase() === "ml" || (read.servingMl !== null && read.servingGrams === null);
  const size = quantity || (liquid ? read.servingMl : read.servingGrams);
  const nutrients: NutrientMap = {};
  for (const key of NUTRIENT_KEYS) {
    const field = key === "calories" ? "energy-kcal" : OFF_FIELDS[key];
    const per100 = field ? numeric(n[`${field}_100g`]) : null;
    if (per100 === null) continue;
    const value = toCanonicalUnit(key, per100, key === "calories" ? "kcal" : "g");
    if (value !== null) nutrients[key] = { value: roundNutrient((value * (size || 100)) / 100), source: "database" };
  }
  const name = p.product_name?.trim().slice(0, 120);
  if (!name && Object.keys(nutrients).length === 0) return null;
  const serving: Serving = {
    servingLabel: (size ? p.serving_size?.trim() || `${size} ${liquid ? "ml" : "g"}` : "100 g").slice(0, 80),
    servingAmount: size ? read.servingAmount : null,
    servingUnit: size ? read.servingUnit : null,
    servingGrams: liquid ? read.servingGrams : size || 100,
    servingMl: liquid ? size || null : read.servingMl,
  };
  const warnings = ["This came from a public product database that anyone can edit. Compare it with the package."];
  if (!size) warnings.push("No serving size was listed, so these numbers are for 100 g.");
  return {
    ...serving,
    name: name || "Unnamed product",
    brand: p.brands?.split(",")[0]?.trim().slice(0, 80) || null,
    barcode,
    dataSource: "barcode",
    sourceDetail: { database: "Open Food Facts", barcode },
    nutrients,
    warnings: [...warnings, ...labelWarnings(nutrients, serving)],
  };
}
