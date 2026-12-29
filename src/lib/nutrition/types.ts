import type { NutrientKey } from "@/lib/nutrients/registry";

/** Where a nutrient value came from. Ordered from most to least trusted. */
export type NutrientSource = "user" | "label" | "database" | "ai" | "unknown";

export const SOURCE_RANK: Record<NutrientSource, number> = { user: 4, label: 3, database: 2, ai: 1, unknown: 0 };

export interface NutrientValue {
  /** null means unknown. */
  value: number | null;
  source: NutrientSource;
}

/** Map of nutrient key to value; absent keys are unknown. */
export type NutrientMap = Partial<Record<NutrientKey, NutrientValue>>;

/** Plain numbers per nutrient (e.g. per 100 g database rows). Absent = unknown. */
export type NutrientNumbers = Partial<Record<NutrientKey, number>>;

export interface AggregatedNutrient {
  /** Sum of known contributions; null when no contributor had a value. */
  value: number | null;
  /** Fraction (0..1) of contributing ingredient mass with a known value. */
  coverage: number;
  /** Lowest-trust source among contributors with values. */
  source: NutrientSource;
  /** Number of ingredients that contributed a known value. */
  knownCount: number;
  /** Number of ingredients considered. */
  totalCount: number;
}

export type AggregatedTotals = Partial<Record<NutrientKey, AggregatedNutrient>>;

export interface IngredientInput {
  id?: string;
  name: string;
  quantity: number | null;
  unit: string | null;
  grams: number | null;
  gramsSource: NutrientSource;
  foodReferenceId?: string | null;
  matchConfidence?: number | null;
  portionNote?: string | null;
  included?: boolean;
  /** Nutrients for the ingredient's full stated amount (already scaled to grams). */
  nutrients: NutrientMap;
  /** The saved food, and the version of it, these numbers were copied from. */
  savedFoodId?: string | null;
  savedFoodVersion?: number | null;
  /** Saved foods this might be, for the person to choose from. */
  libraryCandidates?: { id: string; name: string }[];
}

export interface EstimationAssumption {
  text: string;
  kind: "portion" | "ingredient" | "preparation" | "label" | "other";
}

export interface EstimationMeta {
  provider: string;
  model: string;
  isMock?: boolean;
  confidence: number | null;
  assumptions: EstimationAssumption[];
  clarifyingQuestion?: string | null;
  promptVersion: string;
  estimatedAt: string;
}
