import { describe, it, expect } from "vitest";
import { buildSlice } from "@/lib/analytics/data";
import { computeSummaryStats, isUsableSummary, keepsLoggedDays, renderSummaryText, type SummaryOptions } from "@/lib/summaries/templates";
import { periodFor, validateNumbers } from "@/lib/summaries/service";
import { meal } from "./helpers";

const opts: SummaryOptions = { referenceSystem: "fda_dv_2024", customTargets: {}, enabledNutrients: ["protein", "fiber", "iron"], showCalories: true };
const slice = buildSlice("2026-03-02", "2026-03-08", ["2026-03-02", "2026-03-03", "2026-03-04"].map((d) => meal(d, "Tofu bowl", [{ name: "Tofu", nutrients: { protein: 23 } }])));
const stats = computeSummaryStats("weekly", slice, slice, opts);
const text = renderSummaryText(stats, opts);

describe("summary templates", () => {
  it("reports logged days", () => {
    expect(stats).toMatchObject({ loggedDays: 3, totalDays: 7, mealCount: 3 });
    expect(text).toContain("3 of 7 days");
  });

  it("does not report unknown nutrients as zero", () => {
    expect(stats.macros.calories).toMatchObject({ average: null, total: null, percentOfReference: null });
    expect(stats.macros.fiber.total).toBeNull();
    expect(text).not.toMatch(/\b0(\.0)?\s?(g|kcal|mg|%)/);
    expect(text).not.toContain("calories averaged");
    const daily = renderSummaryText(computeSummaryStats("daily", buildSlice("2026-03-02", "2026-03-02", slice.meals.slice(0, 1)), slice, opts), opts);
    expect(daily).not.toContain("fiber to");
    expect(daily).not.toContain("kcal");
  });

  it("handles an empty period", () => {
    const e = buildSlice("2026-03-02", "2026-03-08", []);
    expect(renderSummaryText(computeSummaryStats("weekly", e, e, opts), opts)).toContain("no logged meals");
  });
});

describe("validateNumbers", () => {
  it("accepts figures from the stats", () => {
    expect(validateNumbers("You logged 3 meals on 3 of 7 days, averaging 23 g protein (46%).", stats)).toBe(true);
    expect(validateNumbers("No figures here.", stats)).toBe(true);
  });
  it("rejects invented figures", () => {
    expect(validateNumbers("You averaged 87 g of protein.", stats)).toBe(false);
    expect(validateNumbers("3 meals, about 1850 kcal.", stats)).toBe(false);
  });
});

describe("isUsableSummary", () => {
  it("accepts the computed text and rejects refusals and empty talk", () => {
    expect(isUsableSummary(text, stats)).toBe(true);
    expect(isUsableSummary("I'm sorry, but I can't assist with that request.", stats)).toBe(false);
    expect(isUsableSummary("I’m sorry, I cannot provide advice on 3 meals.", stats)).toBe(false);
    expect(isUsableSummary("You had 3 meals on each of the 7 days.", stats)).toBe(false);
    expect(keepsLoggedDays(text, "You logged food on 3 out of 7 days.")).toBe(true);
    expect(keepsLoggedDays(text, "You logged 3 meals in 7 days.")).toBe(false);
    expect(isUsableSummary("You ate well this week.", stats)).toBe(false);
    expect(isUsableSummary("You averaged 87 g of protein.", stats)).toBe(false);
  });
});

describe("periodFor", () => {
  it("uses Monday weeks and month-to-date", () => {
    expect(periodFor("weekly", "2026-03-08")).toEqual({ start: "2026-03-02", end: "2026-03-08" });
    expect(periodFor("monthly", "2026-03-08")).toEqual({ start: "2026-03-01", end: "2026-03-08" });
  });
});
