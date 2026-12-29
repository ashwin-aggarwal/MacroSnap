import { describe, it, expect } from "vitest";
import { routeDeterministically } from "@/lib/analytics/ask";

// 2026-12-29 is a Tuesday.
const today = "2026-12-29";
const route = (q: string) => routeDeterministically(q, today);

describe("routeDeterministically", () => {
  it("routes dates", () => {
    expect(route("what did I eat yesterday")).toEqual({ questionId: "what_on_date", params: { date: "2026-12-28" } });
    expect(route("What did I eat on Sunday?")?.params.date).toBe("2026-12-27");
    expect(route("what did I eat last tuesday")?.params.date).toBe("2026-12-22");
  });

  it.each([
    "how many times have I eaten eggs this month",
    "how often have I had eggs this month",
    "how many times did I eat eggs this month",
  ])("extracts the food: %s", (q) => {
    expect(route(q)).toEqual({ questionId: "times_eaten", params: { food: "eggs", startDate: "2026-11-30", endDate: today } });
  });

  it("routes nutrient contributors over 7 days", () => {
    expect(route("which foods gave me the most fiber this week")).toEqual({ questionId: "foods_contributing_nutrient", params: { nutrient: "fiber", startDate: "2026-12-23", endDate: today } });
  });

  it.each([
    ["saturated fat", "saturated_fat"],
    ["added sugar", "added_sugar"],
    ["fat", "fat"],
    ["sugar", "sugar"],
    ["vitamin b12", "vitamin_b12"],
    ["vitamin b6", "vitamin_b6"],
  ])("picks the most specific nutrient for %s", (words, key) => {
    expect(route(`which foods gave me the most ${words}`)?.params.nutrient).toBe(key);
  });

  it("returns null for gibberish", () => expect(route("asdf qwer zxcv")).toBeNull());
});
