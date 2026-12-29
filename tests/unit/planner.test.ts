import { describe, expect, it } from "vitest";
import { dotRadius, gapHeight, hourOf, hourSpan, plannerDays, sumKnown } from "@/lib/planner";

describe("planner", () => {
  it("shows the last seven days, and whole earlier weeks", () => {
    const now = plannerDays("2026-12-29", "2026-12-29");
    expect([now.length, now[0], now[6]]).toEqual([7, "2026-12-23", "2026-12-29"]);
    expect(plannerDays("2026-12-23", "2026-12-29")).toEqual(now);
    const before = plannerDays("2026-12-22", "2026-12-29");
    expect([before[0], before[6]]).toEqual(["2026-12-16", "2026-12-22"]);
  });
  it("widens the hours only when needed", () => {
    expect(hourSpan([8, 19.5])).toEqual({ from: 6, to: 22 });
    expect(hourSpan([1.5, 23])).toEqual({ from: 0, to: 24 });
    expect(hourOf("19:15:00")).toBe(19.25);
  });
  it("keeps unknown unknown", () => {
    expect(sumKnown([])).toEqual({ total: null, partial: false });
    expect(sumKnown([null, null])).toEqual({ total: null, partial: false });
    expect(sumKnown([200, null])).toEqual({ total: 200, partial: true });
    expect(sumKnown([0, 100])).toEqual({ total: 100, partial: false });
  });
  it("grows circles and gaps within limits", () => {
    expect(dotRadius(100, 100)).toBe(30);
    expect(dotRadius(25, 100)).toBe(18);
    expect(dotRadius(0, 0)).toBe(6);
    expect(gapHeight(0.1)).toBe(28);
    expect(gapHeight(20)).toBe(96);
  });
});
