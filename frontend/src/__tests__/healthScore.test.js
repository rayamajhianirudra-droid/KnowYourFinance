import { describe, expect, it } from "vitest";
import { computeHealthScore, MIN_MONTHS } from "../utils/healthScore";

function month(income, expenses) {
  return { totalIncome: income, totalExpenses: expenses, netSavings: income - expenses };
}

describe("computeHealthScore", () => {
  it("says there is not enough data with fewer than the minimum active months", () => {
    const result = computeHealthScore({ months: [month(3000, 2000)] });
    expect(result.enoughData).toBe(false);
    expect(result.minMonths).toBe(MIN_MONTHS);
    expect(result.monthsOfData).toBe(1);
  });

  it("ignores empty months when counting history", () => {
    const result = computeHealthScore({ months: [month(0, 0), month(0, 0), month(3000, 2000)] });
    expect(result.enoughData).toBe(false);
    expect(result.monthsOfData).toBe(1);
  });

  it("gives a strong score to steady saving and a weak one to overspending", () => {
    const saver = computeHealthScore({
      months: [month(4000, 3000), month(4000, 3000), month(4000, 3000)],
    });
    const spender = computeHealthScore({
      months: [month(3000, 3600), month(3000, 3800), month(3000, 3500)],
    });
    expect(saver.enoughData).toBe(true);
    expect(spender.enoughData).toBe(true);
    expect(saver.score).toBeGreaterThan(spender.score);
    expect(saver.score).toBeGreaterThanOrEqual(0);
    expect(saver.score).toBeLessThanOrEqual(100);
    expect(spender.score).toBeGreaterThanOrEqual(0);
    // Saving ~25% of income should land in a good band.
    expect(["Strong", "Fair"]).toContain(saver.band);
  });

  it("includes a budget factor only when budgets are provided", () => {
    const base = [month(4000, 3000), month(4000, 3000)];
    const without = computeHealthScore({ months: base });
    const withBudgets = computeHealthScore({
      months: base,
      budgets: [{ percentUsed: 80 }, { percentUsed: 130 }],
    });
    expect(without.factors.some((f) => f.key === "budget")).toBe(false);
    const budgetFactor = withBudgets.factors.find((f) => f.key === "budget");
    expect(budgetFactor).toBeTruthy();
    // One of two budgets kept.
    expect(budgetFactor.score).toBe(50);
  });

  it("offers suggestions on weak factors and the breakdown is transparent", () => {
    const result = computeHealthScore({
      months: [month(3000, 3600), month(3000, 3800)],
    });
    expect(result.factors.length).toBeGreaterThanOrEqual(3);
    // At least one weak factor carries a suggestion.
    expect(result.factors.some((f) => f.suggestion)).toBe(true);
    // Every factor exposes a 0..100 score and a human-readable detail.
    for (const f of result.factors) {
      expect(f.score).toBeGreaterThanOrEqual(0);
      expect(f.score).toBeLessThanOrEqual(100);
      expect(typeof f.detail).toBe("string");
    }
  });
});
