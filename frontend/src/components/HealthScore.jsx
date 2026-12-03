import { useEffect, useState } from "react";
import { getTrends, getBudgets } from "../api";
import { computeHealthScore } from "../utils/healthScore";

function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * A transparent "financial health" estimate built only from the person's own
 * figures. It is clearly labelled as an educational estimate, not a credit
 * score, and every factor is shown with the reason behind it and a suggestion
 * when it is low. With too little history it says so instead of guessing.
 */
export default function HealthScore({ refreshKey }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    Promise.all([
      getTrends(year, month, 6),
      getBudgets(monthKey(now)).catch(() => []),
    ])
      .then(([months, budgets]) => {
        if (!cancelled) setResult(computeHealthScore({ months, budgets }));
      })
      .catch((failure) => {
        if (!cancelled) setError(failure.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [refreshKey]);

  if (loading) return <p role="status">Working out your score…</p>;
  if (error) return <p role="alert">{error}</p>;
  if (!result) return null;

  return (
    <section className="health" aria-labelledby="health-title">
      <h2 id="health-title">Financial health</h2>
      <p className="muted">
        An educational estimate based only on your own data - not a credit score, and never shared.
      </p>

      {!result.enoughData ? (
        <p>
          There is not enough history yet. Add at least {result.minMonths} months of transactions
          (you have {result.monthsOfData}) and your score will appear here.
        </p>
      ) : (
        <>
          <div className="health__score">
            <span className="health__number">{result.score}</span>
            <span className="health__outof"> / 100</span>
            <span className="health__band"> · {result.band}</span>
          </div>
          <p className="muted">Based on your last {result.monthsOfData} months with activity.</p>

          <ul className="health__factors">
            {result.factors.map((factor) => (
              <li key={factor.key} className="health__factor">
                <div className="health__factor-head">
                  <span>{factor.label}</span>
                  <span className="health__factor-score">{factor.score}/100</span>
                </div>
                <div className="health__bar" aria-hidden="true">
                  <div className="health__bar-fill" style={{ width: `${factor.score}%` }} />
                </div>
                <p className="health__detail">{factor.detail}</p>
                {factor.suggestion && <p className="health__suggestion">Suggestion: {factor.suggestion}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
