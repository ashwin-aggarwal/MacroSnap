import { describe, it, expect } from "vitest";
import { massToGrams, roundNutrient, toCanonicalUnit, volumeToMl } from "@/lib/nutrients/units";
import { referenceValueFor } from "@/lib/nutrients/reference";

describe("units", () => {
  it("converts mass and volume", () => {
    expect(massToGrams(2, "oz")).toBeCloseTo(56.699, 3);
    expect(massToGrams(1, "KG")).toBe(1000);
    expect(massToGrams(1, "cup")).toBeNull();
    expect(volumeToMl(2, "tbsp.")).toBeCloseTo(29.5736, 3);
    expect(volumeToMl(1, "g")).toBeNull();
  });
  it("converts to canonical nutrient units", () => {
    expect(toCanonicalUnit("vitamin_d", 400, "IU")).toBe(10);
    expect(toCanonicalUnit("sodium", 1, "g")).toBe(1000);
    expect(toCanonicalUnit("vitamin_b12", 2, "µg")).toBe(2);
    expect(toCanonicalUnit("calcium", 5, "IU")).toBeNull();
    expect(toCanonicalUnit("protein", 100, "kcal")).toBeNull();
  });
  it("rounds by magnitude", () => {
    expect(roundNutrient(123.456)).toBe(123);
    expect(roundNutrient(12.345)).toBe(12.3);
    expect(roundNutrient(1.2345)).toBe(1.23);
    expect(roundNutrient(0.12345)).toBe(0.123);
  });
});

describe("referenceValueFor", () => {
  it("prefers custom targets and flags limit keys", () => {
    expect(referenceValueFor("protein", "fda_dv_2024", { protein: 120 })).toEqual({ value: 120, source: "custom", isLimit: false });
    expect(referenceValueFor("sodium", "fda_dv_2024")).toEqual({ value: 2300, source: "system", isLimit: true });
    expect(referenceValueFor("protein", "fda_dv_2024", { protein: 0 })?.source).toBe("system");
  });
  it("returns null when no reference exists", () => {
    expect(referenceValueFor("omega3", "fda_dv_2024")).toBeNull();
  });
});
