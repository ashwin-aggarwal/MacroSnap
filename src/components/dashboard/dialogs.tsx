"use client";
import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Button, Input, Label, Select } from "@/components/ui/primitives";
import { PRESETS, WIDGETS, WIDGET_LIST, type PresetId, type WidgetConfig, type WidgetType } from "@/lib/dashboard/widgets";
import { QUESTIONS } from "@/lib/analytics/questions";
import { subLocalDays } from "@/lib/time";
import { NUTRIENT_LIST, type NutrientKey } from "@/lib/nutrients/registry";

/** Questions that need no extra choice, or only a period or a nutrient with a default. */
const PINNABLE = QUESTIONS.filter((q) => !q.params.includes("food") && !q.params.includes("date"));

export function ConfigDialog({ type, config, showCalories, onApply, onClose }: { type: WidgetType; config: WidgetConfig; showCalories: boolean; onApply: (c: WidgetConfig) => void; onClose: () => void }) {
  const def = WIDGETS[type];
  const [draft, setDraft] = useState<WidgetConfig>({ ...def.defaultConfig, ...config });
  const [limit, setLimit] = useState(String(draft.limit ?? 6));
  const custom = def.configFields.includes("compareDays") && !!draft.periodA && !!draft.periodB;
  const spansOk = !custom || [draft.periodA!, draft.periodB!].every((s) => s.start && s.end && s.start <= s.end);
  const nutrients = NUTRIENT_LIST.filter((n) => showCalories || n.key !== "calories");
  const set = (patch: WidgetConfig) => setDraft((d) => ({ ...d, ...patch }));
  const toggle = (key: NutrientKey, on: boolean) => set({ nutrients: on ? [...(draft.nutrients ?? []), key] : (draft.nutrients ?? []).filter((k) => k !== key) });

  return (
    <Dialog open onClose={onClose} title={`Settings: ${def.name}`}>
      <div className="space-y-3">
        {def.configFields.includes("nutrient") && (
          <Label>
            Nutrient
            <Select value={draft.nutrient} onChange={(e) => set({ nutrient: e.target.value as NutrientKey })}>
              {nutrients.map((n) => (
                <option key={n.key} value={n.key}>
                  {n.name}
                </option>
              ))}
            </Select>
          </Label>
        )}
        {def.configFields.includes("nutrients") && (
          <fieldset>
            <legend className="font-sans text-sm font-medium text-ink-2">Nutrients</legend>
            <div className="grid max-h-60 grid-cols-2 overflow-y-auto border border-line p-2">
              {nutrients.map((n) => (
                <label key={n.key} className="flex min-h-10 items-center gap-2 font-sans text-sm">
                  <input type="checkbox" checked={draft.nutrients?.includes(n.key) ?? false} onChange={(e) => toggle(n.key, e.target.checked)} />
                  {n.name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {def.configFields.includes("days") && (
          <Label>
            Days
            <Select value={draft.days} onChange={(e) => set({ days: Number(e.target.value) as WidgetConfig["days"] })}>
              {[7, 14, 30, 90].map((d) => (
                <option key={d} value={d}>
                  Last {d} days
                </option>
              ))}
            </Select>
          </Label>
        )}
        {def.configFields.includes("chart") && (
          <Label>
            Chart
            <Select value={draft.chart} onChange={(e) => set({ chart: e.target.value as "line" | "bar" })}>
              <option value="line">Line</option>
              <option value="bar">Bar</option>
            </Select>
          </Label>
        )}
        {def.configFields.includes("compareDays") && (
          <Label>
            Compare
            <Select
              value={custom ? "custom" : draft.compareDays}
              onChange={(e) => {
                if (e.target.value !== "custom") return set({ compareDays: Number(e.target.value) as 7 | 30, periodA: undefined, periodB: undefined });
                const today = new Date().toLocaleDateString("en-CA");
                set({ periodA: { start: subLocalDays(today, 13), end: today }, periodB: { start: subLocalDays(today, 27), end: subLocalDays(today, 14) } });
              }}
            >
              <option value={7}>7 days against the 7 before</option>
              <option value={30}>30 days against the 30 before</option>
              <option value="custom">Dates I choose</option>
            </Select>
          </Label>
        )}
        {custom &&
          (["periodA", "periodB"] as const).map((p) => (
            <fieldset key={p} className="grid grid-cols-2 gap-2">
              <legend className="font-sans text-sm font-medium text-ink-2">{p === "periodA" ? "First period" : "Second period"}</legend>
              {(["start", "end"] as const).map((edge) => (
                <Label key={edge}>
                  {edge === "start" ? "From" : "To"}
                  <Input type="date" value={draft[p]?.[edge] ?? ""} onChange={(e) => set({ [p]: { ...draft[p]!, [edge]: e.target.value } })} />
                </Label>
              ))}
            </fieldset>
          ))}
        {!spansOk && <p className="font-sans text-xs text-danger">Fill in every date, with each start on or before its end.</p>}
        {def.configFields.includes("question") && (
          <Label>
            Question
            <Select
              value={draft.questionId}
              onChange={(e) => {
                const q = PINNABLE.find((x) => x.id === e.target.value);
                set({ questionId: e.target.value, questionParams: q?.params.includes("range") ? { days: q.defaultDays <= 7 ? "7" : "30" } : {} });
              }}
            >
              {!PINNABLE.some((q) => q.id === draft.questionId) && <option value={draft.questionId}>Keep the pinned question</option>}
              {PINNABLE.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.label}
                </option>
              ))}
            </Select>
          </Label>
        )}
        {def.configFields.includes("limit") && (
          <Label>
            How many to show (1 to 30)
            <Input type="number" min={1} max={30} value={limit} onChange={(e) => setLimit(e.target.value)} />
          </Label>
        )}
        <Button
          variant="primary"
          disabled={!spansOk}
          onClick={() => onApply(def.configFields.includes("limit") ? { ...draft, limit: Math.min(30, Math.max(1, Math.round(Number(limit)) || 6)) } : draft)}
        >
          Apply
        </Button>
      </div>
    </Dialog>
  );
}

export function AddWidgetDialog({ open, present, onAdd, onClose }: { open: boolean; present: Set<WidgetType>; onAdd: (t: WidgetType) => void; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Add widget">
      <ul className="max-h-[60dvh] divide-y divide-line-soft overflow-y-auto">
        {WIDGET_LIST.map((d) => {
          const taken = !d.multiple && present.has(d.type);
          return (
            <li key={d.type} className="flex items-center justify-between gap-3 py-2">
              <div>
                <p className="font-hand text-lg leading-tight">{d.name}</p>
                <p className="font-sans text-xs text-ink-3">
                  {d.description}
                  {taken && " Already on your dashboard."}
                  {d.type === "pinned_question" && " Choose the question in its settings, or pin one from Insights."}
                </p>
              </div>
              <Button disabled={taken} onClick={() => onAdd(d.type)} aria-label={`Add ${d.name}`}>
                Add
              </Button>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}

export function PresetsDialog({ open, current, busy, onPick, onClose }: { open: boolean; current: string | null; busy: boolean; onPick: (p: PresetId) => void; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Presets">
      <p className="mb-2 font-sans text-sm text-ink-3">Choosing a preset replaces your current layout and saves right away. This cannot be undone.</p>
      <ul className="divide-y divide-line-soft">
        {Object.values(PRESETS).map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 py-2">
            <div>
              <p className="font-hand text-lg leading-tight">{p.name}</p>
              <p className="font-sans text-xs text-ink-3">{p.description}</p>
            </div>
            <Button disabled={busy} onClick={() => onPick(p.id)}>
              {current === p.id ? "Reset" : "Use"}
            </Button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
