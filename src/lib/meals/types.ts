import type { Database } from "@/lib/supabase/database.types";
import type { AggregatedTotals, EstimationMeta, NutrientMap, NutrientSource } from "@/lib/nutrition/types";
import type { MealType } from "@/lib/time";

export type MealRow = Database["public"]["Tables"]["meals"]["Row"];
export type IngredientRow = Database["public"]["Tables"]["meal_ingredients"]["Row"];
export type IngredientNutrientRow = Database["public"]["Tables"]["ingredient_nutrients"]["Row"];
export type PhotoRow = Database["public"]["Tables"]["meal_photos"]["Row"];

export interface MealIngredient {
  id: string;
  position: number;
  name: string;
  quantity: number | null;
  unit: string | null;
  grams: number | null;
  gramsSource: NutrientSource;
  foodReferenceId: string | null;
  foodDescription: string | null;
  matchConfidence: number | null;
  matchCandidates: { id: string; description: string; score: number }[];
  portionNote: string | null;
  included: boolean;
  /** The saved food, and its version, that the numbers were copied from. */
  savedFoodId: string | null;
  savedFoodVersion: number | null;
  libraryCandidates: { id: string; name: string }[];
  nutrients: NutrientMap;
}

export interface MealPhoto {
  id: string;
  position: number;
  width: number | null;
  height: number | null;
  url: string | null;
}

export interface Meal {
  id: string;
  eatenAt: string;
  timezone: string;
  localDate: string;
  localTime: string;
  mealType: MealType | null;
  title: string;
  userContext: string | null;
  notes: string | null;
  status: MealRow["status"];
  reviewStatus: MealRow["review_status"];
  source: MealRow["source"];
  isDemo: boolean;
  totals: AggregatedTotals;
  estimation: Partial<EstimationMeta> & Record<string, unknown>;
  portionMultiplier: number;
  savedFoodId: string | null;
  errorMessage: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  ingredients: MealIngredient[];
  photos: MealPhoto[];
}

export interface MealListItem {
  id: string;
  eatenAt: string;
  localDate: string;
  localTime: string;
  mealType: MealType | null;
  title: string;
  status: MealRow["status"];
  reviewStatus: MealRow["review_status"];
  source: MealRow["source"];
  isDemo: boolean;
  totals: AggregatedTotals;
  portionMultiplier: number;
  photo: MealPhoto | null;
  ingredientNames: string[];
}
