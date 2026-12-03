import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import HealthScore from "../components/HealthScore";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stubFetch({ trends, budgets = [] }) {
  const fetchMock = vi.fn(async (url) => {
    const u = String(url);
    if (u.includes("/dashboard/trends")) return { ok: true, status: 200, json: async () => trends };
    if (u.includes("/budgets")) return { ok: true, status: 200, json: async () => budgets };
    return { ok: true, status: 200, json: async () => ({}) };
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const steadySaver = [
  { year: 2026, month: 9, totalIncome: 4000, totalExpenses: 3000, netSavings: 1000 },
  { year: 2026, month: 10, totalIncome: 4000, totalExpenses: 3000, netSavings: 1000 },
  { year: 2026, month: 11, totalIncome: 4000, totalExpenses: 3000, netSavings: 1000 },
];

describe("HealthScore", () => {
  it("shows the score, the educational disclaimer and factor breakdown", async () => {
    stubFetch({ trends: steadySaver });
    render(<HealthScore refreshKey={0} />);
    expect(await screen.findByText(/not a credit score/i)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Financial health" })).toBeTruthy();
    expect(screen.getByText("Savings rate")).toBeTruthy();
    expect(screen.getByText("Positive months")).toBeTruthy();
    expect(screen.getByText(/\/ 100/)).toBeTruthy();
  });

  it("explains when there is not enough history", async () => {
    stubFetch({ trends: [{ year: 2026, month: 11, totalIncome: 4000, totalExpenses: 3000, netSavings: 1000 }] });
    render(<HealthScore refreshKey={0} />);
    expect(await screen.findByText(/not enough history yet/i)).toBeTruthy();
  });
});
