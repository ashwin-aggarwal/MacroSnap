import type { NutrientKey } from "@/lib/nutrients/registry";
import type { PickableFood } from "./staple-picker";

export interface LogFlowProps {
  reviewDefault: boolean;
  showCalories: boolean;
  enabledNutrients: NutrientKey[];
  timeZone: string;
  today: string;
  /** The person's saved foods, most recently used first. */
  foods: PickableFood[];
}

export type Mode = "photo" | "label" | "text";

export interface PhotoItem {
  id: string;
  file: File;
  url: string;
}

export const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack", "other"] as const;
export const MAX_PHOTOS = 4;
export const MAX_CONTEXT = 1000;
