import { z } from "zod";
import { SavedClient } from "@/components/saved/saved-client";
import { listSavedFoods, mealAsFoodInput } from "@/lib/saved-foods/service";
import { requireUser } from "@/lib/user/context";

export const metadata = { title: "Saved foods" };

export default async function SavedPage({ searchParams }: { searchParams: Promise<{ meal?: string | string[]; add?: string }> }) {
  const ctx = await requireUser();
  const { meal, add } = await searchParams;
  const mealId = z.string().uuid().safeParse(meal);
  const [foods, fromMeal] = await Promise.all([
    listSavedFoods(ctx.db, ctx.userId),
    // A link to a meal that has since been deleted just opens the page.
    mealId.success ? mealAsFoodInput(ctx.db, ctx.userId, mealId.data).catch(() => null) : null,
  ]);
  return <SavedClient key={mealId.success ? mealId.data : "list"} foods={foods} showCalories={ctx.prefs.show_calories} fromMeal={fromMeal} startAdding={add === "1"} />;
}
