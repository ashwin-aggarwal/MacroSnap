import type { Mode } from "./types";

const KEY = "macrosnap-log-draft";

/** Text fields only; photos are never written to storage. */
export interface Draft {
  context: string;
  mode: Mode;
  mealType: string;
  /** datetime-local value, or "" for "now". */
  when: string;
}

export function loadDraft(): Partial<Draft> {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Partial<Draft> | null;
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

export function saveDraft(draft: Draft): void {
  try {
    if (!draft.context && !draft.mealType && !draft.when && draft.mode === "photo") window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Storage may be full or blocked; the form still works.
  }
}

export function clearDraft(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
