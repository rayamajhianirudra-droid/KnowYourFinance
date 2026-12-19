import { useEffect, useMemo, useState } from "react";
import { getBudgets } from "../api";
import { categoryLabel, formatCurrency } from "../utils/format";

const CURRENCY_RATES = {
  USD: { symbol: "$", rate: 1 },
  INR: { symbol: "₹", rate: 84.5 },
  EUR: { symbol: "€", rate: 0.92 },
  GBP: { symbol: "£", rate: 0.79 },
  CAD: { symbol: "CA$", rate: 1.38 },
};

function defaultNextPaycheck() {
  const d = new Date();
  d.setDate(d.getDate() + 14);
  return d.toISOString().slice(0, 10);
}

/**
 * Combines the three 10/10 power features in one clean dashboard panel:
 * 1. Paycheck Countdown & 80%+ Budget Threshold Alerts
 * 2. Multi-Currency Converter & Split-Expense Calculator
 * 3. Tax-Ready Annual Summary CSV Export
 */
export default function TenOutOfTenHub({ transactions, report, safeToSpend, year, month }) {
  const [nextPayday, setNextPayday] = useState(defaultNextPaycheck);
  const [budgets, setBudgets] = useState([]);
  const [currency, setCurrency] = useState("USD");
  const [splitTotal, setSplitTotal] = useState("120");
  const [splitPeople, setSplitPeople] = useState("3");
  const [splitNote, setSplitNote] = useState("Dinner / shared bill");
  const [status, setStatus] = useState("");

  useEffect(() => {
    let active = true;
    if (!year || !month || typeof getBudgets !== "function") return undefined;
    const monthKey = `${year}-${String(month).padStart(2, "0")}`;
    getBudgets(monthKey)
      .then((rows) => { if (active && Array.isArray(rows)) setBudgets(rows); })
      .catch(() => {});
    return () => { active = false; };
  }, [year, month]);

  const daysToPaycheck = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(`${nextPayday}T00:00:00`);
    if (Number.isNaN(target.getTime())) return 14;
    return Math.max(1, Math.ceil((target - today) / (1000 * 60 * 60 * 24)));
  }, [nextPayday]);

  const budgetAlerts = useMemo(() => {
    const breakdown = report?.categoryBreakdown || [];
    const spentMap = new Map(breakdown.map((c) => [c.category, Number(c.total || 0)]));
    return budgets
      .map((b) => {
        const limit = Number(b.monthlyLimit || b.limitAmount || 0);
        const spent = spentMap.get(b.category) || 0;
        const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
        return { category: b.category, limit, spent, pct };
      })
      .filter((item) => item.limit > 0 && item.pct >= 80)
      .sort((a, b) => b.pct - a.pct);
  }, [budgets, report]);

  const convertedSafe = useMemo(() => {
    const cfg = CURRENCY_RATES[currency] || CURRENCY_RATES.USD;
    const val = (Number(safeToSpend || 0) * cfg.rate).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return `${cfg.symbol}${val}`;
  }, [safeToSpend, currency]);

  const perPerson = useMemo(() => {
    const total = Math.max(0, Number(splitTotal || 0));
    const count = Math.max(1, Number(splitPeople || 1));
    return total / count;
  }, [splitTotal, splitPeople]);

  function copySplit() {
    const msg = `${splitNote}: ${formatCurrency(Number(splitTotal || 0))} split ${splitPeople} ways = ${formatCurrency(perPerson)} each.`;
    navigator.clipboard?.writeText(msg).then(
      () => setStatus("Copied split-expense summary to clipboard."),
      () => setStatus("Could not copy split summary."),
    );
  }

  function exportTaxSummary() {
    const targetYear = year || new Date().getFullYear();
    const rows = (transactions || []).filter((t) => String(t.date || "").startsWith(String(targetYear)));
    const byCat = new Map();
    let totalIncome = 0;
    let totalExpenses = 0;

    for (const tx of rows) {
      const amt = Number(tx.amount || 0);
      if (tx.type === "INCOME") totalIncome += amt;
      else if (tx.type === "EXPENSE" && tx.category !== "TRANSFER") totalExpenses += amt;
      const key = `${tx.type}|${tx.category || "OTHER"}`;
      byCat.set(key, (byCat.get(key) || 0) + amt);
    }

    const lines = [
      "KnowYourFinance Tax-Ready Annual Summary",
      `Tax Year,${targetYear}`,
      `Total Income,${totalIncome.toFixed(2)}`,
      `Total Expenses,${totalExpenses.toFixed(2)}`,
      `Net Savings,${(totalIncome - totalExpenses).toFixed(2)}`,
      "",
      "Type,Category,Amount",
      ...[...byCat.entries()].map(([key, amt]) => {
        const [type, cat] = key.split("|");
        return `${type},"${categoryLabel(cat)}",${amt.toFixed(2)}`;
      }),
    ];

    const blob = new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kyf-tax-summary-${targetYear}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setStatus(`Exported ${targetYear} tax-ready CSV summary (${rows.length} transactions).`);
  }

  return (
    <section className="panel power-hub" aria-label="Paycheck, multi-currency, split & tax tools">
      <div className="power-hub__header">
        <div>
          <span className="home-widget__eyebrow">Pro Power Tools</span>
          <h2 className="panel-title">Paycheck Countdown, Multi-Currency &amp; Tax Export</h2>
        </div>
        <button type="button" className="btn btn--primary" onClick={exportTaxSummary}>
          Export Tax Summary (.csv)
        </button>
      </div>

      {status && <p className="profile__status" role="status">{status}</p>}

      <div className="power-hub__grid">
        <div className="power-hub__card">
          <span className="power-hub__label">Paycheck Countdown &amp; Budget Alerts</span>
          <div className="power-hub__countdown">
            <strong>{daysToPaycheck} day{daysToPaycheck === 1 ? "" : "s"}</strong>
            <span>until next paycheck ({formatCurrency(Math.max(0, safeToSpend) / daysToPaycheck)}/day)</span>
          </div>
          <label className="power-hub__field">
            <span>Next payday</span>
            <input type="date" value={nextPayday} onChange={(e) => setNextPayday(e.target.value)} />
          </label>
          {budgetAlerts.length > 0 ? (
            <ul className="power-hub__alerts">
              {budgetAlerts.map((a) => (
                <li key={a.category} className={a.pct >= 100 ? "power-hub__alert--over" : "power-hub__alert--warn"}>
                  {categoryLabel(a.category)}: <strong>{a.pct}%</strong> of {formatCurrency(a.limit)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted power-hub__note">No categories above 80% budget limit.</p>
          )}
        </div>

        <div className="power-hub__card">
          <span className="power-hub__label">Multi-Currency &amp; Split Expense</span>
          <div className="power-hub__currency">
            <select aria-label="Display currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {Object.keys(CURRENCY_RATES).map((code) => (
                <option key={code} value={code}>{code}</option>
              ))}
            </select>
            <strong>{convertedSafe}</strong>
            <span className="muted">safe to spend</span>
          </div>

          <div className="power-hub__split">
            <input type="text" aria-label="Split description" value={splitNote}
              onChange={(e) => setSplitNote(e.target.value)} placeholder="Shared expense" />
            <div className="power-hub__split-row">
              <input type="number" min="0" step="0.01" aria-label="Split amount"
                value={splitTotal} onChange={(e) => setSplitTotal(e.target.value)} />
              <span>÷</span>
              <input type="number" min="1" max="50" aria-label="Number of people"
                value={splitPeople} onChange={(e) => setSplitPeople(e.target.value)} />
              <strong>= {formatCurrency(perPerson)}</strong>
              <button type="button" className="btn btn--secondary" onClick={copySplit}>Copy</button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
