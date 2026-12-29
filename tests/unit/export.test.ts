import { describe, it, expect } from "vitest";
import { toCsvExport } from "@/lib/export";
import type { Meal } from "@/lib/meals/types";

const m: Meal = {
  id: "m1", eatenAt: "2026-03-01T12:00:00Z", timezone: "UTC", localDate: "2026-03-01", localTime: "12:00:00", mealType: "lunch",
  title: 'Soup, "homemade"', userContext: "line one\nline two", notes: null, status: "saved", reviewStatus: "unreviewed", source: "manual", isDemo: false,
  totals: { protein: { value: 0, coverage: 1, source: "database", knownCount: 1, totalCount: 1 } },
  estimation: {}, portionMultiplier: 1, savedFoodId: null, errorMessage: null, deletedAt: null, createdAt: "", updatedAt: "", photos: [],
  ingredients: [{ id: "i1", position: 0, name: "Leek, sliced", quantity: null, unit: null, grams: 100, gramsSource: "user", foodReferenceId: null, foodDescription: null, matchConfidence: null, matchCandidates: [], portionNote: null, included: true, savedFoodId: null, savedFoodVersion: null, libraryCandidates: [], nutrients: {} }],
};

describe("toCsvExport", () => {
  it("escapes commas, quotes and newlines", () => {
    const out = toCsvExport([m]);
    expect(out.meals).toContain('"Soup, ""homemade"""');
    expect(out.meals).toContain('"line one\nline two"');
    expect(out.ingredients).toContain('"Leek, sliced"');
    expect(out.meals.endsWith("\r\n")).toBe(true);
  });
  it("keeps known zero as 0 and unknown as empty", () => {
    const [head, row] = toCsvExport([{ ...m, title: "t", userContext: null }]).meals.trimEnd().split("\r\n").map((l) => l.split(","));
    expect(row[head.indexOf("protein")]).toBe("0");
    expect(row[head.indexOf("iron")]).toBe("");
  });
});
