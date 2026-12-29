/**
 * Nutrient registry: the single source of truth for which nutrients MacroSnap
 * understands, their canonical units and display rules.
 *
 * Values are stored in the canonical unit listed here. "Missing" always means
 * unknown, never zero.
 */

export type NutrientCategory = "energy" | "macro" | "vitamin" | "mineral" | "other";

export type NutrientUnit = "kcal" | "g" | "mg" | "mcg";

export interface NutrientDefinition {
  key: NutrientKey;
  name: string;
  shortName: string;
  unit: NutrientUnit;
  /** Unit qualifier shown to users, e.g. "RAE", "DFE", "NE". */
  unitNote?: string;
  category: NutrientCategory;
  displayOrder: number;
  decimals: number;
  usdaNutrientIds: number[];
  description?: string;
}

export const NUTRIENT_KEYS = [
  "calories",
  "protein",
  "carbs",
  "fat",
  "saturated_fat",
  "fiber",
  "sugar",
  "added_sugar",
  "vitamin_a",
  "vitamin_c",
  "vitamin_d",
  "vitamin_e",
  "vitamin_k",
  "thiamin",
  "riboflavin",
  "niacin",
  "pantothenic_acid",
  "vitamin_b6",
  "biotin",
  "folate",
  "vitamin_b12",
  "choline",
  "calcium",
  "iron",
  "magnesium",
  "potassium",
  "sodium",
  "zinc",
  "phosphorus",
  "selenium",
  "copper",
  "manganese",
  "iodine",
  "omega3",
] as const;

export type NutrientKey = (typeof NUTRIENT_KEYS)[number];

const def = (
  key: NutrientKey,
  name: string,
  shortName: string,
  unit: NutrientUnit,
  category: NutrientCategory,
  displayOrder: number,
  decimals: number,
  usdaNutrientIds: number[],
  extra: Partial<Pick<NutrientDefinition, "unitNote" | "description">> = {},
): NutrientDefinition => ({ key, name, shortName, unit, category, displayOrder, decimals, usdaNutrientIds, ...extra });

export const NUTRIENTS: Record<NutrientKey, NutrientDefinition> = {
  calories: def("calories", "Calories", "kcal", "kcal", "energy", 0, 0, [1008, 2047, 2048]),
  protein: def("protein", "Protein", "Protein", "g", "macro", 10, 1, [1003]),
  carbs: def("carbs", "Carbohydrates", "Carbs", "g", "macro", 20, 1, [1005]),
  fat: def("fat", "Total fat", "Fat", "g", "macro", 30, 1, [1004]),
  saturated_fat: def("saturated_fat", "Saturated fat", "Sat. fat", "g", "macro", 40, 1, [1258]),
  fiber: def("fiber", "Fiber", "Fiber", "g", "macro", 50, 1, [1079]),
  sugar: def("sugar", "Total sugar", "Sugar", "g", "macro", 60, 1, [2000, 1063]),
  added_sugar: def("added_sugar", "Added sugar", "Added sugar", "g", "macro", 70, 1, [1235], {
    description: "Only known from nutrition labels or label-derived databases.",
  }),
  vitamin_a: def("vitamin_a", "Vitamin A", "Vit A", "mcg", "vitamin", 100, 0, [1106], { unitNote: "RAE" }),
  vitamin_c: def("vitamin_c", "Vitamin C", "Vit C", "mg", "vitamin", 110, 1, [1162]),
  vitamin_d: def("vitamin_d", "Vitamin D", "Vit D", "mcg", "vitamin", 120, 1, [1114]),
  vitamin_e: def("vitamin_e", "Vitamin E", "Vit E", "mg", "vitamin", 130, 1, [1109], { unitNote: "alpha-tocopherol" }),
  vitamin_k: def("vitamin_k", "Vitamin K", "Vit K", "mcg", "vitamin", 140, 0, [1185]),
  thiamin: def("thiamin", "Thiamin (B1)", "B1", "mg", "vitamin", 150, 2, [1165]),
  riboflavin: def("riboflavin", "Riboflavin (B2)", "B2", "mg", "vitamin", 160, 2, [1166]),
  niacin: def("niacin", "Niacin (B3)", "B3", "mg", "vitamin", 170, 1, [1167], { unitNote: "NE" }),
  pantothenic_acid: def("pantothenic_acid", "Pantothenic acid (B5)", "B5", "mg", "vitamin", 180, 1, [1170]),
  vitamin_b6: def("vitamin_b6", "Vitamin B6", "B6", "mg", "vitamin", 190, 2, [1175]),
  biotin: def("biotin", "Biotin (B7)", "B7", "mcg", "vitamin", 200, 1, [1176], {
    description: "Rarely reported in food databases.",
  }),
  folate: def("folate", "Folate (B9)", "Folate", "mcg", "vitamin", 210, 0, [1190, 1177], { unitNote: "DFE" }),
  vitamin_b12: def("vitamin_b12", "Vitamin B12", "B12", "mcg", "vitamin", 220, 2, [1178]),
  choline: def("choline", "Choline", "Choline", "mg", "vitamin", 230, 0, [1180]),
  calcium: def("calcium", "Calcium", "Ca", "mg", "mineral", 300, 0, [1087]),
  iron: def("iron", "Iron", "Fe", "mg", "mineral", 310, 1, [1089]),
  magnesium: def("magnesium", "Magnesium", "Mg", "mg", "mineral", 320, 0, [1090]),
  potassium: def("potassium", "Potassium", "K", "mg", "mineral", 330, 0, [1092]),
  sodium: def("sodium", "Sodium", "Na", "mg", "mineral", 340, 0, [1093]),
  zinc: def("zinc", "Zinc", "Zn", "mg", "mineral", 350, 1, [1095]),
  phosphorus: def("phosphorus", "Phosphorus", "P", "mg", "mineral", 360, 0, [1091]),
  selenium: def("selenium", "Selenium", "Se", "mcg", "mineral", 370, 1, [1103]),
  copper: def("copper", "Copper", "Cu", "mg", "mineral", 380, 2, [1098]),
  manganese: def("manganese", "Manganese", "Mn", "mg", "mineral", 390, 2, [1101]),
  iodine: def("iodine", "Iodine", "I", "mcg", "mineral", 400, 0, [1100], {
    description: "Rarely reported in food databases.",
  }),
  omega3: def("omega3", "Omega-3 fatty acids", "Omega-3", "g", "other", 500, 2, [1404, 1278, 1280, 1272], {
    description: "Sum of ALA, EPA, DPA and DHA where reported.",
  }),
};

export const NUTRIENT_LIST: NutrientDefinition[] = NUTRIENT_KEYS.map((k) => NUTRIENTS[k]).sort(
  (a, b) => a.displayOrder - b.displayOrder,
);

export const MACRO_KEYS: NutrientKey[] = ["calories", "protein", "carbs", "fat", "saturated_fat", "fiber", "sugar", "added_sugar"];
export const VITAMIN_KEYS: NutrientKey[] = NUTRIENT_LIST.filter((n) => n.category === "vitamin").map((n) => n.key);
export const MINERAL_KEYS: NutrientKey[] = NUTRIENT_LIST.filter((n) => n.category === "mineral").map((n) => n.key);
export const MICRO_KEYS: NutrientKey[] = [...VITAMIN_KEYS, ...MINERAL_KEYS, "omega3"];
export const CORE_KEYS: NutrientKey[] = ["calories", "protein", "carbs", "fat", "fiber"];

export function isNutrientKey(value: unknown): value is NutrientKey {
  return typeof value === "string" && (NUTRIENT_KEYS as readonly string[]).includes(value);
}

export function nutrientDef(key: NutrientKey): NutrientDefinition {
  return NUTRIENTS[key];
}

export function formatNutrientUnit(key: NutrientKey): string {
  const d = NUTRIENTS[key];
  return d.unitNote ? `${d.unit} ${d.unitNote}` : d.unit;
}

export function formatNutrientValue(key: NutrientKey, value: number | null | undefined, withUnit = true): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const d = NUTRIENTS[key];
  const decimals = Math.abs(value) >= 100 ? 0 : d.decimals;
  const text = value.toLocaleString("en-US", { maximumFractionDigits: decimals, minimumFractionDigits: 0 });
  return withUnit ? `${text} ${d.unit}` : text;
}
