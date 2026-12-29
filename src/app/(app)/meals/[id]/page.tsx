import Link from "next/link";
import { notFound } from "next/navigation";
import { MealDetail } from "@/components/journal/meal-detail";
import { MealNotFoundError, getMeal } from "@/lib/meals/service";
import { requireUser } from "@/lib/user/context";

export const metadata = { title: "Meal" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function MealPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const ctx = await requireUser();
  const meal = await getMeal(ctx.db, ctx.userId, id).catch((err: unknown) => {
    if (err instanceof MealNotFoundError) notFound();
    throw err;
  });
  return (
    <div className="space-y-4">
      <Link href={`/journal?date=${meal.localDate}`} className="btn btn-ghost btn-sm">
        ← Journal
      </Link>
      <MealDetail
        meal={meal}
        showCalories={ctx.prefs.show_calories}
        enabledNutrients={ctx.enabledNutrients}
        referenceSystem={ctx.prefs.reference_system}
        customTargets={ctx.customTargets}
      />
    </div>
  );
}
