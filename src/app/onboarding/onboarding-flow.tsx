"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { NutrientCheckboxes, toEnabledList } from "@/components/settings/nutrient-checkboxes";
import { TimeZoneSelect, useDetectedTimeZone } from "@/components/settings/time-zone-select";
import { Annotation, Button, Heading, Input, Label, Sheet, Spinner } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import type { ProviderConfigStatus } from "@/lib/ai/registry";
import { api } from "@/lib/api-client";
import { DEFAULT_PRESET, PRESETS, type PresetId } from "@/lib/dashboard/widgets";
import type { NutrientKey } from "@/lib/nutrients/registry";

type Mode = "deterministic" | "cloud" | "local";

interface Initial {
  timeZone: string;
  keepTimeZone: boolean;
  displayName: string;
  nutrients: NutrientKey[];
  showCalories: boolean;
  summaryMode: Mode;
  cloudOptIn: boolean;
  review: boolean;
}

const TITLES = ["Welcome to MacroSnap", "Where and who", "What to keep an eye on", "Your dashboard", "Summaries", "Before saving", "Ready to go"];

function Choice({ type, name = "summary-mode", checked, onChange, title, children, disabled }: { type: "radio" | "checkbox"; name?: string; checked: boolean; onChange: (v: boolean) => void; title: string; children: ReactNode; disabled?: boolean }) {
  return (
    <label className={`sheet-2 flex gap-3 p-3 font-sans text-sm ${disabled ? "opacity-60" : "cursor-pointer"}`}>
      <input type={type} name={type === "radio" ? name : undefined} className="mt-0.5 h-5 w-5 shrink-0 accent-forest" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="font-medium">{title}</span>
        <span className="block text-ink-3">{children}</span>
      </span>
    </label>
  );
}

export function OnboardingFlow({ initial, cloudReady, cloudIsMock, vision }: { initial: Initial; cloudReady: boolean; cloudIsMock: boolean; vision: ProviderConfigStatus }) {
  const [step, setStep] = useState(0);
  const [tzChoice, setTzChoice] = useState<string | null>(initial.keepTimeZone ? initial.timeZone : null);
  const [name, setName] = useState(initial.displayName);
  const [selected, setSelected] = useState(() => new Set<NutrientKey>(initial.nutrients.filter((k) => k !== "calories")));
  const [calories, setCalories] = useState(initial.showCalories);
  const [mode, setMode] = useState<Mode>(initial.summaryMode);
  const [preset, setPreset] = useState<PresetId>(DEFAULT_PRESET);
  const [review, setReview] = useState(initial.review);
  const [presetTouched, setPresetTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const detected = useDetectedTimeZone();
  const timeZone = tzChoice ?? detected ?? initial.timeZone;
  const { toast } = useToast();
  const top = useRef<HTMLDivElement>(null);
  const last = step === TITLES.length - 1;

  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    top.current?.focus();
    window.scrollTo(0, 0);
  }, [step]);

  function go(next: number) {
    moved.current = true;
    setStep(next);
  }

  async function finish(destination: string) {
    setSaving(true);
    try {
      // Preferences first: onboarding is only marked complete once they are stored.
      await api("/api/preferences", {
        method: "PATCH",
        json: {
          enabled_nutrients: toEnabledList(selected, calories),
          show_calories: calories,
          summary_mode: mode,
          cloud_summaries_opt_in: mode === "cloud",
          review_before_save: review,
        },
      });
      if (preset !== DEFAULT_PRESET || presetTouched) await api("/api/dashboard/preset", { method: "POST", json: { preset } });
      await api("/api/profile", { method: "PATCH", json: { timezone: timeZone, display_name: name.trim() || null, onboarding_completed: true } });
      window.location.href = destination;
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not save your choices", { tone: "error" });
      setSaving(false);
    }
  }

  return (
    <Sheet className="space-y-4">
      <div ref={top} tabIndex={-1} className="outline-none">
        <Annotation>
          page {step + 1} of {TITLES.length}
        </Annotation>
        <Heading level={1}>{TITLES[step]}</Heading>
      </div>

      {step === 0 && (
        <div className="space-y-3 font-serif">
          <p>A food notebook: photograph or describe a meal, get an estimate of what was in it, and look for patterns over time.</p>
          <ul className="list-disc space-y-2 pl-5">
            <li>Numbers from photos and descriptions are estimates. Portions are the hardest part, so correct them when you know better.</li>
            <li>Unknown is not zero. A nutrient with no data is shown as unknown.</li>
            <li>This is not medical advice. MacroSnap does not diagnose or prescribe; ask a clinician about health decisions.</li>
          </ul>
          <Annotation>Want to look around with sample meals? The owner can run “npm run demo:seed”.</Annotation>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <TimeZoneSelect value={timeZone} onChange={setTzChoice} />
          <p className="font-sans text-xs text-ink-3">This decides which day each meal belongs to.</p>
          <div>
            <Label htmlFor="name">Display name (optional)</Label>
            <Input id="name" value={name} maxLength={60} autoComplete="nickname" onChange={(e) => setName(e.target.value)} />
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <label className="flex min-h-10 items-center gap-2 font-sans text-sm font-medium">
            <input type="checkbox" className="h-5 w-5 accent-forest" checked={calories} onChange={(e) => setCalories(e.target.checked)} />
            Show calories
          </label>
          <NutrientCheckboxes selected={selected} onChange={setSelected} />
          <p className="font-sans text-xs text-ink-3">Targets default to FDA Daily Values. You can set your own in Settings.</p>
        </div>
      )}

      {step === 3 && (
        <fieldset className="space-y-2">
          <legend className="mb-2 font-sans text-sm text-ink-2">Pick a starting layout. You can add, remove and rearrange everything later.</legend>
          {Object.values(PRESETS).map((p) => (
            <Choice
              key={p.id}
              type="radio"
              name="preset"
              title={p.name}
              checked={preset === p.id}
              onChange={() => {
                setPreset(p.id);
                setPresetTouched(true);
              }}
            >
              {p.description}
            </Choice>
          ))}
        </fieldset>
      )}

      {step === 4 && (
        <fieldset className="space-y-2">
          <legend className="mb-2 font-sans text-sm text-ink-2">How should daily, weekly and monthly summaries be written?</legend>
          <Choice type="radio" title="Deterministic (default)" checked={mode === "deterministic"} onChange={() => setMode("deterministic")}>
            Free. Built from your computed numbers, with no AI.
          </Choice>
          <Choice type="radio" title="Cloud AI (opt-in)" checked={mode === "cloud"} disabled={!cloudReady} onChange={() => setMode("cloud")}>
            Choosing this opts you in to sending computed statistics, including food and meal names, to an AI provider. Photos are not sent. It can cost money, within your spending limits.
            {!cloudReady && " Not available: the owner has not set SUMMARY_PROVIDER and its key."}
            {cloudIsMock && " Currently a mock provider, so no real AI is used."}
          </Choice>
          <Choice type="radio" title="Local AI (experimental)" checked={mode === "local"} onChange={() => setMode("local")}>
            Free. A small model rewrites summaries in your browser when you ask. It is a 290 MB or larger download that you start yourself in Settings, and many phones cannot run it.
          </Choice>
        </fieldset>
      )}

      {step === 5 && (
        <div className="space-y-3">
          <Choice type="checkbox" title="Review each estimate before it is saved" checked={review} onChange={setReview}>
            Off: meals save immediately and you can correct them afterwards.
          </Choice>
          <p className="font-sans text-sm text-ink-3">You can change any of these choices in Settings.</p>
        </div>
      )}

      {step === 6 && (
        <div className="space-y-3 font-sans text-sm" data-testid="onboarding-ready">
          <div className="sheet-2 p-3">
            <p className="font-medium">Photo and text estimates</p>
            {vision.isMock ? (
              <p className="text-rust-ink">Demo mode. Estimates are made-up placeholders until a real AI is connected: add your API key in Settings under Your AI.</p>
            ) : vision.configured ? (
              <p>
                Connected to {vision.provider} ({vision.model}). Photos and notes you log are sent there to be estimated.
              </p>
            ) : (
              <p className="text-rust-ink">Not connected yet. {vision.problem} You can still log saved foods.</p>
            )}
          </div>
          <div className="sheet-2 p-3">
            <p className="font-medium">Put MacroSnap on your iPhone</p>
            <p>Open this site in Safari, tap Share, then “Add to Home Screen”. Settings has steps for other devices.</p>
          </div>
          <div className="sheet-2 p-3">
            <p className="font-medium">Optional: log from an iPhone Shortcut</p>
            <p>Create a private key and follow the steps in Settings, under “iPhone Shortcut”.</p>
          </div>
        </div>
      )}

      <div className="safe-bottom flex items-center justify-between gap-3 border-t border-line-soft pt-3">
        {step > 0 ? (
          <Button onClick={() => go(step - 1)} disabled={saving}>
            Back
          </Button>
        ) : (
          <span />
        )}
        {saving && <Spinner label="Saving" />}
        {last ? (
          <span className="flex gap-2">
            <Button disabled={saving} onClick={() => void finish("/")}>
              Go to dashboard
            </Button>
            <Button variant="primary" disabled={saving} onClick={() => void finish("/log")}>
              Log your first meal
            </Button>
          </span>
        ) : (
          <Button variant="primary" disabled={saving} onClick={() => go(step + 1)}>
            Next
          </Button>
        )}
      </div>
    </Sheet>
  );
}
