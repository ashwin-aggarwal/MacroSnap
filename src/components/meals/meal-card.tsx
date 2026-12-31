import Link from "next/link";
import type { MealListItem } from "@/lib/meals/types";
import { MEAL_TYPE_LABEL, fmtTime12, macroLine } from "@/lib/format";
import { DeleteMeal } from "@/components/journal/delete-meal";
import { Tag } from "@/components/ui/primitives";

/** Compact journal entry: a mounted photo (if any), title, time, macros and status marks. */
export function MealCard({ meal, showCalories = true, showDate = false, showPhoto = true, showIngredients = true, canDelete = false }: { meal: MealListItem; showCalories?: boolean; showDate?: boolean; showPhoto?: boolean; showIngredients?: boolean; canDelete?: boolean }) {
  return (
    <div className="sheet relative flex gap-3 p-3 transition-colors hover:bg-paper-2" data-testid="meal-card">
      {!showPhoto ? null : meal.photo?.url ? (
        <div className="photo-print shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={meal.photo.url} alt="" width={72} height={72} className="h-[72px] w-[72px] object-cover" loading="lazy" />
        </div>
      ) : (
        <div className="sketch-border flex h-[78px] w-[78px] shrink-0 items-center justify-center font-hand text-sm text-ink-3">{meal.source === "text" ? "text" : meal.source === "saved_food" ? "saved" : meal.source === "label" ? "label" : "no photo"}</div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="truncate font-hand text-lg font-semibold leading-tight">
            <Link href={`/meals/${meal.id}`} className="after:absolute after:inset-0">
              {meal.title}
            </Link>
          </h3>
          <span className="shrink-0 font-sans text-xs text-ink-3 tabular">
            {showDate ? `${meal.localDate} ` : ""}
            {fmtTime12(meal.localTime)}
          </span>
        </div>
        <p className="mt-0.5 font-sans text-xs text-ink-2 tabular">{macroLine(meal.totals, showCalories)}</p>
        {showIngredients && meal.ingredientNames.length > 0 && <p className="mt-0.5 truncate font-serif text-sm text-ink-3">{meal.ingredientNames.slice(0, 4).join(", ")}</p>}
        <div className="mt-1 flex flex-wrap items-center gap-1">
          {meal.mealType && <Tag>{MEAL_TYPE_LABEL[meal.mealType]}</Tag>}
          {meal.status === "processing" && <Tag tone="info">estimating…</Tag>}
          {meal.status === "failed" && <Tag tone="bad">failed</Tag>}
          {meal.status === "saved" && meal.reviewStatus === "unreviewed" && <Tag tone="warn">unreviewed</Tag>}
          {meal.isDemo && <Tag tone="info">demo</Tag>}
          {canDelete && <DeleteMeal id={meal.id} title={meal.title} className="ml-auto" />}
        </div>
      </div>
    </div>
  );
}
