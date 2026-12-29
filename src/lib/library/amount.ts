import { isMassUnit, isVolumeUnit, massToGrams, normalizeUnit, volumeToMl } from "@/lib/nutrients/units";
import { scaleNutrients } from "@/lib/nutrition/math";
import type { NutrientMap } from "@/lib/nutrition/types";
import type { LibraryFood, Serving } from "./types";

/** Deterministic portion arithmetic for saved foods. No AI and no guessed densities. */

const singular = (u: string) => (u.length > 3 ? u.replace(/(ches|shes|xes|sses)$/, (m) => m.slice(0, -2)).replace(/([^s])s$/, "$1") : u);
const unitKey = (u: string | null | undefined) => singular(normalizeUnit(u));
const isMeasure = (u: string) => isMassUnit(u) || isVolumeUnit(u);

/** Millilitres in one serving, from the stated volume or a volume serving unit ("1 cup"). */
function servingMl(s: Serving): number | null {
  if (s.servingMl) return s.servingMl;
  return s.servingAmount && s.servingUnit ? volumeToMl(s.servingAmount, s.servingUnit) : null;
}

function servingGrams(s: Serving): number | null {
  if (s.servingGrams) return s.servingGrams;
  return s.servingAmount && s.servingUnit ? massToGrams(s.servingAmount, s.servingUnit) : null;
}

/** How many servings an amount is, or null when it cannot be worked out from what is known. */
export function servingsFor(food: Serving, quantity: number, unit: string | null): number | null {
  if (!Number.isFinite(quantity) || quantity <= 0) return null;
  const u = unitKey(unit);
  if (u === "serving") return quantity;
  const own = unitKey(food.servingUnit);
  if (u && own && u === own && food.servingAmount) return quantity / food.servingAmount;
  if (!u) {
    // "2 eggs": a bare count only means something when the serving itself is counted.
    if (!own) return quantity;
    return isMeasure(own) || !food.servingAmount ? null : quantity / food.servingAmount;
  }
  const grams = massToGrams(quantity, u);
  if (grams !== null) {
    const per = servingGrams(food);
    return per ? grams / per : null;
  }
  const ml = volumeToMl(quantity, u);
  if (ml !== null) {
    const per = servingMl(food);
    return per ? ml / per : null;
  }
  return null;
}

/** Units the person can pick for this food, all of which convert exactly. */
export function unitsFor(food: Serving): string[] {
  const units = ["serving"];
  const own = normalizeUnit(food.servingUnit);
  if (own && !isMeasure(own) && own !== "serving") units.push(own);
  if (servingGrams(food)) units.push("g", "oz");
  if (servingMl(food)) units.push("ml", "cup", "tbsp", "tsp", "fl oz");
  return units;
}

/** Nutrients, weight and provenance for a number of servings of a saved food. */
export function scaleServing(food: LibraryFood, servings: number): { nutrients: NutrientMap; grams: number | null } {
  const per = servingGrams(food);
  return { nutrients: scaleNutrients(food.nutrients, servings), grams: per === null ? null : Math.round(per * servings * 10) / 10 };
}

const FRACTIONS: Record<string, string> = { "½": "1/2", "⅓": "1/3", "⅔": "2/3", "¼": "1/4", "¾": "3/4", "⅛": "1/8" };

/** "1 1/2", "2/3", "0.5", "1½" as a number. */
export function parseQuantity(text: string): number | null {
  const t = text.replace(/[½⅓⅔¼¾⅛]/g, (c) => ` ${FRACTIONS[c]}`).trim();
  const m = t.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/);
  if (m) return Number(m[3]) === 0 ? null : Number(m[1] ?? 0) + Number(m[2]) / Number(m[3]);
  return /^\d*\.?\d+$/.test(t) ? Number(t) : null;
}

const QTY = "(?:\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d*\\.?\\d+\\s*[½⅓⅔¼¾⅛]?|[½⅓⅔¼¾⅛])";

/** Read a printed serving size such as "2/3 cup (55g)" or "8 fl oz (240 mL)". */
export function parseServingText(text: string | null | undefined): Omit<Serving, "servingLabel"> {
  const out: Omit<Serving, "servingLabel"> = { servingAmount: null, servingUnit: null, servingGrams: null, servingMl: null };
  if (!text) return out;
  const t = text.toLowerCase().replace(/,(\d)/g, ".$1").trim();
  const g = t.match(/(\d*\.?\d+)\s*(?:g|grams?)\b/);
  const ml = t.match(/(\d*\.?\d+)\s*(?:ml|millilit(?:er|re)s?)\b/);
  if (g && Number(g[1]) > 0) out.servingGrams = Number(g[1]);
  if (ml && Number(ml[1]) > 0) out.servingMl = Number(ml[1]);
  const lead = t.replace(/\(.*?\)/g, " ").replace(/^\s*(?:about|approx\.?|serving size:?)\s*/, "").match(new RegExp(`^\\s*(${QTY})\\s*(fl\\.?\\s*oz|[a-z]+)`));
  if (lead) {
    const amount = parseQuantity(lead[1]);
    const unit = lead[2].replace(/fl\.?\s*oz/, "fl oz");
    if (amount && amount > 0) {
      out.servingAmount = Math.round(amount * 1000) / 1000;
      out.servingUnit = unit;
    }
  }
  return out;
}

/**
 * Servings for an ingredient whose portion was estimated or already recorded.
 * Weight first, then the stated amount; a liquid's weight is read as its volume only as a last step.
 */
export function servingsForIngredient(food: Serving, i: { grams: number | null; quantity: number | null; unit: string | null }): { servings: number; note: string | null } | null {
  const perGrams = servingGrams(food);
  if (i.grams && perGrams) return { servings: i.grams / perGrams, note: null };
  const stated = i.quantity ? servingsFor(food, i.quantity, i.unit) : null;
  if (stated) return { servings: stated, note: null };
  const perMl = servingMl(food);
  if (i.grams && perMl) return { servings: i.grams / perMl, note: "Assumed 1 g per ml to convert the weight." };
  return null;
}
