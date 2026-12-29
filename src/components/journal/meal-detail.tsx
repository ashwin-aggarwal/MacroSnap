"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { NutrientTable } from "@/components/meals/nutrient-table";
import { Dialog } from "@/components/ui/dialog";
import { Annotation, Button, Caps, Heading, Input, Label, Select, Sheet, Spinner, Tag, Textarea } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { MEAL_TYPE_LABEL, SOURCE_LABEL, fmtNutrient, macroLine } from "@/lib/format";
import type { Meal, MealIngredient } from "@/lib/meals/types";
import { NUTRIENTS, type NutrientKey } from "@/lib/nutrients/registry";
import { IngredientEditor } from "./ingredient-editor";
import { toIngredientBody } from "./ingredient-input";
import { MealPhotos } from "./meal-photos";
import { useMutation } from "./use-mutation";

interface Props {
  meal: Meal;
  showCalories: boolean;
  enabledNutrients: NutrientKey[];
  referenceSystem: string;
  customTargets: Partial<Record<NutrientKey, number>>;
}

const PORTIONS = [0.5, 1, 1.5, 2];

function provenance(i: MealIngredient): string {
  if (i.foodReferenceId) {
    const conf = i.matchConfidence === null ? "" : ` · match ${Math.round(i.matchConfidence * 100)}%`;
    return `${i.foodDescription ?? "database food"}${conf}`;
  }
  const sources = new Set(Object.values(i.nutrients).map((n) => n?.source));
  if (sources.has("user")) return "entered by you";
  if (sources.has("label")) return "label";
  if (sources.has("ai")) return "AI estimate";
  return sources.size === 0 ? "nutrition unknown" : "database";
}

export function MealDetail({ meal, showCalories, enabledNutrients, referenceSystem, customTargets }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const { busy, run } = useMutation();
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState<"save" | "delete" | null>(null);
  const base = `/api/meals/${meal.id}`;
  const keys = enabledNutrients.filter((k) => showCalories || k !== "calories");
  const est = meal.estimation;
  const assumptions = Array.isArray(est.assumptions) ? est.assumptions : [];
  const patch = (json: Record<string, unknown>, message = "Saved") => run(() => api(base, { method: "PATCH", json }), message);

  const duplicate = () =>
    run(async () => {
      const { meal: copy } = await api<{ meal: Meal }>(`${base}/duplicate`, { method: "POST", json: { eatenAt: new Date().toISOString() } });
      router.push(`/meals/${copy.id}`);
    }, "Meal duplicated");

  const remove = async () => {
    setDialog(null);
    try {
      await api(base, { method: "DELETE" });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not delete the meal", { tone: "error" });
      return;
    }
    router.push("/journal");
    router.refresh();
    toast("Meal deleted", {
      action: {
        label: "Undo",
        onClick: async () => {
          await run(async () => {
            await api(`${base}/restore`, { method: "POST" });
            router.push(`/meals/${meal.id}`);
          }, "Meal restored");
        },
      },
    });
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:items-start">
      <MealPhotos mealId={meal.id} photos={meal.photos} />

      <div className="min-w-0 space-y-4">
        <header className="space-y-2">
          <Title key={meal.title} title={meal.title} onSave={(title) => patch({ title })} />
          <div className="flex flex-wrap items-center gap-2">
            {meal.status === "processing" && <Tag tone="info">estimating…</Tag>}
            {meal.status === "failed" && <Tag tone="bad">failed</Tag>}
            {meal.status === "saved" && <Tag tone="good">saved</Tag>}
            {meal.status === "saved" && meal.reviewStatus === "unreviewed" && (
              <>
                <Tag tone="warn">unreviewed</Tag>
                <Button size="sm" className="min-h-10" disabled={busy} onClick={() => patch({ reviewStatus: "reviewed" }, "Marked reviewed")}>
                  Mark reviewed
                </Button>
              </>
            )}
            {meal.isDemo && <Tag tone="info">demo data</Tag>}
            {est.isMock && <Tag tone="warn">mock estimate</Tag>}
          </div>
          {est.isMock && <Annotation>This came from the built-in mock provider, not a real analysis of your food.</Annotation>}
          {meal.status === "processing" && (
            <div className="flex items-center gap-3">
              <Spinner label="Estimating" />
              <Button onClick={() => router.refresh()}>Check again</Button>
            </div>
          )}
          {meal.status === "failed" && (
            <Sheet as="div" className="space-y-2 border-danger">
              <p className="font-sans text-sm text-danger">{meal.errorMessage ?? "Estimation failed."}</p>
              <Button variant="primary" disabled={busy} onClick={() => run(() => api(`${base}/retry`, { method: "POST" }), "Estimate ready")}>
                {busy ? "Retrying…" : "Retry"}
              </Button>
            </Sheet>
          )}
        </header>

        <Sheet className="space-y-3">
          <WhenForm key={`${meal.localDate} ${meal.localTime}`} date={meal.localDate} time={meal.localTime.slice(0, 5)} busy={busy} onSave={(localDate, localTime) => patch({ localDate, localTime }, "Meal moved")} />
          <Label>
            Meal type
            <Select value={meal.mealType ?? ""} disabled={busy} onChange={(e) => patch({ mealType: e.target.value || null })}>
              <option value="">Not set</option>
              {Object.entries(MEAL_TYPE_LABEL).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </Select>
          </Label>
          <Label>
            Notes
            <Textarea
              key={meal.notes ?? ""}
              rows={3}
              maxLength={2000}
              defaultValue={meal.notes ?? ""}
              onBlur={(e) => {
                if (e.target.value !== (meal.notes ?? "")) void patch({ notes: e.target.value || null }, "Notes saved");
              }}
            />
          </Label>
          {meal.userContext && <Annotation>You wrote when logging: “{meal.userContext}”</Annotation>}
        </Sheet>

        <Sheet className="space-y-2">
          <Caps>Portion eaten</Caps>
          <div className="flex flex-wrap items-center gap-2">
            {PORTIONS.map((p) => (
              <button key={p} type="button" className={`chip min-h-10 min-w-12 justify-center ${meal.portionMultiplier === p ? "chip-active" : ""}`} aria-pressed={meal.portionMultiplier === p} disabled={busy} onClick={() => patch({ portionMultiplier: p }, `Portion set to ×${p}`)}>
                ×{p}
              </button>
            ))}
            <CustomPortion key={meal.portionMultiplier} value={meal.portionMultiplier} busy={busy} onSave={(p) => patch({ portionMultiplier: p }, `Portion set to ×${p}`)} />
          </div>
          <p className="font-sans text-sm tabular">
            {macroLine(meal.totals, showCalories)} <span className="text-ink-3">(estimated, at ×{meal.portionMultiplier})</span>
          </p>
        </Sheet>

        <Sheet className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <Heading level={3}>Ingredients</Heading>
            {!editing && (
              <Button data-testid="meal-ingredients-edit" onClick={() => setEditing(true)}>
                Edit ingredients
              </Button>
            )}
          </div>
          {editing ? (
            <IngredientEditor mealId={meal.id} ingredients={meal.ingredients} onClose={() => setEditing(false)} />
          ) : meal.ingredients.length === 0 ? (
            <p className="annotation">no ingredients recorded</p>
          ) : (
            <ul>
              {meal.ingredients.map((i) => (
                <li key={i.id} className={`border-t border-line-soft py-2 ${i.included ? "" : "opacity-60"}`}>
                  <div className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      className="mt-1 h-5 w-5 shrink-0"
                      checked={i.included}
                      disabled={busy}
                      aria-label={`Include ${i.name}`}
                      onChange={(e) =>
                        run(
                          () => api(`${base}/ingredients`, { method: "PUT", json: { ingredients: meal.ingredients.map((x) => toIngredientBody(x.id === i.id ? { ...x, included: e.target.checked } : x)) } }),
                          "Ingredients updated",
                        )
                      }
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span className="font-medium">{i.name}</span>
                        <span className="font-sans text-xs text-ink-2 tabular">
                          {i.quantity !== null ? `${i.quantity} ${i.unit ?? ""}` : (i.unit ?? "")}
                          {i.grams !== null ? ` · ${i.grams} g` : " · weight unknown"}
                        </span>
                      </div>
                      <p className="font-sans text-xs text-ink-3">{provenance(i)}</p>
                      {i.portionNote && <p className="annotation">{i.portionNote}</p>}
                      <details>
                        <summary className="min-h-10 cursor-pointer py-2 font-sans text-xs text-ink-2">Nutrients (before portion multiplier)</summary>
                        <dl className="grid grid-cols-1 gap-x-4 font-sans text-xs sm:grid-cols-2">
                          {keys.map((k) => {
                            const n = i.nutrients[k];
                            return (
                              <div key={k} className="flex justify-between gap-2 border-t border-line-soft py-0.5">
                                <dt>{NUTRIENTS[k].name}</dt>
                                <dd className="tabular text-ink-2">
                                  {fmtNutrient(k, n?.value)}
                                  {n && n.value !== null && <span className="ml-1 text-ink-3">{SOURCE_LABEL[n.source]}</span>}
                                </dd>
                              </div>
                            );
                          })}
                        </dl>
                      </details>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Sheet>

        {meal.status === "saved" && !editing && <Correction meal={meal} />}

        <Sheet className="space-y-2">
          <Heading level={3}>Nutrient ledger</Heading>
          <NutrientTable totals={meal.totals} keys={keys} referenceSystem={referenceSystem} customTargets={customTargets} compact={false} />
          <Annotation>Estimated values for this recorded meal. “?” means unknown.</Annotation>
        </Sheet>

        <Sheet className="space-y-2">
          <Caps>How this was estimated</Caps>
          {assumptions.map((a, i) => (
            <Annotation key={i}>~ {a.text}</Annotation>
          ))}
          <p className="font-sans text-xs text-ink-3">
            {est.provider ? `${est.provider} · ${est.model ?? "unknown model"}` : "No estimation model recorded"}
            {typeof est.confidence === "number" ? ` · confidence ${Math.round(est.confidence * 100)}%` : ""}
            {typeof est.lastCorrection === "string" ? ` · last correction: “${est.lastCorrection}”` : ""}
          </p>
        </Sheet>

        <div className="flex flex-wrap gap-2">
          <Button data-testid="meal-duplicate" disabled={busy} onClick={duplicate}>
            Duplicate
          </Button>
          <Button onClick={() => setDialog("save")}>Save as recipe/saved meal</Button>
          <Button variant="danger" data-testid="meal-delete" onClick={() => setDialog("delete")}>
            Delete
          </Button>
        </div>
      </div>

      <Dialog open={dialog === "save"} onClose={() => setDialog(null)} title="Save for later">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const name = String(new FormData(e.currentTarget).get("name") ?? "").trim();
            if (!name) return;
            setDialog(null);
            void run(() => api(`${base}/save-as-food`, { method: "POST", json: { name } }), "Saved");
          }}
        >
          <Label>
            Name
            <Input key={meal.title} name="name" required maxLength={120} defaultValue={meal.title} />
          </Label>
          <div className="flex justify-end">
            <button type="submit" className="btn btn-primary">
              Save
            </button>
          </div>
        </form>
      </Dialog>
      <Dialog open={dialog === "delete"} onClose={() => setDialog(null)} title="Delete this meal?">
        <p className="mb-4">It moves to “Deleted recently” and can be restored for about a week.</p>
        <div className="flex justify-end gap-2">
          <Button onClick={() => setDialog(null)}>Cancel</Button>
          <Button variant="danger" data-testid="meal-delete-confirm" onClick={remove}>
            Delete meal
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

function Title({ title, onSave }: { title: string; onSave: (t: string) => Promise<boolean> }) {
  const [editing, setEditing] = useState(false);
  if (!editing)
    return (
      <h1 className="font-hand text-4xl font-semibold leading-tight sm:text-5xl">
        <button type="button" className="text-left" data-testid="meal-title" title="Edit title" onClick={() => setEditing(true)}>
          {title}
        </button>
      </h1>
    );
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const next = String(new FormData(e.currentTarget).get("title") ?? "").trim();
    setEditing(false);
    if (next && next !== title) void onSave(next);
  };
  return (
    <form onSubmit={submit} className="flex gap-2">
      <Input name="title" data-testid="meal-title" aria-label="Meal title" maxLength={120} required autoFocus defaultValue={title} onKeyDown={(e) => e.key === "Escape" && setEditing(false)} />
      <button type="submit" className="btn btn-primary">
        Save
      </button>
      <Button onClick={() => setEditing(false)}>Cancel</Button>
    </form>
  );
}

function WhenForm({ date, time, busy, onSave }: { date: string; time: string; busy: boolean; onSave: (date: string, time: string) => Promise<boolean> }) {
  const [d, setD] = useState(date);
  const [t, setT] = useState(time);
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        void onSave(d, t);
      }}
    >
      <div className="grid grid-cols-2 gap-2">
        <Label>
          Date
          <Input type="date" required value={d} onChange={(e) => setD(e.target.value)} />
        </Label>
        <Label>
          Time
          <Input type="time" required value={t} onChange={(e) => setT(e.target.value)} />
        </Label>
      </div>
      {(d !== date || t !== time) && (
        <button type="submit" className="btn btn-primary" disabled={busy || !d || !t}>
          {d !== date ? "Move to another day" : "Save time"}
        </button>
      )}
    </form>
  );
}

function CustomPortion({ value, busy, onSave }: { value: number; busy: boolean; onSave: (p: number) => Promise<boolean> }) {
  const [text, setText] = useState(String(value));
  const n = Number(text);
  return (
    <form
      className="flex items-center gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (n > 0 && n <= 20) void onSave(n);
      }}
    >
      <Input type="number" inputMode="decimal" min={0.05} max={20} step="any" aria-label="Custom portion multiplier" className="!w-24" value={text} onChange={(e) => setText(e.target.value)} />
      <button type="submit" className="btn" disabled={busy || !(n > 0 && n <= 20) || n === value}>
        Set
      </button>
    </form>
  );
}

function Correction({ meal }: { meal: Meal }) {
  const { busy, run } = useMutation();
  const { toast } = useToast();
  const [text, setText] = useState("");
  const [summary, setSummary] = useState<string | null>(null);
  const base = `/api/meals/${meal.id}`;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const before = meal;
    let result = "";
    const ok = await run(async () => {
      result = (await api<{ meal: Meal; summary: string }>(`${base}/correct`, { method: "POST", json: { text: text.trim() } })).summary;
    });
    if (!ok) return;
    setText("");
    setSummary(result);
    toast(result || "Meal corrected", {
      tone: "success",
      durationMs: 12000,
      action: {
        label: "Undo",
        onClick: async () => {
          const undone = await run(async () => {
            await api(`${base}/ingredients`, { method: "PUT", json: { ingredients: before.ingredients.map(toIngredientBody) } });
            // The correction can also change the title, portion and review state.
            await api(base, { method: "PATCH", json: { title: before.title, portionMultiplier: before.portionMultiplier, reviewStatus: before.reviewStatus } });
          }, "Correction undone");
          if (undone) setSummary(null);
        },
      },
    });
  };

  return (
    <Sheet className="space-y-2">
      <Heading level={3}>Correct with words</Heading>
      <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
        <Input data-testid="meal-correct-input" aria-label="Describe what to correct" placeholder="e.g. it was two eggs, and I only ate half" minLength={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="btn btn-primary" data-testid="meal-correct-submit" disabled={busy || text.trim().length < 2}>
          {busy ? "Correcting…" : "Correct"}
        </button>
      </form>
      {summary && <Annotation>{summary}</Annotation>}
    </Sheet>
  );
}
