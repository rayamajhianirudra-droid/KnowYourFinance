// Financial health score - a transparent, explainable estimate built only from
// the person's own figures. It is NOT a credit score and uses no outside data;
// every factor below is computed here in the open so the number can always be
// explained. Pure functions, no I/O, so the logic is easy to test.

export const MIN_MONTHS = 2;

function mean(xs) {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

function clamp(x, lo, hi) {
  return Math.max(lo, Math.min(hi, x));
}

// Map an average savings rate (net / income, as a fraction) to 0..100:
// saving ~20% of income scores 100, breaking even scores 40, and spending more
// than you earn trends toward 0.
function savingsRateToScore(rate) {
  return clamp(Math.round(40 + rate * 300), 0, 100);
}

function band(score) {
  if (score >= 80) return "Strong";
  if (score >= 60) return "Fair";
  if (score >= 40) return "Needs attention";
  return "At risk";
}

/**
 * Builds the health score from recent monthly figures and (optionally) this
 * month's budgets.
 *
 * @param months  array of { totalIncome, totalExpenses, netSavings }, any order,
 *                typically the last 6 months from the trends endpoint.
 * @param budgets array of { percentUsed } for the current month (optional).
 * @returns { enoughData:false, monthsOfData, minMonths }
 *       or { enoughData:true, score, band, factors:[{key,label,score,weight,detail,suggestion}], monthsOfData, savingsRate }
 */
export function computeHealthScore({ months = [], budgets = [] } = {}) {
  const active = months.filter(
    (m) => Number(m.totalIncome) > 0 || Number(m.totalExpenses) > 0
  );

  if (active.length < MIN_MONTHS) {
    return { enoughData: false, monthsOfData: active.length, minMonths: MIN_MONTHS };
  }

  const incomes = active.map((m) => Number(m.totalIncome) || 0);
  const expenses = active.map((m) => Number(m.totalExpenses) || 0);
  const nets = active.map((m) =>
    m.netSavings != null ? Number(m.netSavings) : (Number(m.totalIncome) || 0) - (Number(m.totalExpenses) || 0)
  );

  // Factor 1 - savings rate (average net kept as a share of average income).
  const avgIncome = mean(incomes);
  const avgNet = mean(nets);
  const savingsRate = avgIncome > 0 ? avgNet / avgIncome : 0;
  const savingsScore = savingsRateToScore(savingsRate);

  // Factor 2 - positive cash-flow months.
  const positiveMonths = nets.filter((n) => n >= 0).length;
  const cashFlowScore = Math.round((positiveMonths / active.length) * 100);

  // Factor 3 - spending stability (steadier spending scores higher). Uses the
  // coefficient of variation of monthly expenses.
  const avgExpenses = mean(expenses);
  const stdDev = Math.sqrt(mean(expenses.map((e) => (e - avgExpenses) ** 2)));
  const cv = avgExpenses > 0 ? stdDev / avgExpenses : 0;
  const stabilityScore = clamp(Math.round(100 - cv * 100), 0, 100);

  const factors = [
    {
      key: "savings",
      label: "Savings rate",
      score: savingsScore,
      weight: 0.35,
      detail: `You keep about ${Math.round(savingsRate * 100)}% of your income on an average month.`,
      suggestion: savingsScore < 60 ? "Try to set aside a little more each month - even 5% more builds up." : null,
    },
    {
      key: "cashflow",
      label: "Positive months",
      score: cashFlowScore,
      weight: 0.25,
      detail: `${positiveMonths} of your last ${active.length} months ended with income covering spending.`,
      suggestion: cashFlowScore < 70 ? "Aim for more months where what comes in covers what goes out." : null,
    },
    {
      key: "stability",
      label: "Spending stability",
      score: stabilityScore,
      weight: 0.2,
      detail: cv < 0.25 ? "Your spending is fairly steady from month to month." : "Your spending swings a fair bit month to month.",
      suggestion: stabilityScore < 60 ? "Smoothing out the big monthly swings makes planning easier." : null,
    },
  ];

  // Factor 4 - budget adherence, only when budgets are set this month.
  if (Array.isArray(budgets) && budgets.length > 0) {
    const within = budgets.filter((b) => Number(b.percentUsed) <= 100).length;
    factors.push({
      key: "budget",
      label: "Budget adherence",
      score: Math.round((within / budgets.length) * 100),
      weight: 0.2,
      detail: `You are within ${within} of your ${budgets.length} budgets this month.`,
      suggestion: within / budgets.length < 0.7 ? "Revisit the budgets you overshot, or set ones you can realistically keep." : null,
    });
  }

  const totalWeight = factors.reduce((s, f) => s + f.weight, 0);
  const score = Math.round(factors.reduce((s, f) => s + f.score * f.weight, 0) / totalWeight);

  return { enoughData: true, score, band: band(score), factors, monthsOfData: active.length, savingsRate };
}
