import { SOURCE_LABEL } from "@/lib/format";
import { scaleNutrients } from "@/lib/nutrition/math";
import type { ResolvedIngredient } from "@/lib/nutrition/estimate";
import type { IngredientInput } from "@/lib/nutrition/types";

/** Editable text state for one estimated ingredient. */
export interface Row {
  original: ResolvedIngredient;
  name: string;
  quantity: string;
  unit: string;
  grams: string;
  included: boolean;
}

const asText = (n: number | null) => (n === null ? "" : String(n));

export function parseAmount(text: string): number | null {
  if (!text.trim()) return null;
  const n = Number(text);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function toRow(original: ResolvedIngredient): Row {
  return { original, name: original.name, quantity: asText(original.quantity), unit: original.unit ?? "", grams: asText(original.grams), included: original.included !== false };
}

/** Changing the quantity (same unit) scales the weight with it. */
export function withQuantity(row: Row, quantity: string): Row {
  const q = parseAmount(quantity);
  const o = row.original;
  if (q === null || !o.quantity || !o.grams || row.unit !== (o.unit ?? "")) return { ...row, quantity };
  return { ...row, quantity, grams: String(Math.round(((o.grams * q) / o.quantity) * 10) / 10) };
}

/** How much the amount differs from the estimate; nutrients scale by this. */
function amountFactor(row: Row): number {
  const o = row.original;
  const grams = parseAmount(row.grams);
  if (o.grams) return grams === null ? 1 : grams / o.grams;
  const quantity = parseAmount(row.quantity);
  if (o.quantity && quantity !== null && row.unit === (o.unit ?? "")) return quantity / o.quantity;
  return 1;
}

export function toIngredient(row: Row): IngredientInput {
  const o = row.original;
  const grams = parseAmount(row.grams);
  const factor = amountFactor(row);
  return {
    name: row.name.trim(),
    quantity: parseAmount(row.quantity),
    unit: row.unit.trim() || null,
    grams,
    gramsSource: grams === o.grams ? o.gramsSource : grams === null ? "unknown" : "user",
    foodReferenceId: o.foodReferenceId ?? null,
    matchConfidence: o.matchConfidence ?? null,
    portionNote: o.portionNote ?? null,
    included: row.included,
    savedFoodId: o.savedFoodId ?? null,
    savedFoodVersion: o.savedFoodVersion ?? null,
    // Still undecided: the question is asked on the saved meal, where one tap answers it.
    libraryCandidates: o.libraryCandidates,
    nutrients: factor === 1 ? o.nutrients : scaleNutrients(o.nutrients, factor),
  };
}

/** Where this ingredient's numbers come from. */
export function provenance(o: ResolvedIngredient): { text: string; tone: "good" | "warn" | "info" } {
  if (o.savedFoodId) return { text: "from your saved foods", tone: "good" };
  const sources = new Set(Object.values(o.nutrients).map((n) => n?.source));
  if (sources.has("database")) {
    const match = o.matchCandidates.find((c) => c.id === o.foodReferenceId);
    return { text: match ? `${SOURCE_LABEL.database}: ${match.description}` : `matched in the ${SOURCE_LABEL.database}`, tone: "good" };
  }
  if (sources.has("label")) return { text: SOURCE_LABEL.label, tone: "good" };
  if (sources.has("ai")) return { text: SOURCE_LABEL.ai, tone: "warn" };
  return { text: "nutrients unknown", tone: "info" };
}
