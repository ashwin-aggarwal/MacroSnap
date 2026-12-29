import { SavedClient } from "@/components/saved/saved-client";
import { listSavedFoods } from "@/lib/saved-foods/service";
import { requireUser } from "@/lib/user/context";

export const metadata = { title: "Saved foods" };

export default async function SavedPage() {
  const ctx = await requireUser();
  const foods = await listSavedFoods(ctx.db, ctx.userId);
  return <SavedClient foods={foods} showCalories={ctx.prefs.show_calories} />;
}
