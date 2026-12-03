import { describe, expect, it } from "vitest";
import { dayLevel, extremeThresholdCents, monthStats } from "../utils/calendarLevels";

describe("calendar levels", () => {
  it("works out the month's average, median and no spend days from the days so far", () => {
    const cents = new Map([[1, 85000], [2, 1000], [4, 3000]]);
    expect(monthStats(cents, 4)).toEqual({ totalCents: 89000, averageCents: 22250, medianCents: 2000, noSpendDays: 1 });
  });

  it("is green at or under the average, yellow above it, red past the extreme line", () => {
    expect(dayLevel(0, 8162)).toBe("none");
    expect(dayLevel(8162, 8162)).toBe("low");
    expect(dayLevel(11840, 8162)).toBe("high");
    expect(dayLevel(85000, 8162)).toBe("extreme");
    expect(dayLevel(0, 8162, true)).toBe("future");
  });

  it("never puts the red line under $200, and raises it for heavy spenders", () => {
    expect(extremeThresholdCents(7000)).toBe(20000);
    expect(extremeThresholdCents(30000)).toBe(75000);
  });
});
