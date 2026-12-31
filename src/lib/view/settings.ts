import { z } from "zod";

const onOff = [
  ["on", "On"],
  ["off", "Off"],
] as const;

/**
 * Everything about the journal's look that a person, or the layout chat, can
 * change. A closed list: each option has fixed choices, so no value can carry
 * code, markup or styles. The first choice is the default.
 */
export const VIEW_OPTIONS = {
  opensOn: { label: "Journal opens on", choices: [["day", "Day"], ["week", "Week"], ["month", "Month"]] },
  pageOrder: { label: "First page", choices: [["day_first", "The day"], ["week_first", "The week"]] },
  weekChart: { label: "Week chart", choices: onOff },
  circles: { label: "Week chart shows", choices: [["calories", "Calories"], ["protein", "Protein"], ["carbs", "Carbs"], ["fat", "Fat"]] },
  macroBars: { label: "Macro bars", choices: onOff },
  ledger: { label: "Day ledger (nutrient table)", choices: onOff },
  photos: { label: "Photos", choices: onOff },
  ingredients: { label: "Ingredient lists", choices: onOff },
  runningTotal: { label: "Day so far totals", choices: onOff },
  spacing: { label: "Spacing", choices: [["roomy", "Roomy"], ["compact", "Compact"]] },
  textSize: { label: "Text size", choices: [["normal", "Normal"], ["large", "Large"]] },
  paper: { label: "Paper", choices: [["dots", "Dots"], ["lines", "Lines"], ["grid", "Grid"], ["plain", "Plain"]] },
  highlighter: { label: "Highlighter", choices: [["yellow", "Yellow"], ["pink", "Pink"], ["blue", "Blue"], ["green", "Green"]] },
} as const satisfies Record<string, { label: string; choices: readonly (readonly [string, string])[] }>;

export type ViewKey = keyof typeof VIEW_OPTIONS;
export type ViewSettings = { [K in ViewKey]: (typeof VIEW_OPTIONS)[K]["choices"][number][0] };

export const VIEW_KEYS = Object.keys(VIEW_OPTIONS) as ViewKey[];
export const viewValues = (key: ViewKey): string[] => VIEW_OPTIONS[key].choices.map(([v]) => v);
export const isViewKey = (key: string): key is ViewKey => Object.hasOwn(VIEW_OPTIONS, key);
export const isViewValue = (key: ViewKey, value: unknown): value is string => typeof value === "string" && viewValues(key).includes(value);
export const viewValueLabel = (key: ViewKey, value: string): string => VIEW_OPTIONS[key].choices.find(([v]) => v === value)?.[1] ?? value;

export const DEFAULT_VIEW = Object.fromEntries(VIEW_KEYS.map((k) => [k, viewValues(k)[0]])) as ViewSettings;

/** Stored settings over the defaults; anything unknown is ignored. */
export function parseView(raw: unknown): ViewSettings {
  const stored = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return Object.fromEntries(VIEW_KEYS.map((k) => [k, isViewValue(k, stored[k]) ? stored[k] : DEFAULT_VIEW[k]])) as ViewSettings;
}

export const ViewPatchSchema = z.strictObject(Object.fromEntries(VIEW_KEYS.map((k) => [k, z.enum(viewValues(k) as [string, ...string[]]).optional()]))) as unknown as z.ZodType<Partial<ViewSettings>>;
