import type { NutrientMap } from "@/lib/nutrition/types";

export type FoodDataSource = "label" | "barcode" | "usda" | "recipe" | "meal" | "manual" | "document" | "web";

export const DATA_SOURCE_LABEL: Record<FoodDataSource, string> = {
  label: "nutrition label",
  barcode: "Open Food Facts",
  usda: "USDA database",
  recipe: "your recipe",
  meal: "a logged meal",
  manual: "typed in",
  document: "a saved document",
  web: "a web page",
};

/** What one serving is. Any part may be unknown; conversions only use what is known. */
export interface Serving {
  servingLabel: string;
  servingAmount: number | null;
  servingUnit: string | null;
  servingGrams: number | null;
  servingMl: number | null;
}

/** The part of a saved food that matching and scaling need. Nutrients are for ONE serving. */
export interface LibraryFood extends Serving {
  id: string;
  name: string;
  brand: string | null;
  aliases: string[];
  isStaple: boolean;
  verified: boolean;
  version: number;
  nutrients: NutrientMap;
}

/** A staple the person said is in the meal, with an optional amount. */
export interface StaplePick {
  id: string;
  quantity: number | null;
  /** null or "serving" means servings. */
  unit: string | null;
}

export interface LibraryCandidate {
  id: string;
  name: string;
}

export type LookupOutcome = "library" | "label" | "usda_list" | "usda_cache" | "usda_online" | "product_cache" | "product_online" | "ai" | "unknown";

export const displayName = (f: { name: string; brand: string | null }) => (f.brand && !f.name.toLowerCase().includes(f.brand.toLowerCase()) ? `${f.brand} ${f.name}` : f.name);

/** The few fields the log screen needs. */
export const toPickable = (f: LibraryFood & { isFavorite: boolean }) => ({
  id: f.id, name: f.name, brand: f.brand, isStaple: f.isStaple, isFavorite: f.isFavorite,
  servingLabel: f.servingLabel, servingAmount: f.servingAmount, servingUnit: f.servingUnit, servingGrams: f.servingGrams, servingMl: f.servingMl,
});
