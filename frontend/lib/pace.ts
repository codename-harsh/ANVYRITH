const DAY = 86400000;
const midnight = (d: Date) =>
  Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());

// Calendar days from today to a yyyy-mm-dd date, in the reader's time zone.
export function daysUntil(date: string, now = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return;
  const at = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  return Number.isNaN(at) ? undefined : Math.round((at - midnight(now)) / DAY);
}

// Pages to read each day to finish before the exam. On the day itself, and the
// day before, everything left is today's share.
export function pace(
  date: string,
  page: number,
  count: number,
  now = new Date(),
) {
  const days = daysUntil(date, now);
  if (days === undefined || days < 0) return;
  const left = Math.max(0, count - page + 1);
  return { days, left, daily: Math.ceil(left / Math.max(1, days)) };
}
