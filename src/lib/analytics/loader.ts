import "server-only";
import { bundledFoodById } from "@/lib/food-db/bundled";
import { fetchAll } from "@/lib/supabase/pages";
import type { Db } from "@/lib/supabase/server";
import { buildSlice, mealFromRows, type JournalSlice } from "./data";

/** Load an analysis slice for a user and inclusive local date range. */
export async function loadSlice(db: Db, userId: string, startDate: string, endDate: string): Promise<JournalSlice> {
  // Ingredients and nutrients are embedded in each meal, so the row limit applies to meals only and paging covers those.
  const meals = await fetchAll((from, to) =>
    db
      .from("meals")
      .select("id, local_date, local_time, meal_type, title, totals, portion_multiplier, is_demo, meal_ingredients(id, name, grams, food_reference_id, included, ingredient_nutrients(ingredient_id, nutrient_key, value, source))")
      .eq("user_id", userId)
      .is("deleted_at", null)
      .eq("status", "saved")
      .gte("local_date", startDate)
      .lte("local_date", endDate)
      .order("eaten_at")
      .order("id")
      .range(from, to),
  );
  const categoryOf = (id: string | null) => (id ? (bundledFoodById(id)?.category ?? null) : null);
  return buildSlice(
    startDate,
    endDate,
    meals.map((m) =>
      mealFromRows(
        m,
        m.meal_ingredients,
        m.meal_ingredients.flatMap((i) => i.ingredient_nutrients),
        categoryOf,
      ),
    ),
  );
}
