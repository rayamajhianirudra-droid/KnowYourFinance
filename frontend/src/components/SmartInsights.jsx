import { useMemo, useState } from "react";
import { categoryLabel, formatCurrency } from "../utils/format";

/**
 * Local, privacy-preserving Smart Spending Insights & Coach.
 * Computes actionable insights directly from the user's transactions,
 * recurring bills, and savings goals without sending any data off-device.
 */
export default function SmartInsights({ transactions, report, bills, safeToSpend, goals }) {
  const [question, setQuestion] = useState("leak");

  const analysis = useMemo(() => {
    const expenses = (transactions || []).filter((t) => t.type === "EXPENSE" && t.category !== "TRANSFER");
    const byMerchant = new Map();
    let weekendTotal = 0;
    let weekdayTotal = 0;

    for (const tx of expenses) {
      const amt = Number(tx.amount || 0);
      const key = (tx.description || "Unknown").trim();
      byMerchant.set(key, (byMerchant.get(key) || 0) + amt);
      const d = tx.date ? new Date(`${tx.date}T12:00:00`) : null;
      if (d && !Number.isNaN(d.getTime())) {
        const day = d.getDay();
        if (day === 0 || day === 6) weekendTotal += amt;
        else weekdayTotal += amt;
      }
    }

    const topMerchant = [...byMerchant.entries()].sort((a, b) => b[1] - a[1])[0] || null;
    const topCategory = (report?.categoryBreakdown || [])[0] || null;

    const now = new Date();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const daysLeft = Math.max(1, daysInMonth - now.getDate() + 1);
    const dailyAllowance = safeToSpend > 0 ? safeToSpend / daysLeft : 0;

    const activeGoals = (goals || []).filter((g) => Number(g.targetAmount || 0) > Number(g.currentAmount || 0));
    const goalGap = activeGoals.reduce(
      (sum, g) => sum + Math.max(0, Number(g.targetAmount || 0) - Number(g.currentAmount || 0)),
      0,
    );

    return {
      topMerchant,
      topCategory,
      weekendTotal,
      weekdayTotal,
      daysLeft,
      dailyAllowance,
      activeGoalsCount: activeGoals.length,
      goalGap,
      billsCount: (bills || []).length,
    };
  }, [transactions, report, bills, safeToSpend, goals]);

  if (!transactions || transactions.length === 0) return null;

  const answers = {
    leak: analysis.topCategory
      ? `Your biggest spending category is ${categoryLabel(analysis.topCategory.category)} at ${formatCurrency(analysis.topCategory.total)}. Trimming 15% here frees up ${formatCurrency(Number(analysis.topCategory.total) * 0.15)} this period.`
      : "No expense categories detected yet for this period.",
    merchant: analysis.topMerchant
      ? `Top merchant: "${analysis.topMerchant[0]}" (${formatCurrency(analysis.topMerchant[1])} total).${analysis.weekendTotal > analysis.weekdayTotal * 0.45 ? ` Weekend spending (${formatCurrency(analysis.weekendTotal)}) is a major driver.` : ""}`
      : "No merchant spending recorded yet.",
    pace: safeToSpend >= 0
      ? `You have ${formatCurrency(analysis.dailyAllowance)}/day safe to spend over the remaining ${analysis.daysLeft} days of the month after covering ${analysis.billsCount} recurring bill(s).`
      : `Spending + upcoming bills exceed current period savings by ${formatCurrency(Math.abs(safeToSpend))}. Pause non-essential buys until next paycheck.`,
    goals: analysis.activeGoalsCount > 0
      ? `You have ${analysis.activeGoalsCount} active goal(s) with ${formatCurrency(analysis.goalGap)} remaining. Routing 20% of your top category savings could accelerate completion.`
      : "All current savings goals are funded—or add a new goal below to track your next target.",
  };

  return (
    <section className="panel smart-insights" aria-label="Smart spending insights">
      <div className="smart-insights__header">
        <div>
          <span className="home-widget__eyebrow">On-Device AI Coach</span>
          <h2 className="panel-title">Smart Spending Insights</h2>
        </div>
        <span className="smart-insights__pill">
          Daily safe pace: <strong>{formatCurrency(analysis.dailyAllowance)}/day</strong>
        </span>
      </div>

      <div className="smart-insights__chips" role="tablist" aria-label="Insight prompts">
        {[
          { id: "leak", label: "Where can I save 15%?" },
          { id: "merchant", label: "Biggest spending driver" },
          { id: "pace", label: "Daily spending pace" },
          { id: "goals", label: "Goal readiness" },
        ].map((chip) => (
          <button
            key={chip.id}
            type="button"
            role="tab"
            aria-selected={question === chip.id}
            className={`smart-insights__chip${question === chip.id ? " smart-insights__chip--active" : ""}`}
            onClick={() => setQuestion(chip.id)}
          >
            {chip.label}
          </button>
        ))}
      </div>

      <p className="smart-insights__answer" role="status">{answers[question]}</p>
    </section>
  );
}
