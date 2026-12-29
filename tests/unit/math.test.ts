import { describe, it, expect } from "vitest";
import { aggregateIngredients, parseTotals, percentOfReference, scalePer100g, scaleTotals, sumTotals } from "@/lib/nutrition/math";
import type { IngredientInput, NutrientMap } from "@/lib/nutrition/types";

const ing = (grams: number | null, nutrients: NutrientMap, included = true): IngredientInput => ({ name: "x", quantity: null, unit: null, grams, gramsSource: "database", included, nutrients });

describe("nutrition math", () => {
  it("scales per-100 g values and leaves unknown keys absent", () => {
    const out = scalePer100g({ protein: 20, iron: 0 }, 150);
    expect(out.protein).toEqual({ value: 30, source: "database" });
    expect(out.iron?.value).toBe(0);
    expect(out.fiber).toBeUndefined();
    expect(scalePer100g({ protein: 20 }, -1)).toEqual({});
  });

  it("weights coverage by grams, takes the weakest source and ignores excluded ingredients", () => {
    const t = aggregateIngredients([
      ing(300, { protein: { value: 10, source: "label" } }),
      ing(100, { protein: { value: 5, source: "ai" } }),
      ing(100, {}),
      ing(1000, { protein: { value: 999, source: "user" } }, false),
    ]);
    expect(t.protein).toEqual({ value: 15, coverage: 0.8, source: "ai", knownCount: 2, totalCount: 3 });
  });

  it("weights by count when any gram weight is unknown", () => {
    const t = aggregateIngredients([ing(900, { protein: { value: 1, source: "database" } }), ing(null, {})]);
    expect(t.protein?.coverage).toBe(0.5);
  });

  it("keeps unknown as null, not zero", () => {
    const t = aggregateIngredients([ing(100, { fiber: { value: null, source: "unknown" } })]);
    expect(t.fiber).toMatchObject({ value: null, coverage: 0, source: "unknown" });
    expect(sumTotals([t, t]).fiber?.value).toBeNull();
    expect(scaleTotals(t, 2).fiber?.value).toBeNull();
  });

  it("sums and scales totals", () => {
    const a = aggregateIngredients([ing(100, { protein: { value: 10, source: "database" } })]);
    const sum = sumTotals([a, a, {}]);
    expect(sum.protein).toMatchObject({ value: 20, knownCount: 2, totalCount: 3 });
    expect(sum.protein?.coverage).toBeCloseTo(2 / 3);
    expect(scaleTotals(a, 0.5).protein?.value).toBe(5);
    expect(sumTotals([])).toEqual({});
  });

  it("computes percent of reference", () => {
    expect(percentOfReference(14, 28)).toBe(50);
    expect(percentOfReference(null, 28)).toBeNull();
    expect(percentOfReference(1, 0)).toBeNull();
  });

  it("round-trips through parseTotals and drops junk", () => {
    const t = aggregateIngredients([ing(100, { protein: { value: 10, source: "database" } })]);
    expect(parseTotals(JSON.parse(JSON.stringify(t)))).toEqual(t);
    expect(parseTotals({ nonsense: { value: 1 }, protein: null })).toEqual({});
    expect(parseTotals(null)).toEqual({});
  });
});
