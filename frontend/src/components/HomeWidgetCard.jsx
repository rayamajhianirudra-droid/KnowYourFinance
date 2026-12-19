import { useEffect, useState } from "react";
import { formatCurrency } from "../utils/format";

/**
 * Mobile Home Screen Widget card:
 * - Shows a compact phone-widget preview of Safe-to-Spend + upcoming bills/payments.
 * - Supports one-click PWA install when the browser offers beforeinstallprompt,
 *   plus clear iOS/Android "Add to Home Screen" steps and .ics calendar export
 *   so upcoming payments appear right on the phone's home-screen calendar widget.
 */
export default function HomeWidgetCard({ safeToSpend, bills, totalExpenses, periodLabel }) {
  const [installPrompt, setInstallPrompt] = useState(null);
  const [status, setStatus] = useState("");
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    function onBeforeInstall(e) {
      e.preventDefault();
      setInstallPrompt(e);
    }
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  const upcoming = (bills || []).slice(0, 3);

  async function handlePinToHome() {
    if (installPrompt) {
      installPrompt.prompt();
      const choice = await installPrompt.userChoice.catch(() => null);
      setInstallPrompt(null);
      if (choice?.outcome === "accepted") {
        setStatus("Added KnowYourFinance to your home screen.");
        return;
      }
    }
    setShowGuide((prev) => !prev);
  }

  function exportUpcomingIcs() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T090000Z`;
    const events = upcoming.map((bill, idx) => {
      const nextDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (idx + 1) * 3);
      const day = `${nextDate.getFullYear()}${pad(nextDate.getMonth() + 1)}${pad(nextDate.getDate())}`;
      const summary = `${bill.merchant || bill.description || "Upcoming payment"} (${formatCurrency(bill.amount || 0)})`;
      return [
        "BEGIN:VEVENT",
        `UID:kyf-bill-${idx}-${day}@knowyourfinance`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${day}`,
        `SUMMARY:KYF Payment: ${summary}`,
        "END:VEVENT",
      ].join("\r\n");
    });
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//KnowYourFinance//Upcoming Payments Widget//EN",
      ...events,
      "END:VCALENDAR",
    ].join("\r\n");
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "kyf-upcoming-payments.ics";
    a.click();
    URL.revokeObjectURL(url);
    setStatus("Downloaded upcoming payments calendar (.ics) for your phone widget.");
  }

  function copyWidgetSnapshot() {
    const lines = [
      `KnowYourFinance (${periodLabel})`,
      `Safe to spend: ${formatCurrency(safeToSpend)}`,
      `Period spending: ${formatCurrency(totalExpenses)}`,
      ...(upcoming.length > 0
        ? ["Upcoming payments:", ...upcoming.map((b) => `- ${b.merchant || b.description}: ${formatCurrency(b.amount || 0)}`)]
        : ["No upcoming recurring bills detected yet."]),
    ];
    navigator.clipboard?.writeText(lines.join("\n")).then(
      () => setStatus("Copied compact widget summary to clipboard."),
      () => setStatus("Could not copy summary."),
    );
  }

  return (
    <section className="panel home-widget" aria-label="Phone Home Screen Widget">
      <div className="home-widget__info">
        <span className="home-widget__eyebrow">Mobile Home Screen Widget</span>
        <h2 className="panel-title">Pin upcoming payments &amp; budget to your phone</h2>
        <p className="muted">
          Keep a compact glanceable card on your phone&apos;s home screen showing your safe-to-spend balance and next due bills.
        </p>
        <div className="home-widget__actions">
          <button type="button" className="btn btn--primary" onClick={handlePinToHome}>
            Pin widget to home screen
          </button>
          <button type="button" className="btn btn--secondary" onClick={exportUpcomingIcs} disabled={upcoming.length === 0}>
            Sync to phone calendar (.ics)
          </button>
          <button type="button" className="btn btn--secondary" onClick={copyWidgetSnapshot}>
            Copy snapshot
          </button>
        </div>
        {status && <p className="profile__status" role="status">{status}</p>}
        {showGuide && (
          <div className="home-widget__guide">
            <strong>How to add to your phone home screen:</strong>
            <ul>
              <li><strong>iPhone (Safari):</strong> Tap Share → <em>Add to Home Screen</em>.</li>
              <li><strong>Android (Chrome):</strong> Tap menu (⋮) → <em>Install app</em> or <em>Add to Home screen</em>.</li>
              <li><strong>Calendar Widget:</strong> Use <em>Sync to phone calendar (.ics)</em> above to show due bills in your iOS/Android Calendar widget.</li>
            </ul>
          </div>
        )}
      </div>

      <div className="home-widget__phone" aria-label="Phone widget preview">
        <div className="home-widget__phone-header">
          <span>KnowYourFinance</span>
          <span>Widget</span>
        </div>
        <div className="home-widget__phone-balance">
          <small>Safe to spend</small>
          <strong>{formatCurrency(safeToSpend)}</strong>
        </div>
        <div className="home-widget__phone-bills">
          <small>Upcoming</small>
          {upcoming.length === 0 ? (
            <p className="home-widget__phone-empty">No upcoming bills yet</p>
          ) : (
            <ul>
              {upcoming.map((bill, i) => (
                <li key={bill.key || i}>
                  <span>{bill.merchant || bill.description || "Bill"}</span>
                  <strong>{formatCurrency(bill.amount || 0)}</strong>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
