import { useMemo, useState } from "react";
import { formatCurrency, formatDayCellCurrency } from "../utils/format";
import { displayName } from "../utils/merchant";
import { dayLevel, extremeThresholdCents, monthStats } from "../utils/calendarLevels";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August",
  "September", "October", "November", "December"];

function wholeDollars(cents) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })
    .format(Math.round(cents / 100));
}

function CheckIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12l5 5L20 7" />
    </svg>
  );
}

/**
 * A month of spending, one coloured square per day: green at or under the
 * person's daily average, yellow above it, red for an extreme day. Picking
 * a day shows its total, how it compares, and the expenses behind it.
 * Transfers between the person's own accounts are left out, as everywhere
 * else on the dashboard.
 */
function SpendingCalendar({ transactions, year, month, today }) {
  const [selectedDay, setSelectedDay] = useState(null);
  const expensesByDay = useMemo(() => {
    const prefix = `${year}-${String(month).padStart(2, "0")}-`;
    const days = new Map();
    for (const row of transactions) {
      if (row.type !== "EXPENSE" || row.category === "TRANSFER" || !row.date?.startsWith(prefix) || !(Number(row.amount) > 0)) {
        continue;
      }
      const day = Number(row.date.slice(8, 10));
      const entry = days.get(day) ?? { cents: 0, rows: [] };
      // Add whole cents, so many small amounts cannot drift the way decimals do.
      entry.cents += Math.round(Number(row.amount) * 100);
      entry.rows.push(row);
      days.set(day, entry);
    }
    return days;
  }, [transactions, year, month]);

  const firstWeekday = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const dayCount = new Date(year, month, 0).getDate();
  const monthKey = `${year}-${String(month).padStart(2, "0")}`;
  const todayKey = today?.slice(0, 7);
  // In the current month only days so far count; a future month has none.
  const lastDay = !todayKey || monthKey < todayKey ? dayCount
    : monthKey === todayKey ? Number(today.slice(8, 10)) : 0;

  const stats = useMemo(() => {
    const cents = new Map([...expensesByDay].map(([day, entry]) => [day, entry.cents]));
    return monthStats(cents, lastDay);
  }, [expensesByDay, lastDay]);
  const extremeCents = extremeThresholdCents(stats.averageCents);
  const monthLabel = MONTH_NAMES[month - 1];
  const selected = selectedDay === null ? null : expensesByDay.get(selectedDay);
  const selectedCents = selected?.cents ?? 0;

  let comparison = null;
  if (selectedDay !== null && selectedDay <= lastDay) {
    if (selectedCents === 0) comparison = { text: "A no spend day.", tone: "good" };
    else if (stats.averageCents > 0) {
      const percent = Math.round((selectedCents - stats.averageCents) / stats.averageCents * 100);
      comparison = percent > 0
        ? { text: `${percent}% above your daily average`, tone: "bad" }
        : percent < 0
          ? { text: `${Math.abs(percent)}% below your daily average`, tone: "good" }
          : { text: "Right at your daily average", tone: "good" };
    }
  }

  return (
    <section className="panel spending-calendar" aria-labelledby="spending-calendar-title">
      <div className="spending-calendar__layout">
        <div className="spending-calendar__main">
          <div className="spending-calendar__head">
            <h2 className="panel-title" id="spending-calendar-title">Spending calendar</h2>
            <span className="spending-calendar__month">{monthLabel} {year}</span>
          </div>
          <p className="muted">
            Green is at or under your daily average, yellow is above it, red is over {wholeDollars(extremeCents)}.
            Pick a day to see why.
          </p>
          <div className="spending-calendar__grid">
            {WEEKDAYS.map((day) => <span key={day} className="spending-calendar__weekday">{day}</span>)}
            {Array.from({ length: firstWeekday }, (_, index) => <span key={`empty-${index}`} />)}
            {Array.from({ length: dayCount }, (_, index) => {
              const day = index + 1;
              const entry = expensesByDay.get(day);
              const cents = entry?.cents ?? 0;
              const level = dayLevel(cents, stats.averageCents, day > lastDay && !entry);
              const label = entry ? formatCurrency(cents / 100) : "no expenses recorded";
              return (
                <button
                  key={day}
                  type="button"
                  className={`spending-calendar__day spending-calendar__day--${level}`}
                  aria-label={`${monthLabel} ${day}, ${label}`}
                  aria-pressed={selectedDay === day}
                  onClick={() => setSelectedDay(selectedDay === day ? null : day)}
                >
                  <span className="spending-calendar__date">{day}</span>
                  {entry ? (
                    <>
                      {/* The stylesheet shows one of these, depending on how wide the calendar is. */}
                      <span className="spending-calendar__amount spending-calendar__amount--full">{wholeDollars(cents)}</span>
                      <span className="spending-calendar__amount spending-calendar__amount--short">
                        {formatDayCellCurrency(cents / 100)}
                      </span>
                    </>
                  ) : level === "none" ? (
                    <span className="spending-calendar__nospend"><CheckIcon /><span className="spending-calendar__nospend-text">No spend</span></span>
                  ) : <span className="spending-calendar__amount" aria-hidden="true"> </span>}
                </button>
              );
            })}
          </div>
          <ul className="spending-calendar__legend" aria-label="Colour key">
            <li><span className="spending-calendar__swatch spending-calendar__day--none" />No spend</li>
            <li><span className="spending-calendar__swatch spending-calendar__day--low" />At or under your average</li>
            <li><span className="spending-calendar__swatch spending-calendar__day--high" />Above average</li>
            <li><span className="spending-calendar__swatch spending-calendar__day--extreme" />Over {wholeDollars(extremeCents)}</li>
          </ul>
        </div>

        <aside className="spending-calendar__side">
          <div className="spending-calendar__card" aria-live="polite">
            {selectedDay === null ? (
              <>
                <span className="spending-calendar__card-label">Pick a day</span>
                <p className="muted">See what you spent and the expenses behind it.</p>
              </>
            ) : (
              <>
                <span className="spending-calendar__card-label">
                  {WEEKDAY_NAMES[new Date(year, month - 1, selectedDay).getDay()]}, {monthLabel} {selectedDay}
                </span>
                <span className="spending-calendar__big">{formatCurrency(selectedCents / 100)}</span>
                {comparison && (
                  <span className={`spending-calendar__compare spending-calendar__compare--${comparison.tone}`}>
                    {comparison.text}
                  </span>
                )}
                {selected ? (
                  <ul className="spending-calendar__rows">
                    {[...selected.rows].sort((a, b) => Number(b.amount) - Number(a.amount)).map((row, index) => (
                      <li key={row.id ?? index}>
                        <span title={row.description}>{displayName(row.description)}</span>
                        <span>{formatCurrency(row.amount)}</span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="muted">No expenses recorded for this day.</p>}
              </>
            )}
          </div>
          <div className="spending-calendar__card">
            <span className="spending-calendar__card-label">{monthLabel} at a glance</span>
            <dl className="spending-calendar__stats">
              <div><dt>Total spent</dt><dd>{formatCurrency(stats.totalCents / 100)}</dd></div>
              <div><dt>Daily average</dt><dd>{formatCurrency(stats.averageCents / 100)}</dd></div>
              <div><dt>Typical day (median)</dt><dd>{formatCurrency(stats.medianCents / 100)}</dd></div>
              <div><dt>No spend days</dt><dd className="spending-calendar__good">{stats.noSpendDays}</dd></div>
            </dl>
          </div>
        </aside>
      </div>
    </section>
  );
}

export default SpendingCalendar;
