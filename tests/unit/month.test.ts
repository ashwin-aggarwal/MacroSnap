import { describe, expect, it } from "vitest";
import { addLocalMonths, monthWeeks } from "@/lib/time";

describe("month grid", () => {
  it("covers the month in full weeks, Sunday first", () => {
    const dec = monthWeeks("2026-12-31");
    expect(dec).toHaveLength(5);
    expect(dec[0][0]).toBe("2026-11-29");
    expect(dec[4][6]).toBe("2027-01-02");
    expect(monthWeeks("2027-02-10")).toHaveLength(5);
    expect(monthWeeks("2026-02-10")).toHaveLength(4); // Starts on a Sunday and has 28 days.
    expect(monthWeeks("2026-08-15")).toHaveLength(6);
    for (const w of dec) expect(w).toHaveLength(7);
  });
  it("moves by month without skipping a short one", () => {
    expect(addLocalMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(addLocalMonths("2027-01-05", -1)).toBe("2026-12-05");
  });
});
