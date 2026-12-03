// Colours for the spending calendar, measured against the person's own
// daily average so the scale fits a light spender and a heavy one alike:
// green at or under the average, yellow above it, red for an extreme day.

/** The lowest amount that counts as an extreme (red) day. */
export const EXTREME_FLOOR = 200;

/**
 * Daily average, median and no-spend count for a month, from cents per day.
 * Only days up to `lastDay` count, so the current month is not dragged down
 * by days that have not happened yet.
 */
export function monthStats(centsByDay, lastDay) {
  const values = [];
  for (let day = 1; day <= lastDay; day += 1) values.push(centsByDay.get(day) ?? 0);
  const total = values.reduce((sum, cents) => sum + cents, 0);
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length === 0 ? 0
    : sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
  return {
    totalCents: total,
    averageCents: values.length ? Math.round(total / values.length) : 0,
    medianCents: median,
    noSpendDays: values.filter((cents) => cents === 0).length,
  };
}

/** Where red starts: $200, or two and a half times the average if that is higher. */
export function extremeThresholdCents(averageCents) {
  return Math.max(EXTREME_FLOOR * 100, Math.round(averageCents * 2.5));
}

/** "none", "low", "high", "extreme", or "future" for a day not reached yet. */
export function dayLevel(cents, averageCents, isFuture = false) {
  if (isFuture) return "future";
  if (!cents) return "none";
  if (cents <= averageCents) return "low";
  if (cents <= extremeThresholdCents(averageCents)) return "high";
  return "extreme";
}
