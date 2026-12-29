"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { undecided, WhichFood } from "@/components/meals/which-food";
import { Annotation, Button, Heading, Input, Label, Sheet, Tag } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api-client";
import { macroLine, relativeDayLabel } from "@/lib/format";
import type { LogSaved } from "@/lib/meals/log";
import type { Meal } from "@/lib/meals/types";

/** Put a meal back the way it was before a correction. */
async function restore(before: Meal): Promise<Meal> {
  await api(`/api/meals/${before.id}/ingredients`, {
    method: "PUT",
    json: {
      ingredients: before.ingredients.map((i) => ({
        name: i.name,
        quantity: i.quantity,
        unit: i.unit,
        grams: i.grams,
        gramsSource: i.gramsSource,
        foodReferenceId: i.foodReferenceId,
        matchConfidence: i.matchConfidence,
        portionNote: i.portionNote,
        included: i.included,
        savedFoodId: i.savedFoodId,
        savedFoodVersion: i.savedFoodVersion,
        libraryCandidates: i.libraryCandidates,
        nutrients: i.nutrients,
        matchCandidates: i.matchCandidates.slice(0, 10),
      })),
    },
  });
  const { meal } = await api<{ meal: Meal }>(`/api/meals/${before.id}`, {
    method: "PATCH",
    json: { title: before.title, portionMultiplier: before.portionMultiplier, reviewStatus: before.reviewStatus },
  });
  return meal;
}

export function SavedStep({ saved, alreadyLogged, showCalories, today, onAnother }: { saved: LogSaved; alreadyLogged: boolean; showCalories: boolean; today: string; onAnother: () => void }) {
  const { toast } = useToast();
  const [meal, setMeal] = useState(saved.meal);
  const [question, setQuestion] = useState(saved.clarifyingQuestion);
  const [text, setText] = useState("");
  const [summary, setSummary] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const noAi = meal.estimation.provider === "saved_food";
  const own = meal.ingredients.filter((i) => i.savedFoodId).map((i) => i.name);
  const fromLabel = meal.source === "label" && !meal.ingredients.some((i) => i.savedFoodId);

  async function correct(e: FormEvent) {
    e.preventDefault();
    if (text.trim().length < 2 || busy) return;
    const before = meal;
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ meal: Meal; summary: string }>(`/api/meals/${meal.id}/correct`, { method: "POST", json: { text: text.trim() } });
      setMeal(result.meal);
      setSummary(result.summary);
      setQuestion(null);
      setText("");
      toast("Meal updated.", {
        tone: "success",
        action: {
          label: "Undo",
          onClick: async () => {
            try {
              setMeal(await restore(before));
              setSummary("Correction undone.");
            } catch (err) {
              toast(err instanceof ApiError ? `Undo failed: ${err.message}` : "Undo failed.", { tone: "error" });
            }
          },
        },
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not apply that correction.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet className="space-y-4">
      <Heading>{alreadyLogged ? "Already in your journal" : "Saved to your journal"}</Heading>
      {alreadyLogged && <Annotation>This photo was logged a few minutes ago, so no second entry was made.</Annotation>}
      <div className="space-y-1">
        <p className="font-serif text-xl">{meal.title}</p>
        <p className="font-sans text-sm text-ink-3">{relativeDayLabel(meal.localDate, today)}</p>
        <p className="font-sans tabular text-ink-2">{macroLine(meal.totals, showCalories)}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Tag tone={noAi ? "good" : "neutral"}>{noAi ? "no AI used" : "estimate"}</Tag>
          {meal.reviewStatus === "unreviewed" && <Tag tone="warn">unreviewed</Tag>}
        </div>
        {saved.isMock && <Annotation>(mock estimate: AI_PROVIDER=mock)</Annotation>}
        {own.length > 0 && !noAi && <Annotation>From your foods: {own.join(", ")}</Annotation>}
        {question && <Annotation>? {question}</Annotation>}
      </div>

      {undecided(meal).map((i) => (
        <WhichFood key={i.id} mealId={meal.id} ingredient={i} onChanged={setMeal} />
      ))}

      <form onSubmit={correct} className="space-y-2">
        <Label htmlFor="log-correction">Something off?</Label>
        <Input id="log-correction" value={text} maxLength={500} placeholder="e.g. 'it was brown rice, and only half'" onChange={(e) => setText(e.target.value)} />
        <Button type="submit" className="min-h-10" disabled={busy || text.trim().length < 2}>
          {busy ? "Correcting…" : "Apply correction"}
        </Button>
        <p aria-live="polite" className="annotation">
          {summary}
        </p>
        {error && (
          <p role="alert" className="font-sans text-sm text-danger">
            {error}
          </p>
        )}
      </form>

      <div className="flex flex-wrap gap-2">
        <Link className="btn btn-primary" href={`/meals/${meal.id}`}>
          Open meal
        </Link>
        {fromLabel && (
          <Link className="btn" href={`/saved?meal=${meal.id}`}>
            Keep this food for next time
          </Link>
        )}
        <Button className="min-h-10" onClick={onAnother}>
          Log another
        </Button>
      </div>
    </Sheet>
  );
}
