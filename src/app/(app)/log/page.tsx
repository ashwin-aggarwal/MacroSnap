import { LogFlowLoader } from "@/components/log/log-flow-loader";
import { Heading } from "@/components/ui/primitives";
import { toPickable } from "@/lib/library/types";
import { listSavedFoods } from "@/lib/saved-foods/service";
import { requireUser } from "@/lib/user/context";

export const metadata = { title: "Log a meal" };
// Estimation can take a while on a slow provider.
export const maxDuration = 120;

export default async function LogPage() {
  const ctx = await requireUser();
  const foods = await listSavedFoods(ctx.db, ctx.userId);
  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <Heading level={1}>Log a meal</Heading>
      <LogFlowLoader
        reviewDefault={ctx.prefs.review_before_save}
        showCalories={ctx.prefs.show_calories}
        enabledNutrients={ctx.enabledNutrients}
        timeZone={ctx.timeZone}
        today={ctx.today}
        foods={foods.map(toPickable)}
      />
    </div>
  );
}
