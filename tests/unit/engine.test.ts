import { describe, it, expect } from "vitest";
import { buildSlice, subSlice } from "@/lib/analytics/data";
import { compareRanges, completeness, dailySeries, foodFrequency, foodVariety, gapInsights, nutrientAverage, timesEaten } from "@/lib/analytics/engine";
import { dateRange } from "@/lib/time";
import { meal } from "./helpers";

const opts = { referenceSystem: "fda_dv_2024" };
const slice = buildSlice("2026-03-01", "2026-03-04", [
  meal("2026-03-01", "Oats", [{ name: "Oats", nutrients: { protein: 10, fiber: 4 }, category: "Cereal" }, { name: "Bananas", nutrients: { protein: 2 }, category: "Fruit" }]),
  meal("2026-03-03", "Oats", [{ name: "Oats", nutrients: { protein: 20 }, category: "Cereal" }]),
]);

describe("analytics engine", () => {
  it("treats unlogged days as null", () => {
    expect(dailySeries(slice, "protein").map((d) => d.value)).toEqual([12, null, 20, null]);
    expect(dailySeries(slice, "iron")[0]).toMatchObject({ value: null, logged: true });
  });

  it("averages logged days only", () => {
    expect(nutrientAverage(slice, "protein")).toMatchObject({ average: 16, loggedDays: 2, totalDays: 4, min: 12, max: 20 });
    expect(nutrientAverage(slice, "iron").average).toBeNull();
  });

  it("counts food frequency and variety", () => {
    expect(foodFrequency(slice)[0]).toMatchObject({ name: "Oats", count: 2, firstEaten: "2026-03-01", lastEaten: "2026-03-03" });
    expect(foodVariety(slice)).toMatchObject({ distinctFoods: 2, distinctCategories: 2, loggedDays: 2, mealCount: 2 });
  });

  it("matches singular and plural food queries", () => {
    const eggs = buildSlice("2026-03-01", "2026-03-01", [meal("2026-03-01", "Breakfast", [{ name: "egg, whole, scrambled", nutrients: {} }])]);
    expect(timesEaten(eggs, "eggs").count).toBe(1);
    expect(timesEaten(eggs, "egg").count).toBe(1);
    expect(timesEaten(eggs, "tofu").count).toBe(0);
  });

  it("reports completeness", () => {
    expect(completeness(slice, ["protein", "iron"])).toEqual({ loggedDays: 2, totalDays: 4, mealCount: 2, meanCoverage: 0.5 });
  });

  it("compares ranges", () => {
    const c = compareRanges(subSlice(slice, "2026-03-03", "2026-03-04"), subSlice(slice, "2026-03-01", "2026-03-02"), "protein");
    expect(c.delta).toBe(8);
    expect(c.deltaPercent).toBe(66.7);
    expect(compareRanges(slice, buildSlice("2026-02-01", "2026-02-02", []), "protein").delta).toBeNull();
  });

  describe("gapInsights", () => {
    const window = (protein: number, days: number) => {
      const all = dateRange("2026-03-01", "2026-03-30");
      const meals = all.slice(-days).map((d) => meal(d, "m", [{ name: "tofu", nutrients: { protein } }]));
      const thirty = buildSlice(all[0], all[29], meals);
      return gapInsights(subSlice(thirty, all[23], all[29]), thirty, ["protein"], opts)[0];
    };
    it("says insufficient_data with few days", () => expect(window(5, 2).verdict).toBe("insufficient_data"));
    it("says possible_gap when both windows are low", () => expect(window(5, 10).verdict).toBe("possible_gap"));
    it("says fine when met", () => expect(window(60, 10).verdict).toBe("fine"));
    it("skips limit nutrients", () => expect(gapInsights(slice, slice, ["sodium"], opts)).toEqual([]));
  });
});
