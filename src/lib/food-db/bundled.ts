import bundled from "@/data/foods.bundled.json";
import type { NutrientNumbers } from "@/lib/nutrition/types";

export interface BundledFood {
  id: string;
  fdcId: number;
  source: string;
  description: string;
  category?: string;
  per100g: NutrientNumbers;
  portions: { label: string; grams: number }[];
  keywords: string[];
}

export interface BundledDataset {
  version: string;
  sources: { name: string; release: string; url: string; license: string }[];
  nutrientUnits: Record<string, string>;
  foods: BundledFood[];
}

export const BUNDLED: BundledDataset = bundled as unknown as BundledDataset;

const byId = new Map<string, BundledFood>();
for (const f of BUNDLED.foods) byId.set(f.id, f);

export function bundledFoodById(id: string): BundledFood | undefined {
  return byId.get(id);
}
