/**
 * Usage billing months. Each period starts on the subscription's usage anchor plus N whole months
 * (also for annual plans). Day-of-month is clamped (anchor 31 Jan → 28/29 Feb → 31 Mar, measured from the anchor
 * each time so it never drifts). All arithmetic in UTC on the anchor instant.
 */
export function addMonthsClamped(anchor: Date, months: number): Date {
  const y = anchor.getUTCFullYear();
  const m = anchor.getUTCMonth() + months;
  const targetYear = y + Math.floor(m / 12);
  const targetMonth = ((m % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const day = Math.min(anchor.getUTCDate(), lastDay);
  return new Date(Date.UTC(targetYear, targetMonth, day, anchor.getUTCHours(), anchor.getUTCMinutes(), anchor.getUTCSeconds(), anchor.getUTCMilliseconds()));
}

/** The usage period containing `at`. `at` before the anchor is treated as the first period. */
export function usagePeriodFor(anchor: Date, at: Date): { start: Date; end: Date } {
  if (at.getTime() < anchor.getTime()) return { start: anchor, end: addMonthsClamped(anchor, 1) };
  let n = (at.getUTCFullYear() - anchor.getUTCFullYear()) * 12 + (at.getUTCMonth() - anchor.getUTCMonth());
  if (n < 0) n = 0;
  // Step back/forward until start <= at < end (at most one step either way).
  while (n > 0 && addMonthsClamped(anchor, n).getTime() > at.getTime()) n--;
  while (addMonthsClamped(anchor, n + 1).getTime() <= at.getTime()) n++;
  return { start: addMonthsClamped(anchor, n), end: addMonthsClamped(anchor, n + 1) };
}
