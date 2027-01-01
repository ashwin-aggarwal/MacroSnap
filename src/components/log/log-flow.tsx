"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Annotation, Button, Chip, Input, Label, Select, Sheet, Textarea } from "@/components/ui/primitives";
import { AddFood } from "@/components/saved/add-food";
import { toPickable } from "@/lib/library/types";
import { api, ApiError } from "@/lib/api-client";
import { MEAL_TYPE_LABEL } from "@/lib/format";
import type { LogPreview, LogResult, LogSaved } from "@/lib/meals/log";
import type { Meal } from "@/lib/meals/types";
import { instantFromLocal, localDateOf, localTimeOf } from "@/lib/time";
import { clearDraft, loadDraft, saveDraft } from "./draft";
import { downscaleImage } from "./images";
import { MicButton } from "./mic-button";
import { PhotoPicker } from "./photo-picker";
import { StaplePicker, type PickableFood, type Picked } from "./staple-picker";
import { PreviewStep } from "./preview-step";
import { Processing } from "./processing";
import { SavedStep } from "./saved-step";
import { MAX_CONTEXT, MAX_PHOTOS, MEAL_TYPES, type LogFlowProps, type Mode, type PhotoItem } from "./types";

// Vercel rejects request bodies over 4.5 MB; leave room for the other fields.
const MAX_REQUEST_BYTES = 4.2 * 1024 * 1024;

const MODES: { value: Mode; label: string; testId?: string }[] = [
  { value: "photo", label: "Meal photo" },
  { value: "label", label: "Nutrition label", testId: "log-mode-label" },
  { value: "text", label: "Text only", testId: "log-mode-text" },
];

interface Problem {
  message: string;
  retry: boolean;
  mealId?: string;
}

type Step = { kind: "capture" } | { kind: "preview"; preview: LogPreview; source: Mode; run: number } | { kind: "saved"; saved: LogSaved; alreadyLogged: boolean };

function toProblem(err: unknown): Problem {
  if (!(err instanceof ApiError)) return { message: "Something went wrong. Please try again.", retry: true };
  if (err.code === "offline") return { message: "You appear to be offline. Your note is saved on this device; photos are not, so keep this page open and retry when you reconnect.", retry: true };
  if (err.status === 413) return { message: err.message.startsWith("Request failed") ? "Those photos are too large. Remove one or use smaller files." : err.message, retry: false };
  return { message: err.message, retry: err.retryable };
}

export function LogFlow({ reviewDefault, showCalories, enabledNutrients, timeZone, today, foods: savedFoods }: LogFlowProps) {
  const [draft] = useState(loadDraft);
  const [mode, setMode] = useState<Mode>(draft.mode ?? "photo");
  const [context, setContext] = useState(draft.context ?? "");
  const [mealType, setMealType] = useState(draft.mealType ?? "");
  const [when, setWhen] = useState(draft.when ?? "");
  const [now] = useState(() => new Date());
  const [review, setReview] = useState(reviewDefault);
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [step, setStep] = useState<Step>({ kind: "capture" });
  const [foods, setFoods] = useState<PickableFood[]>(savedFoods);
  const [picked, setPicked] = useState<Picked[]>([]);
  const [adding, setAdding] = useState(false);
  /** Label photos being saved to the library instead of logged as a meal. */
  const [savingLabel, setSavingLabel] = useState<File[] | null>(null);
  const [savedLabel, setSavedLabel] = useState<string | null>(null);
  const runs = useRef(0);
  const inFlight = useRef(false);
  const urls = useRef(new Set<string>());

  useEffect(() => {
    saveDraft({ context, mode, mealType, when });
  }, [context, mode, mealType, when]);

  useEffect(() => {
    const created = urls.current;
    return () => created.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const addFiles = useCallback(async (files: File[]) => {
    setPreparing(true);
    setSavedLabel(null);
    setProblem(null);
    setMode((m) => (m === "text" ? "photo" : m));
    try {
      const items: PhotoItem[] = [];
      for (const original of files.slice(0, MAX_PHOTOS)) {
        const file = await downscaleImage(original, files.length + photos.length > 3 ? 1200 : 1600);
        const url = URL.createObjectURL(file);
        urls.current.add(url);
        items.push({ id: url, file, url });
      }
      setPhotos((prev) => [...prev, ...items].slice(0, MAX_PHOTOS));
    } finally {
      setPreparing(false);
    }
  }, [photos.length]);

  const removePhoto = useCallback((id: string) => {
    URL.revokeObjectURL(id);
    setPhotos((prev) => prev.filter((p) => p.id !== id));
  }, []);

  function eatenAtIso(): string {
    if (!when) return new Date().toISOString();
    const [date, time] = when.split("T");
    return instantFromLocal(date, time, timeZone).toISOString();
  }

  async function submit(contextOverride?: string) {
    if (inFlight.current || preparing) return;
    const note = (contextOverride ?? context).trim();
    const files = mode === "text" ? [] : photos.map((p) => p.file);
    if (picked.some((p) => p.amount.trim() && !(Number(p.amount) > 0))) return setProblem({ message: "Staple amounts must be more than zero, or left empty.", retry: false });
    if (mode === "text" && !note && picked.length === 0) return setProblem({ message: "Describe what you ate first.", retry: false });
    if (mode !== "text" && files.length === 0 && picked.length === 0) {
      return setProblem({ message: mode === "label" ? "Add a photo of the nutrition label." : "Add a photo, or choose “Text only”.", retry: false });
    }
    if (files.reduce((sum, f) => sum + f.size, 0) > MAX_REQUEST_BYTES) return setProblem({ message: "Together these photos are over the 4 MB upload limit. Remove one or use smaller files.", retry: false });

    const form = new FormData();
    for (const f of files) form.append("photos", f);
    if (note) form.append("context", note);
    form.append("eatenAt", eatenAtIso());
    if (mealType) form.append("mealType", mealType);
    form.append("review", String(review));
    // Staples (and a note) without a photo is a text entry, whichever tab is open.
    form.append("source", files.length ? mode : "text");
    if (picked.length) form.append("staples", JSON.stringify(picked.map((p) => ({ id: p.id, quantity: p.amount.trim() ? Number(p.amount) : null, unit: p.amount.trim() ? p.unit : null }))));

    inFlight.current = true;
    setBusy(true);
    setProblem(null);
    const startedAt = Date.now();
    let failedMealId: string | undefined;
    try {
      const result = await api<LogResult>("/api/meals", { method: "POST", body: form });
      if (result.kind === "preview") {
        setStep({ kind: "preview", preview: result, source: mode, run: ++runs.current });
        return;
      }
      let saved = result;
      // Re-sending the same photo after a failure returns the stored failed meal; estimate it again.
      if (saved.meal.status === "failed") {
        failedMealId = saved.meal.id;
        const { meal } = await api<{ meal: Meal }>(`/api/meals/${failedMealId}/retry`, { method: "POST" });
        saved = { kind: "saved", meal, clarifyingQuestion: meal.estimation.clarifyingQuestion ?? null, isMock: !!meal.estimation.isMock };
      }
      clearDraft();
      const alreadyLogged = !failedMealId && Date.parse(saved.meal.createdAt) < startedAt - 60_000;
      setStep({ kind: "saved", saved, alreadyLogged });
    } catch (err) {
      setProblem({ ...toProblem(err), mealId: failedMealId });
      // A re-run from the preview that fails returns to the form, with everything kept.
      setStep({ kind: "capture" });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function reset() {
    photos.forEach((p) => URL.revokeObjectURL(p.url));
    clearDraft();
    setPhotos([]);
    setPicked([]);
    setContext("");
    setMealType("");
    setWhen("");
    setMode("photo");
    setReview(reviewDefault);
    setProblem(null);
    setStep({ kind: "capture" });
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void submit();
  }

  const staplesOnly = picked.length > 0 && !context.trim() && (mode === "text" || photos.length === 0);
  const nowValue = `${localDateOf(now, timeZone)}T${localTimeOf(now, timeZone).slice(0, 5)}`;

  return (
    <div className="space-y-5">
      {busy && <Processing hasPhotos={mode !== "text"} />}

      {!busy && step.kind === "preview" && (
        <div data-testid="log-result">
          <PreviewStep
            key={step.run}
            preview={step.preview}
            source={step.source}
            showCalories={showCalories}
            enabledNutrients={enabledNutrients}
            onRerun={(answer) => {
              const next = [context.trim(), answer].filter(Boolean).join(". ").slice(0, MAX_CONTEXT);
              setContext(next);
              void submit(next);
            }}
            contextLength={context.trim().length}
            onSaved={clearDraft}
            onBack={() => setStep({ kind: "capture" })}
            onDiscard={reset}
          />
        </div>
      )}

      {!busy && step.kind === "saved" && (
        <div data-testid="log-result">
          <SavedStep saved={step.saved} alreadyLogged={step.alreadyLogged} showCalories={showCalories} today={today} onAnother={reset} />
        </div>
      )}

      {!busy && step.kind === "capture" && (
        <form onSubmit={onSubmit} className="space-y-5" noValidate>
          <div role="group" aria-label="What are you logging?" className="flex flex-wrap gap-2">
            {MODES.map((m) => (
              <Chip key={m.value} active={mode === m.value} aria-pressed={mode === m.value} className="min-h-10 !px-3" data-testid={m.testId} onClick={() => setMode(m.value)}>
                {m.label}
              </Chip>
            ))}
          </div>

          {mode === "label" && <Annotation>Photograph the nutrition facts label so the numbers are readable. Then save it for later, or log it as something you just ate.</Annotation>}

          {mode !== "text" && <PhotoPicker mode={mode} photos={photos} preparing={preparing} onAdd={addFiles} onRemove={removePhoto} />}

          {mode === "label" && photos.length > 0 && (
            <div className="space-y-1">
              <Button variant="primary" className="w-full !min-h-12 !text-base" data-testid="log-save-label" disabled={preparing} onClick={() => setSavingLabel(photos.map((p) => p.file))}>
                Save to my labels
              </Button>
              <p className="annotation">This keeps the numbers without adding a meal. Just ate it? Use the button at the bottom instead.</p>
            </div>
          )}
          {savedLabel && (
            <p role="status" className="font-serif">
              <strong>{savedLabel}</strong> is in your foods. <Link href="/saved" className="underline">See it in Saved</Link>
            </p>
          )}

          <StaplePicker foods={foods} picked={picked} onChange={setPicked} onAdd={() => setAdding(true)} />

          <Sheet className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="log-context">{mode === "text" ? "What did you eat?" : "Anything the photo can't show? (optional)"}</Label>
              <Textarea
                id="log-context"
                data-testid="log-context"
                rows={3}
                maxLength={MAX_CONTEXT}
                required={mode === "text" && picked.length === 0}
                value={context}
                onChange={(e) => setContext(e.target.value)}
                placeholder={mode === "label" ? "e.g. 'I ate two servings'" : "e.g. 'half the rice', 'oat milk', 'two of these'"}
              />
              <MicButton onText={(said) => setContext((c) => [c.trim(), said].filter(Boolean).join(" ").slice(0, MAX_CONTEXT))} />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="log-when">Eaten at ({timeZone})</Label>
                <Input id="log-when" type="datetime-local" value={when || nowValue} onChange={(e) => setWhen(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="log-meal-type">Meal type</Label>
                <Select id="log-meal-type" value={mealType} onChange={(e) => setMealType(e.target.value)}>
                  <option value="">Auto</option>
                  {MEAL_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {MEAL_TYPE_LABEL[t]}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <label className="flex min-h-10 items-center gap-3 font-sans text-sm text-ink-2">
              <input type="checkbox" className="h-5 w-5 accent-forest" checked={review} onChange={(e) => setReview(e.target.checked)} />
              Review before saving
            </label>
          </Sheet>

          <div aria-live="assertive">
            {problem && (
              <div role="alert" className="sheet-2 space-y-2 !border-danger p-3 font-sans text-sm text-danger">
                <p>{problem.message}</p>
                <div className="flex flex-wrap gap-2">
                  {problem.retry && (
                    <Button className="min-h-10" onClick={() => void submit()}>
                      Retry
                    </Button>
                  )}
                  {problem.mealId && (
                    <Link className="btn" href={`/meals/${problem.mealId}`}>
                      Open the unprocessed meal
                    </Link>
                  )}
                </div>
              </div>
            )}
          </div>

          <Button type="submit" variant={mode === "label" && photos.length > 0 ? "default" : "primary"} className="w-full !min-h-12 !text-base" data-testid="log-submit" disabled={preparing}>
            {mode === "label" && photos.length > 0 ? "I ate this: log it as a meal" : staplesOnly ? (review ? "Review" : "Save without AI") : review ? "Estimate and review" : "Estimate and save"}
          </Button>
        </form>
      )}

      {savingLabel && (
        <AddFood
          labelPhotos={savingLabel}
          onClose={() => setSavingLabel(null)}
          onSaved={(food) => {
            setSavingLabel(null);
            setSavedLabel(food.name);
            photos.forEach((p) => URL.revokeObjectURL(p.url));
            setPhotos([]);
            setProblem(null);
            setFoods((list) => [toPickable(food), ...list.filter((f) => f.id !== food.id)]);
          }}
        />
      )}

      {adding && (
        <AddFood
          onClose={() => setAdding(false)}
          onSaved={(food) => {
            setAdding(false);
            setFoods((list) => [toPickable(food), ...list.filter((f) => f.id !== food.id)]);
            setPicked((list) => (list.some((p) => p.id === food.id) ? list : [...list, { id: food.id, amount: "", unit: "serving" }]));
          }}
        />
      )}

      <p className="text-center">
        <Link href="/saved" className="inline-flex min-h-10 items-center font-sans text-sm text-ink-3 underline">
          Log from saved foods
        </Link>
      </p>
    </div>
  );
}
