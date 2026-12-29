import { servingsFor } from "./amount";
import { parseQuantity } from "./amount";
import { displayName, type LibraryFood } from "./types";

/**
 * Matching meal ingredients to saved foods. Plain word rules, no AI:
 * a wrong match is worse than no match, so anything unclear is returned as
 * candidates for the person to choose from instead of being used silently.
 */

const FILLER = new Set(["the", "a", "an", "of", "with", "and", "or", "in", "my", "some", "fresh", "plain", "style", "cooked", "grilled", "baked", "roasted", "steamed", "fried", "boiled", "sauteed", "toasted", "scrambled", "raw", "sliced", "chopped"]);

const stem = (w: string) => (w.length > 3 ? w.replace(/ies$/, "y").replace(/([^s])s$/, "$1") : w);

export function words(text: string): string[] {
  // An amount in brackets, "(120 ml)", is not part of the name.
  const all = text.toLowerCase().replace(/\([^)]*\d[^)]*\)/g, " ").replace(/['’]s\b/g, "").replace(/[^\p{L}\p{N}%\s]/gu, " ").split(/\s+/).filter(Boolean).map(stem);
  const kept = all.filter((w) => !FILLER.has(w));
  return kept.length ? kept : all;
}

/** The food itself: the last word before a comma ("milk, whole" and "whole milk" are both milk). */
function head(name: string): string {
  const w = words(name.split(",")[0]).filter((x) => !/\d|%/.test(x));
  return w[w.length - 1] ?? "";
}

const sameSet = (a: string[], b: string[]) => {
  const x = new Set(a);
  const y = new Set(b);
  return x.size === y.size && [...x].every((w) => y.has(w));
};
const subset = (a: string[], b: Set<string>) => a.length > 0 && a.every((w) => b.has(w));

const namesOf = (f: LibraryFood) => [f.name, displayName(f), ...(f.brand ? [`${f.brand} ${f.name}`] : []), ...f.aliases];

const isExact = (ingredient: string, f: LibraryFood) => namesOf(f).some((n) => sameSet(words(ingredient), words(n)));

/** The ingredient is a more general name for this food: "milk" for "Fairlife whole milk". */
function isRelated(ingredient: string, f: LibraryFood): boolean {
  const w = words(ingredient);
  return namesOf(f).some((n) => head(n) === head(ingredient) && subset(w, new Set(words(`${f.brand ?? ""} ${n}`))));
}

/**
 * The note names this food by brand ("my acme protein powder") but the ingredient came back as
 * another kind ("whey protein powder"). Worth asking about, unless the note itself mentions that
 * other kind ("fairlife milk ... and almond milk").
 */
function isBrandGuess(ingredient: string, note: Set<string>, f: LibraryFood): boolean {
  if (!f.brand || !subset(words(f.brand), note) || head(ingredient) !== head(f.name) || !note.has(head(f.name))) return false;
  const own = new Set(words(displayName(f)));
  return !words(ingredient).some((w) => !own.has(w) && note.has(w));
}

function isNamedIn(note: Set<string>, f: LibraryFood): boolean {
  if (note.size === 0) return false;
  if (namesOf(f).some((n) => subset(words(n), note))) return true;
  return !!f.brand && subset(words(f.brand), note) && note.has(head(f.name));
}

export interface LibraryMatch {
  food: LibraryFood | null;
  /** Saved foods it might be, when none could be chosen safely. */
  candidates: LibraryFood[];
}

const only = <T,>(list: T[]): T | null => (list.length === 1 ? list[0] : null);

/** Numbers a person has checked, or a food they asked to be used by default. */
const isTrusted = (f: LibraryFood) => f.verified || f.isStaple;

export function matchLibrary(ingredient: string, foods: LibraryFood[], note: string | null = null): LibraryMatch {
  const related = foods.filter((f) => isExact(ingredient, f) || isRelated(ingredient, f));
  const noteWords = new Set(note ? words(note) : []);
  if (related.length === 0) return { food: null, candidates: foods.filter((f) => isBrandGuess(ingredient, noteWords, f)) };
  const trusted = related.filter(isTrusted);
  const exact = trusted.filter((f) => isExact(ingredient, f));
  const named = trusted.filter((f) => isNamedIn(noteWords, f));
  const staples = trusted.filter((f) => f.isStaple);
  const food =
    only(named) ??
    // Several were named: only an exact name can settle it.
    (named.length > 1 ? only(named.filter((f) => exact.includes(f))) : (only(exact) ?? (exact.length > 1 ? only(exact.filter((f) => f.isStaple)) : only(staples))));
  return food ? { food, candidates: related.filter((f) => f !== food) } : { food: null, candidates: related };
}

/** Does this ingredient stand for a staple the person said was in the meal? */
export function coversPick(ingredient: string, pick: LibraryFood): boolean {
  return isExact(ingredient, pick) || namesOf(pick).some((n) => head(n) !== "" && head(n) === head(ingredient));
}

export interface KnownAmount {
  food: LibraryFood;
  quantity: number;
  unit: string | null;
  servings: number;
}

const NUMBER_WORDS: Record<string, string> = { a: "1", an: "1", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", half: "0.5" };

function parsePart(part: string, foods: LibraryFood[]): KnownAmount | null {
  const m = part.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d*\.?\d+|a|an|one|two|three|four|five|six|half)\s*(?:a\s+|an\s+)?(.+)$/i);
  if (!m) return null;
  const quantity = parseQuantity(NUMBER_WORDS[m[1].toLowerCase()] ?? m[1]);
  if (!quantity) return null;
  const rest = m[2].trim().split(/\s+/);
  // Longest unit first: "fl oz", then "cup", then a bare count ("2 protein bars").
  for (const size of [2, 1, 0]) {
    if (rest.length <= size) continue;
    const unit = size ? rest.slice(0, size).join(" ") : null;
    const name = rest.slice(size).join(" ").replace(/^of\s+/i, "");
    const hits = foods.filter((f) => isTrusted(f) && isExact(name, f));
    const food = only(hits);
    if (!food) continue;
    const servings = servingsFor(food, quantity, unit);
    if (servings) return { food, quantity, unit, servings };
  }
  return null;
}

/**
 * A note made up entirely of saved foods with amounts ("1 cup whole milk, 2 protein bars")
 * needs no AI. Returns null if any part is unknown, so nothing is dropped silently.
 */
export function parseKnownMeal(note: string, foods: LibraryFood[]): KnownAmount[] | null {
  if (foods.length === 0) return null;
  const parts = note
    .replace(/^\s*i\s+(?:just\s+)?(?:had|ate|drank)\s+/i, "")
    .split(/[,;\n+]|\.\s|\.$|\s(?:and|with)\s/i)
    .map((p) => p.replace(/^\s*(?:and|with)\s+/i, "").trim())
    .filter(Boolean);
  if (parts.length === 0 || parts.length > 12) return null;
  const out: KnownAmount[] = [];
  for (const p of parts) {
    const known = parsePart(p, foods);
    if (!known) return null;
    out.push(known);
  }
  return out;
}
