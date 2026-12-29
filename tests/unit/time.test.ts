import { describe, it, expect } from "vitest";
import { addLocalDays, dateRange, inferMealType, instantFromLocal, localDateOf, localTimeOf, weekStartOf } from "@/lib/time";

const tz = "America/New_York";

describe("time", () => {
  it.each([
    ["2026-03-07", "12:00:00", "2026-03-07T17:00:00.000Z"],
    ["2026-03-08", "01:30:00", "2026-03-08T06:30:00.000Z"],
    ["2026-03-08", "03:30:00", "2026-03-08T07:30:00.000Z"],
    ["2026-10-31", "23:59:00", "2026-11-01T03:59:00.000Z"],
    ["2026-11-01", "12:00:00", "2026-11-01T17:00:00.000Z"],
    ["2026-11-01", "23:30:00", "2026-11-02T04:30:00.000Z"],
  ])("round-trips %s %s across DST", (date, time, iso) => {
    const at = instantFromLocal(date, time, tz);
    expect(at.toISOString()).toBe(iso);
    expect(localDateOf(at, tz)).toBe(date);
    expect(localTimeOf(at, tz)).toBe(time);
  });

  it("starts weeks on Monday", () => {
    expect(weekStartOf("2026-03-08")).toBe("2026-03-02");
    expect(weekStartOf("2026-03-09")).toBe("2026-03-09");
  });

  it.each([
    ["03:59", "snack"], ["04:00", "breakfast"], ["10:59", "breakfast"], ["11:00", "lunch"],
    ["16:29", "lunch"], ["16:30", "dinner"], ["20:59", "dinner"], ["21:00", "snack"],
  ])("infers %s as %s", (t, type) => expect(inferMealType(t)).toBe(type));

  it("adds days over month, year and DST boundaries", () => {
    expect(addLocalDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addLocalDays("2026-03-07", 2)).toBe("2026-03-09");
    expect(dateRange("2026-10-31", "2026-11-02")).toEqual(["2026-10-31", "2026-11-01", "2026-11-02"]);
  });
});
