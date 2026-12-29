import { describe, it, expect } from "vitest";
import { buildSlice } from "@/lib/analytics/data";
import { runQuestion, type QuestionContext } from "@/lib/analytics/questions";
import { subLocalDays } from "@/lib/time";
import { meal } from "./helpers";

const today = "2026-03-30";
const meals = Array.from({ length: 10 }, (_, i) =>
  meal(subLocalDays(today, i), "Chicken bowl", [
    { name: "Chicken breast", nutrients: { protein: 30, calories: 250 } },
    ...(i < 3 ? [{ name: "Lentils", nutrients: { protein: 9, calories: 120 } }] : []),
  ]),
);
const ctx = (m = meals): QuestionContext => ({ today, referenceSystem: "fda_dv_2024", customTargets: {}, enabledNutrients: ["protein", "fiber"], slice: buildSlice(subLocalDays(today, 75), today, m) });

const cases = [
  ["most_eaten_week", {}],
  ["foods_contributing_nutrient", { nutrient: "protein" }],
  ["what_on_date", { date: today }],
  ["times_eaten", { food: "lentils" }],
  ["consistently_below", {}],
] as const;

describe("runQuestion", () => {
  it.each(cases)("%s answers with evidence and a data note", (id, params) => {
    const a = runQuestion(id, ctx(), params)!;
    expect(a.questionId).toBe(id);
    expect(a.headline).toBeTruthy();
    expect(a.evidence.length).toBeGreaterThan(0);
    expect(a.dataNote).toBeTruthy();
    expect(a.insufficient).toBe(false);
  });

  it.each(cases)("%s is insufficient on an empty journal", (id, params) => {
    const a = runQuestion(id, ctx([]), params)!;
    expect(a.insufficient).toBe(true);
    expect(a.headline).toBeTruthy();
    expect(a.dataNote).toBeTruthy();
  });

  it("computes real values", () => {
    expect(runQuestion("most_eaten_week", ctx())!.headline).toContain("Chicken breast, in 7 of 7");
    expect(runQuestion("times_eaten", ctx(), { food: "lentils" })!.mealIds).toHaveLength(3);
  });

  it("returns null for an unknown id", () => expect(runQuestion("nope", ctx())).toBeNull());
});
