import type { NutrientKey } from "./registry";

/**
 * Published reference values. The default system is the FDA Daily Values
 * used on US Nutrition Facts labels (adults and children 4 years and older,
 * 2,000 kcal basis). These are general-population label references, not
 * individual medical requirements.
 */
export interface ReferenceSystem {
  id: string;
  name: string;
  shortName: string;
  population: string;
  sourceUrl: string;
  sourceVersion: string;
  /** Nutrients with an "upper limit" style reference instead of a target. */
  limitKeys: NutrientKey[];
  values: Partial<Record<NutrientKey, number>>;
}

export const FDA_DV_2024: ReferenceSystem = {
  id: "fda_dv_2024",
  name: "FDA Daily Values (Nutrition Facts label)",
  shortName: "FDA DV",
  population: "Adults and children 4+",
  sourceUrl: "https://www.fda.gov/food/nutrition-facts-label/daily-value-nutrition-and-supplement-facts-labels",
  sourceVersion: "Content current as of 2024-03-05, observed 2026-12-29",
  limitKeys: ["calories", "fat", "saturated_fat", "sodium", "added_sugar", "sugar"],
  values: {
    calories: 2000,
    protein: 50,
    carbs: 275,
    fat: 78,
    saturated_fat: 20,
    fiber: 28,
    added_sugar: 50,
    vitamin_a: 900,
    vitamin_c: 90,
    vitamin_d: 20,
    vitamin_e: 15,
    vitamin_k: 120,
    thiamin: 1.2,
    riboflavin: 1.3,
    niacin: 16,
    pantothenic_acid: 5,
    vitamin_b6: 1.7,
    biotin: 30,
    folate: 400,
    vitamin_b12: 2.4,
    choline: 550,
    calcium: 1300,
    iron: 18,
    magnesium: 420,
    potassium: 4700,
    sodium: 2300,
    zinc: 11,
    phosphorus: 1250,
    selenium: 55,
    copper: 0.9,
    manganese: 2.3,
    iodine: 150,
  },
};

export const REFERENCE_SYSTEMS: Record<string, ReferenceSystem> = {
  [FDA_DV_2024.id]: FDA_DV_2024,
};

export const DEFAULT_REFERENCE_SYSTEM_ID = FDA_DV_2024.id;

/**
 * Resolve the effective reference value for a nutrient, giving custom user
 * targets precedence over the published system.
 */
export function referenceValueFor(
  key: NutrientKey,
  systemId: string,
  customTargets: Partial<Record<NutrientKey, number>> = {},
): { value: number; source: "custom" | "system"; isLimit: boolean } | null {
  const custom = customTargets[key];
  const system = REFERENCE_SYSTEMS[systemId] ?? FDA_DV_2024;
  const isLimit = system.limitKeys.includes(key);
  if (typeof custom === "number" && custom > 0) return { value: custom, source: "custom", isLimit };
  const v = system.values[key];
  if (typeof v === "number") return { value: v, source: "system", isLimit };
  return null;
}
