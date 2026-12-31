import { z } from "zod";
import { PRESETS, WIDGETS, widgetTitle, type LayoutWidget, type PresetId, type WidgetSize, type WidgetType } from "@/lib/dashboard/widgets";
import { MEAL_TYPE_LABEL } from "@/lib/format";
import type { Meal } from "@/lib/meals/types";
import { NUTRIENTS, NUTRIENT_KEYS, isNutrientKey, type NutrientKey } from "@/lib/nutrients/registry";
import { scaleNutrients } from "@/lib/nutrition/math";
import { formatLocalDate, isoDateSchemaValid, type MealType } from "@/lib/time";
import { VIEW_KEYS, VIEW_OPTIONS, isViewKey, isViewValue, viewValueLabel, type ViewSettings } from "@/lib/view/settings";

/**
 * The layout chat's whole vocabulary. The model can only fill in this form; it
 * never runs anything. Every line is checked here against what exists, and
 * whatever does not fit is dropped.
 */
export const ACTIONS = [
  "set_view",
  "show_nutrient",
  "use_dashboard_preset",
  "add_widget",
  "remove_widget",
  "resize_widget",
  "move_widget",
  "rename_meal",
  "set_meal_type",
  "set_meal_date",
  "set_meal_time",
  "set_meal_notes",
  "set_meal_portion",
  "delete_meal",
  "set_ingredient_grams",
  "remove_ingredient",
] as const;

export const PlanSchema = z.object({
  reply: z.string().max(600),
  actions: z.array(z.object({ action: z.enum(ACTIONS), target: z.string().max(60).nullable(), value: z.string().max(500).nullable() })).max(12),
});
export type Plan = z.infer<typeof PlanSchema>;

/** One request to the app's ordinary API, which checks it again. */
export interface Call {
  path: string;
  method: "PATCH" | "PUT" | "POST" | "DELETE";
  json?: Record<string, unknown>;
}

export interface Change {
  /** Look changes are applied at once; entry changes wait for the person to say yes. */
  kind: "view" | "entry";
  lines: string[];
  apply: Call[];
  undo: Call[];
}

export interface Snapshot {
  today: string;
  view: ViewSettings;
  theme: string;
  showCalories: boolean;
  nutrients: NutrientKey[];
  widgets: LayoutWidget[];
  /** In the order shown to the model as m1, m2... Only those a plan names need to be loaded. */
  meals: (Meal | null)[];
}

const THEMES: Record<string, string> = { light: "Light paper", dark: "Dark notebook", system: "Match device" };
const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack", "other"];
const has = <T extends object>(o: T, k: string | null): k is Extract<keyof T, string> => k !== null && Object.hasOwn(o, k);

const number = (v: string | null, min: number, max: number): number | null => {
  const n = v !== null && /^\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : NaN;
  return n >= min && n <= max ? n : null;
};
const pick = <T>(list: T[], letter: string, ref: string | null): number => {
  const m = ref?.match(/^([a-z])(\d{1,3})$/);
  const i = m && m[1] === letter ? Number(m[2]) - 1 : -1;
  return i >= 0 && i < list.length ? i : -1;
};

const widgetPayload = (widgets: LayoutWidget[]) => ({ widgets: widgets.map(({ type, size, config, hidden }, position) => ({ type, position, size, config, hidden })) });

/** Which meals, by position, a plan talks about. */
export function mealsNamed(plan: Plan, count: number): number[] {
  return [...new Set(plan.actions.map((a) => pick(Array.from({ length: count }), "m", a.target?.split(".")[0] ?? null)).filter((i) => i >= 0))];
}

/** Turn a filled-in form into changes. `dropped` counts lines that were not allowed or did not match anything. */
export function resolvePlan(plan: Plan, snap: Snapshot): { changes: Change[]; dropped: number } {
  const lines: string[] = [];
  const view: Partial<Record<string, string>> = {};
  const prefs: Record<string, unknown> = {};
  const undoPrefs: Record<string, unknown> = {};
  let nutrients = snap.nutrients;
  // Each entry remembers its first name (w3), so removing one does not shift the rest.
  let widgets = snap.widgets.map((w, i) => ({ ref: `w${i + 1}`, w }));
  let layoutChanged = false;
  const edits = new Map<number, { lines: string[]; patch: Record<string, unknown>; undo: Record<string, unknown>; ingredients: Meal["ingredients"] | null; remove: boolean }>();
  let dropped = 0;

  const editOf = (i: number) => {
    const e = edits.get(i) ?? { lines: [], patch: {}, undo: {}, ingredients: null, remove: false };
    edits.set(i, e);
    return e;
  };

  const run = (action: Plan["actions"][number]["action"], target: string | null, value: string | null): boolean => {
    if (action === "set_view") {
      if (target === "theme" && has(THEMES, value)) {
        prefs.theme = value;
        undoPrefs.theme = snap.theme;
        lines.push(`Theme: ${THEMES[value]}`);
        return true;
      }
      if (target === "showCalories" && (value === "on" || value === "off")) {
        prefs.show_calories = value === "on";
        undoPrefs.show_calories = snap.showCalories;
        lines.push(`Calories: ${value}`);
        return true;
      }
      if (!target || !isViewKey(target) || !isViewValue(target, value)) return false;
      view[target] = value;
      lines.push(`${VIEW_OPTIONS[target].label}: ${viewValueLabel(target, value)}`);
      return true;
    }
    if (action === "show_nutrient") {
      if (!target || !isNutrientKey(target) || (value !== "on" && value !== "off")) return false;
      const next = value === "on" ? [...new Set([...nutrients, target])] : nutrients.filter((k) => k !== target);
      nutrients = next;
      lines.push(`${NUTRIENTS[target].name}: ${value === "on" ? "shown" : "hidden"}`);
      return true;
    }
    if (action === "use_dashboard_preset") {
      if (!has(PRESETS, value)) return false;
      widgets = PRESETS[value as PresetId].widgets.map((p, i) => ({ ref: `new${i}`, w: { id: "", type: p.type, position: i, size: p.size ?? WIDGETS[p.type].defaultSize, config: { ...WIDGETS[p.type].defaultConfig, ...p.config }, hidden: false } }));
      layoutChanged = true;
      lines.push(`Notes and graphs: the ${PRESETS[value as PresetId].name} set`);
      return true;
    }
    if (action === "add_widget") {
      if (!has(WIDGETS, target) || widgets.length >= 60) return false;
      const def = WIDGETS[target as WidgetType];
      if (!def.multiple && widgets.some(({ w }) => w.type === def.type && !w.hidden)) return false;
      const nutrient = def.configFields.includes("nutrient") && value && isNutrientKey(value) ? { nutrient: value } : {};
      const w: LayoutWidget = { id: "", type: def.type, position: widgets.length, size: def.defaultSize, config: { ...def.defaultConfig, ...nutrient }, hidden: false };
      widgets = [...widgets.filter((x) => def.multiple || x.w.type !== def.type), { ref: "new", w }];
      layoutChanged = true;
      lines.push(`Add: ${widgetTitle(w)}`);
      return true;
    }
    if (action === "remove_widget" || action === "resize_widget" || action === "move_widget") {
      const i = widgets.findIndex((x) => x.ref === target);
      if (i < 0) return false;
      const { w } = widgets[i];
      if (action === "remove_widget") {
        widgets = widgets.filter((_, j) => j !== i);
        lines.push(`Remove: ${widgetTitle(w)}`);
      } else if (action === "resize_widget") {
        if (!WIDGETS[w.type]?.allowedSizes.includes(value as WidgetSize)) return false;
        widgets = widgets.map((x, j) => (j === i ? { ...x, w: { ...w, size: value as WidgetSize } } : x));
        lines.push(`${widgetTitle(w)}: ${value}`);
      } else {
        const to = number(value, 1, widgets.length);
        if (to === null) return false;
        const rest = widgets.filter((_, j) => j !== i);
        rest.splice(Math.round(to) - 1, 0, widgets[i]);
        widgets = rest;
        lines.push(`Move ${widgetTitle(w)} to place ${Math.round(to)}`);
      }
      layoutChanged = true;
      return true;
    }

    // Everything below edits a meal the model was shown, as m3, or one of its ingredients, as m3.2.
    const [mealRef, partRef] = (target ?? "").split(".");
    const m = pick(snap.meals, "m", mealRef);
    if (m < 0) return false;
    const meal = snap.meals[m];
    if (!meal) return false;
    const set = (field: string, next: unknown, previous: unknown, line: string) => {
      const e = editOf(m);
      e.patch[field] = next;
      e.undo[field] = previous;
      e.lines.push(line);
      return true;
    };
    const text = value?.trim() ?? "";
    switch (action) {
      case "rename_meal":
        return text !== "" && text.length <= 120 && set("title", text, meal.title, `Rename to “${text}”`);
      case "set_meal_type":
        return MEAL_TYPES.includes(text) && set("mealType", text, meal.mealType, `Move to ${MEAL_TYPE_LABEL[text as MealType].toLowerCase()}`);
      case "set_meal_date":
        return isoDateSchemaValid(text) && text <= snap.today && text >= "2000-01-01" && set("localDate", text, meal.localDate, `Date: ${formatLocalDate(text)}`);
      case "set_meal_time":
        return /^([01]\d|2[0-3]):[0-5]\d$/.test(text) && set("localTime", text, meal.localTime, `Time: ${text}`);
      case "set_meal_notes":
        return set("notes", text || null, meal.notes, text ? `Note: “${text}”` : "Clear the note");
      case "set_meal_portion": {
        const n = number(value, 0.05, 20);
        return n !== null && set("portionMultiplier", n, meal.portionMultiplier, `Portion: ${n} times the recorded amount`);
      }
      case "delete_meal": {
        const e = editOf(m);
        e.remove = true;
        return true;
      }
      default: {
        const p = Number(partRef) - 1;
        const current = (edits.get(m)?.ingredients ?? meal.ingredients)[p];
        if (!current) return false;
        let next = { ...current, included: false };
        let line = `Leave out ${current.name}`;
        if (action === "set_ingredient_grams") {
          const grams = number(value, 0.1, 5000);
          // Without a known weight there is nothing to scale the numbers from.
          if (grams === null || !current.grams) return false;
          const factor = grams / current.grams;
          next = { ...current, grams, gramsSource: "user", quantity: current.quantity === null ? null : Math.round(current.quantity * factor * 100) / 100, nutrients: scaleNutrients(current.nutrients, factor) };
          line = `${current.name}: ${Math.round(current.grams)} g to ${grams} g`;
        }
        const e = editOf(m);
        e.ingredients = (e.ingredients ?? meal.ingredients).map((x, j) => (j === p ? next : x));
        e.lines.push(line);
        return true;
      }
    }
  };

  for (const a of plan.actions) if (!run(a.action, a.target, a.value)) dropped += 1;

  const changes: Change[] = [];
  if (nutrients !== snap.nutrients) {
    prefs.enabled_nutrients = NUTRIENT_KEYS.filter((k) => nutrients.includes(k));
    undoPrefs.enabled_nutrients = snap.nutrients;
  }
  if (Object.keys(view).length) {
    prefs.view_settings = view;
    undoPrefs.view_settings = Object.fromEntries(VIEW_KEYS.filter((k) => k in view).map((k) => [k, snap.view[k]]));
  }
  if (Object.keys(prefs).length || layoutChanged) {
    const change: Change = { kind: "view", lines, apply: [], undo: [] };
    if (Object.keys(prefs).length) {
      change.apply.push({ path: "/api/preferences", method: "PATCH", json: prefs });
      change.undo.push({ path: "/api/preferences", method: "PATCH", json: undoPrefs });
    }
    if (layoutChanged) {
      change.apply.push({ path: "/api/dashboard", method: "PUT", json: widgetPayload(widgets.map((x) => x.w)) });
      change.undo.push({ path: "/api/dashboard", method: "PUT", json: widgetPayload(snap.widgets) });
    }
    changes.push(change);
  }
  for (const [i, e] of edits) {
    const meal = snap.meals[i]!;
    const name = `${meal.title}, ${formatLocalDate(meal.localDate, "short")}`;
    const path = `/api/meals/${meal.id}`;
    if (e.remove) {
      changes.push({ kind: "entry", lines: [`Delete ${name}`], apply: [{ path, method: "DELETE" }], undo: [{ path: `${path}/restore`, method: "POST" }] });
      continue;
    }
    const change: Change = { kind: "entry", lines: [name, ...e.lines], apply: [], undo: [] };
    if (e.ingredients) {
      change.apply.push({ path: `${path}/ingredients`, method: "PUT", json: { ingredients: e.ingredients } });
      change.undo.push({ path: `${path}/ingredients`, method: "PUT", json: { ingredients: meal.ingredients } });
    }
    // Saving ingredients also marks a meal as reviewed, so undo puts that back too.
    if (Object.keys(e.patch).length) change.apply.push({ path, method: "PATCH", json: e.patch });
    change.undo.push({ path, method: "PATCH", json: { ...e.undo, reviewStatus: meal.reviewStatus } });
    changes.push(change);
  }
  return { changes, dropped };
}
