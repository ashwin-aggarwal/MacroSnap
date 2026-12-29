import { fmtKcal, fmtNutrient } from "@/lib/format";
import type { NutrientMap } from "@/lib/nutrition/types";

/** Like `macroLine`, for a per-serving nutrient map. Missing values print as "?". */
export function mapMacroLine(n: NutrientMap, showCalories: boolean): string {
  const parts = showCalories ? [fmtKcal(n.calories?.value)] : [];
  parts.push(`P ${fmtNutrient("protein", n.protein?.value)}`, `C ${fmtNutrient("carbs", n.carbs?.value)}`, `F ${fmtNutrient("fat", n.fat?.value)}`);
  return parts.join(" · ");
}
