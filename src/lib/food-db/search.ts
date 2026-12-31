import { BUNDLED, MORE_FOODS, type BundledFood } from "./bundled";
import type { NutrientNumbers } from "@/lib/nutrition/types";

export interface FoodMatch {
  id: string;
  description: string;
  category: string | null;
  source: string;
  score: number;
  per100g: NutrientNumbers;
  portions: { label: string; grams: number }[];
  /** How an online USDA result was obtained; absent for the built-in list. */
  via?: "cache" | "online";
}

const STOP = new Set(["the", "a", "an", "of", "with", "and", "or", "in", "on", "to", "for", "some", "fresh", "plain", "style", "piece", "pieces", "slice", "slices"]);

const SYNONYMS: Record<string, string[]> = {
  chicken: ["chicken", "broilers", "fryers"],
  beef: ["beef"],
  steak: ["beef", "steak"],
  burger: ["beef", "ground", "patty"],
  hamburger: ["beef", "ground", "patty"],
  fries: ["potatoes", "french", "fried"],
  toast: ["bread"],
  scrambled: ["egg", "scrambled"],
  eggs: ["egg"],
  egg: ["egg"],
  rice: ["rice"],
  pasta: ["pasta", "spaghetti", "macaroni"],
  noodles: ["noodles", "pasta"],
  yogurt: ["yogurt"],
  yoghurt: ["yogurt"],
  shrimp: ["shrimp", "crustaceans"],
  prawns: ["shrimp", "crustaceans"],
  cola: ["cola", "carbonated"],
  soda: ["carbonated", "beverages"],
  oil: ["oil"],
  pb: ["peanut", "butter"],
  avocado: ["avocados"],
  banana: ["bananas"],
  apple: ["apples"],
  tomato: ["tomatoes"],
  potato: ["potatoes"],
  carrot: ["carrots"],
  onion: ["onions"],
  pepper: ["peppers"],
  grape: ["grapes"],
  strawberry: ["strawberries"],
  blueberry: ["blueberries"],
  berries: ["blueberries", "strawberries", "raspberries"],
  almond: ["almonds"],
  walnut: ["walnuts"],
  peanut: ["peanuts"],
  bean: ["beans"],
  lentil: ["lentils"],
  oats: ["oats", "oatmeal"],
  oatmeal: ["oats", "oatmeal"],
  bacon: ["pork", "bacon"],
  ham: ["pork", "ham"],
  turkey: ["turkey"],
  salmon: ["salmon"],
  tuna: ["tuna"],
  cheese: ["cheese"],
  milk: ["milk"],
};

const OATS = "Cereals, oats, regular and quick, unenriched, cooked with water (includes boiling and microwaving), without salt";

/**
 * What a bare everyday name means when someone logs a meal: the cooked, ordinary form.
 * Keys are compared after tokenizing, so word order, plurals and commas do not matter.
 */
const EVERYDAY: Record<string, string> = {
  egg: "Egg, whole, cooked, hard-boiled",
  "boiled egg": "Egg, whole, cooked, hard-boiled",
  "fried egg": "Egg, whole, cooked, fried",
  "scrambled egg": "Egg, whole, cooked, scrambled",
  "poached egg": "Egg, whole, cooked, poached",
  salmon: "Fish, salmon, Atlantic, farmed, cooked, dry heat",
  "cooked salmon": "Fish, salmon, Atlantic, farmed, cooked, dry heat",
  "grilled salmon": "Fish, salmon, Atlantic, farmed, cooked, dry heat",
  "baked salmon": "Fish, salmon, Atlantic, farmed, cooked, dry heat",
  pasta: "Pasta, cooked, enriched, without added salt",
  spaghetti: "Pasta, cooked, enriched, without added salt",
  "cooked pasta": "Pasta, cooked, enriched, without added salt",
  chicken: "Chicken, broilers or fryers, breast, meat only, cooked, roasted",
  "chicken breast": "Chicken, broilers or fryers, breast, meat only, cooked, roasted",
  bread: "Bread, white, commercially prepared (includes soft bread crumbs)",
  toast: "Bread, white, commercially prepared, toasted",
  milk: "Milk, reduced fat, fluid, 2% milkfat, with added vitamin A and vitamin D",
};
const GRILLED_BREAST = "Chicken, broiler or fryers, breast, skinless, boneless, meat only, cooked, grilled";
Object.assign(EVERYDAY, {
  oatmeal: OATS,
  porridge: OATS,
  "cooked oats": OATS,
  "cooked oatmeal": OATS,
  noodles: "Noodles, egg, enriched, cooked",
  quinoa: "Quinoa, cooked",
  couscous: "Couscous, cooked",
  lentils: "Lentils, mature seeds, cooked, boiled, without salt",
  chickpeas: "Chickpeas (garbanzo beans, bengal gram), mature seeds, cooked, boiled, without salt",
  "black beans": "Beans, black, mature seeds, cooked, boiled, without salt",
  shrimp: "Crustaceans, shrimp, cooked",
  potato: "Potatoes, baked, flesh and skin, without salt",
  "ground beef": "Beef, ground, 80% lean meat / 20% fat, patty, cooked, broiled",
  tuna: "Fish, tuna, light, canned in water, drained solids",
  "turkey breast": "Turkey, whole, breast, meat only, cooked, roasted",
  coffee: "Beverages, coffee, brewed, prepared with tap water",
  "hot dog": "Frankfurter, beef, heated",
  meatballs: "Meatballs, frozen, Italian style",
  mayonnaise: "Salad dressing, mayonnaise, regular",
  mayo: "Salad dressing, mayonnaise, regular",
  crab: "Crustaceans, crab, blue, cooked, moist heat",
  "rotisserie chicken": "Chicken, broilers or fryers, rotisserie, original seasoning, thigh, meat and skin, cooked",
  "chicken nuggets": "Chicken, nuggets, white meat, precooked, frozen, not reheated",
  "chicken thigh": "Chicken, broilers or fryers, thigh, meat only, cooked, roasted",
  "chicken drumstick": "Chicken, broilers or fryers, drumstick, meat and skin, cooked, roasted",
  "chicken wings": "Chicken, broilers or fryers, wing, meat and skin, cooked, roasted",
  "grilled chicken breast": GRILLED_BREAST,
  "grilled skinless chicken breast": GRILLED_BREAST,
  "fried chicken tenders": "Fast foods, chicken tenders",
  "raw skinless chicken breast": "Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw",
  "pork tenderloin": "Pork, fresh, loin, tenderloin, separable lean and fat, cooked, roasted",
});
const TENDERLOIN = 'Beef, tenderloin, steak, separable lean and fat, trimmed to 1/8" fat, all grades, cooked, broiled';
const SIRLOIN = 'Beef, top sirloin, steak, separable lean and fat, trimmed to 0" fat, all grades, cooked, broiled';
const RIBEYE = 'Beef, rib eye steak, boneless, lip off, separable lean and fat, trimmed to 0" fat, all grades, cooked, grilled';
for (const how of ["", "grilled ", "cooked "]) {
  for (const name of ["beef tenderloin", "filet mignon", "tenderloin steak"]) EVERYDAY[how + name] = TENDERLOIN;
  for (const name of ["steak", "sirloin", "sirloin steak", "beef steak"]) EVERYDAY[how + name] = SIRLOIN;
  for (const name of ["ribeye", "ribeye steak", "rib eye steak"]) EVERYDAY[how + name] = RIBEYE;
  EVERYDAY[`${how}flank steak`] = 'Beef, flank, steak, separable lean and fat, trimmed to 0" fat, all grades, cooked, broiled';
}
const RICE = /^Rice, white, (long|medium|short)-grain.*cooked/i;

const PREP_TOKENS = new Set(["cooked", "raw", "roasted", "grilled", "fried", "baked", "boiled", "steamed", "broiled", "sauteed", "sautéed", "braised", "stewed", "scrambled", "poached", "toasted"]);
const PREP_SYNONYM: Record<string, string> = { grilled: "roasted", sauteed: "cooked", sautéed: "cooked", steamed: "boiled", baked: "roasted", broiled: "roasted" };

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9%\s-]/g, " ")
    .split(/\s+/)
    .map((t) => t.replace(/s$/, "").replace(/ie$/, "y"))
    .filter((t) => t.length > 1 && !STOP.has(t));
}

function expand(tokens: string[]): string[] {
  const out = new Set<string>();
  for (const t of tokens) {
    out.add(t);
    const syn = SYNONYMS[t] ?? SYNONYMS[t + "s"];
    if (syn) for (const s of syn) out.add(s.replace(/s$/, ""));
  }
  return [...out];
}

function foodTokens(f: BundledFood): Set<string> {
  // Parenthetical program notes ("Includes foods for USDA's ...") say nothing about the food and dilute precision.
  return new Set(tokenize(f.description.replace(/\(.*?\)/g, " ") + " " + (f.keywords ?? []).join(" ")));
}

const TOKEN_CACHE = new WeakMap<BundledFood, Set<string>>();
function tokensOf(f: BundledFood): Set<string> {
  let s = TOKEN_CACHE.get(f);
  if (!s) {
    s = foodTokens(f);
    TOKEN_CACHE.set(f, s);
  }
  return s;
}

const keyOf = (text: string) => tokenize(text).sort().join(" ");
let everydayIds: Map<string, string> | null = null;
function everydayId(query: string): string | undefined {
  if (!everydayIds) {
    everydayIds = new Map();
    for (const [name, description] of Object.entries(EVERYDAY)) {
      const food = [...BUNDLED.foods, ...MORE_FOODS].find((f) => f.description === description);
      if (food) everydayIds.set(keyOf(name), food.id);
    }
    const rice = BUNDLED.foods.find((f) => RICE.test(f.description));
    if (rice) for (const name of ["rice", "white rice", "steamed rice", "cooked rice"]) everydayIds.set(keyOf(name), rice.id);
  }
  return everydayIds.get(keyOf(query));
}

/**
 * Score a bundled food against a free-text ingredient name. Deterministic
 * token overlap with light synonym expansion, preparation matching, and a
 * preference for shorter (more generic) descriptions with complete macros.
 */
export function scoreFood(query: string, f: BundledFood): number {
  const qTokens = expand(tokenize(query));
  if (qTokens.length === 0) return 0;
  const fTokens = tokensOf(f);
  let hits = 0;
  let firstHit = false;
  const qPrep = qTokens.map((t) => PREP_SYNONYM[t] ?? t).filter((t) => PREP_TOKENS.has(t));
  for (const [i, t] of qTokens.entries()) {
    const hit = fTokens.has(t) || [...fTokens].some((ft) => ft.startsWith(t) && t.length >= 4);
    if (hit) {
      hits += 1;
      if (i === 0) firstHit = true;
    }
  }
  if (hits === 0) return 0;
  const recall = hits / qTokens.length;
  const precision = hits / Math.max(fTokens.size, 1);
  let score = recall * 0.7 + precision * 0.3;
  if (firstHit) score += 0.1;
  // USDA descriptions lead with the primary food ("Butter, salted"); reward that head term.
  const head = tokenize(f.description)[0];
  const qSet = new Set(qTokens);
  if (head && qSet.has(head)) score += 0.15;
  else if (head && [...qSet].some((t) => head.startsWith(t) && t.length >= 4)) score += 0.06;
  else score -= 0.05;
  // "Cooked" grains and pulses weigh about three times their dry form; never swap one for the other.
  if (qTokens.includes("cooked") && !fTokens.has("cooked") && /cereal|legume|pasta/i.test(f.category ?? "")) score -= 0.25;
  if (qPrep.length > 0 && fTokens.has("raw") && !fTokens.has("cooked")) score -= 0.1;
  for (const p of qPrep) {
    if (fTokens.has(p)) score += 0.08;
    else if ([...fTokens].some((t) => PREP_TOKENS.has(t) && t !== "raw")) score -= 0.02;
  }
  if (qPrep.length === 0 && fTokens.has("raw") && !fTokens.has("cooked")) score -= 0.03;
  if (typeof f.per100g.calories !== "number") score -= 0.15;
  // "Dry heat" is a cooking method, not a dried food.
  if (/\b(dry|dried|dehydrated|powder|concentrate|baby food|infant)\b/i.test(f.description.replace(/dry heat/gi, "")) && !/dry|dried|powder|protein/i.test(query)) score -= 0.12;
  if (/\boil\b/i.test(f.description) && !/\boil\b/i.test(query)) score -= 0.2;
  // A bare "brown rice" means the eaten food, not puffed cereal, flour or uncooked grain (about 3x the calories per gram).
  if (/puffed|flour/i.test(f.description) && !/puffed|flour/i.test(query)) score -= 0.2;
  if (/(oat|rice|soy|almond|coconut) milk/i.test(f.description) && !/milk/i.test(query)) score -= 0.1;
  if (f.category === "Cereal Grains and Pasta" && fTokens.has("raw") && !/raw|dry|uncooked/i.test(query)) score -= 0.15;
  if (/salted|unsalted|with salt|without salt/i.test(f.description)) score -= 0.01;
  score -= Math.min(0.1, f.description.length / 1500);
  return Math.max(0, Math.min(1, score / 1.3));
}

/** A brand or a special version nobody asked for: "McDONALD'S", "fat free", "meatless". */
function unasked(query: string, description: string): number {
  const q = query.toLowerCase();
  const brand = description.match(/[A-Z]{3,}/g)?.some((w) => w !== "USDA" && !q.includes(w.toLowerCase()));
  const special = description.match(/fat[- ]free|low[- ]?fat|low sodium|reduced|meatless|imitation|microwaved|uncooked|unheated|skin only|dough|substitute|topping|relish/gi)?.some((w) => !q.includes(w.toLowerCase()));
  return (brand ? 0.15 : 0) + (special ? 0.1 : 0);
}

/**
 * USDA has no plain chicken tenderloin. It is the inner strip of the breast, so use skinless breast meat,
 * prepared the same way. Breaded and fried tenders are a different food and keep their own entries.
 */
function sameFood(query: string): string {
  const t = tokenize(query);
  const tender = t.some((w) => w === "tenderloin" || w === "tender");
  if (!tender || !t.includes("chicken")) return query;
  if (t.some((w) => /^(barrel|applebee|platter|kid|menu)$/.test(w))) return query;
  if (t.some((w) => /^(fried|crisp|batter|crunchy|fast)/.test(w))) return "fried chicken tenders";
  if (t.some((w) => /^(bread|panko|nugget|frozen)/.test(w))) return "chicken tenders breaded prepared";
  // "Chicken tenders" alone usually means the breaded kind; "tenderloin" means the plain cut.
  const prep = t.filter((w) => PREP_TOKENS.has(w));
  if (!t.includes("tenderloin") && prep.length === 0) return "chicken tenders breaded prepared";
  return t.includes("raw") ? "raw skinless chicken breast" : "grilled skinless chicken breast";
}

export function searchBundledFoods(query: string, limit = 8): FoodMatch[] {
  const q = sameFood(query.trim());
  if (!q) return [];
  const everyday = everydayId(q);
  const rank = (foods: BundledFood[], less: (f: BundledFood) => number): FoodMatch[] =>
    foods
      .map((f) => ({ f, score: f.id === everyday ? 0.98 : scoreFood(q, f) - less(f) }))
      .filter((x) => x.score > 0.15)
      .sort((x, y) => y.score - x.score)
      .slice(0, limit)
      .map(({ f, score }) => ({ id: f.id, description: f.description, category: f.category ?? null, source: f.source, score, per100g: f.per100g, portions: f.portions ?? [] }));
  const main = rank(BUNDLED.foods, () => 0);
  const more = rank(MORE_FOODS, (f) => unasked(q, f.description));
  // The short list answers ordinary words. The long one goes first only when it explains more of what was asked.
  const gaps = (m: FoodMatch | undefined) => (!m || m.score < 0.35 ? Infinity : missingWords(q, m.description).length);
  const moreFirst = more[0]?.id === everyday || (main[0]?.id !== everyday && gaps(more[0]) < gaps(main[0]));
  const [lead, rest] = moreFirst ? [more, main] : [main, more];
  const cap = (lead[0]?.score ?? 1) - 0.001;
  const scored = [...lead, ...rest.map((m) => ({ ...m, score: Math.min(m.score, cap) }))].sort((x, y) => y.score - x.score);
  return scored.slice(0, limit);
}

/** Words of the name that the matched food does not account for: "fortune" for "Cookies, oatmeal". */
export function missingWords(query: string, description: string): string[] {
  const have = tokenize(description);
  const has = (t: string) => have.some((h) => h === t || (t.length >= 4 && h.startsWith(t)) || (h.length >= 4 && t.startsWith(h)));
  return tokenize(query).filter((t) => !PREP_TOKENS.has(t) && !/\d|%/.test(t) && !has(t) && !(SYNONYMS[t] ?? SYNONYMS[t + "s"] ?? []).some((s) => has(s.replace(/s$/, ""))));
}

/** Best match with a confidence threshold; null if nothing is good enough. */
export function bestBundledMatch(query: string, minScore = 0.35): FoodMatch | null {
  const [top] = searchBundledFoods(query, 1);
  return top && top.score >= minScore ? top : null;
}
