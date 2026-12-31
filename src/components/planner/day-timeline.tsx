import Link from "next/link";
import { Fragment } from "react";
import { DeleteMeal } from "@/components/journal/delete-meal";
import { Tag } from "@/components/ui/primitives";
import { MEAL_TYPE_LABEL, fmtNutrient, fmtTime12 } from "@/lib/format";
import type { MealListItem } from "@/lib/meals/types";
import { totalCoverage, totalValue } from "@/lib/nutrition/math";
import { gapHeight, hourOf, sumKnown } from "@/lib/planner";
import { AddPhoto } from "./add-photo";

/** The day down the page: when each meal was eaten, its photo, its macros and the running total. */
export function DayTimeline({ meals, showCalories, showPhotos, showIngredients, showRunningTotal, now, nowNote }: { meals: MealListItem[]; showCalories: boolean; showPhotos: boolean; showIngredients: boolean; showRunningTotal: boolean; now?: string; nowNote?: string }) {
  const nowAfter = now ? meals.filter((m) => hourOf(m.localTime) <= hourOf(now)).length : -1;
  const marker = now && (
    <li className="tl-now">
      <span className="tl-time">{fmtTime12(now)}</span>
      <span>now{nowNote ? `, ${nowNote}` : ""}</span>
    </li>
  );
  return (
    <ol className="timeline">
      {nowAfter === 0 && marker}
      {meals.map((m, i) => {
        const gap = i > 0 ? hourOf(m.localTime) - hourOf(meals[i - 1].localTime) : 0;
        const run = sumKnown(meals.slice(0, i + 1).filter((x) => x.status === "saved").map((x) => totalValue(x.totals, "calories")));
        const known = totalCoverage(m.totals, "calories");
        return (
          <Fragment key={m.id}>
            {i > 0 && nowAfter !== i && (
              <li className="tl-gap" style={{ height: gapHeight(gap) }} aria-hidden>
                {gap >= 1.5 ? `${Math.round(gap)} hours` : ""}
              </li>
            )}
            <li className="tl-entry" data-testid="meal-card">
              <span className="tl-time">{fmtTime12(m.localTime)}</span>
              <div className="tl-body">
                {!showPhotos ? null : m.photo?.url ? (
                  <div className="photo-print taped tl-photo">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.photo.url} alt="" width={136} height={136} className="aspect-square w-full object-cover" loading="lazy" />
                  </div>
                ) : (
                  m.source !== "saved_food" && m.status === "saved" && <AddPhoto mealId={m.id} title={m.title} />
                )}
                <h3 className="break-words text-lg leading-snug">
                  <Link href={`/meals/${m.id}`} className="after:absolute after:inset-0 hover:underline">
                    {m.title}
                  </Link>
                </h3>
                {showIngredients && m.ingredientNames.length > 0 && m.source !== "saved_food" && (
                  <p className="text-sm text-ink-3">
                    {m.ingredientNames.slice(0, 6).join(", ")}
                    {m.ingredientNames.length > 6 ? ` and ${m.ingredientNames.length - 6} more` : ""}
                  </p>
                )}
                {m.source === "saved_food" && <p className="text-sm text-ink-3">from your saved foods</p>}
                {m.status === "saved" && (
                  <>
                    <p className="flex flex-wrap gap-x-3 tabular">
                      {showCalories && <span className="whitespace-nowrap">{fmtNutrient("calories", totalValue(m.totals, "calories"))}</span>}
                      <span className="whitespace-nowrap text-sm leading-7 text-ink-3">
                        P {fmtNutrient("protein", totalValue(m.totals, "protein"))} &nbsp;C {fmtNutrient("carbs", totalValue(m.totals, "carbs"))} &nbsp;F {fmtNutrient("fat", totalValue(m.totals, "fat"))}
                      </span>
                    </p>
                    {known > 0 && known < 0.95 && <p className="text-sm text-mustard">Numbers cover about {Math.round(known * 100)}% of this meal.</p>}
                  </>
                )}
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  {showRunningTotal && showCalories && m.status === "saved" && run.total !== null && (
                    <span className="hl whitespace-nowrap text-sm tabular">
                      day so far: {Math.round(run.total).toLocaleString("en-US")}
                      {run.partial ? " + ?" : ""}
                    </span>
                  )}
                  {m.mealType && <span className="text-sm text-ink-3">{MEAL_TYPE_LABEL[m.mealType].toLowerCase()}</span>}
                  {m.status === "processing" && <Tag tone="info">estimating…</Tag>}
                  {m.status === "failed" && <Tag tone="bad">failed</Tag>}
                  {m.status === "saved" && m.reviewStatus === "unreviewed" && <Tag tone="warn">unreviewed</Tag>}
                  {m.isDemo && <Tag tone="info">demo</Tag>}
                  <DeleteMeal id={m.id} title={m.title} />
                </div>
              </div>
            </li>
            {nowAfter === i + 1 && marker}
          </Fragment>
        );
      })}
    </ol>
  );
}
