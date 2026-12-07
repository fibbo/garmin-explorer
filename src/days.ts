/** A local calendar date as "YYYY-MM-DD". */
export type Day = string;

const DAY_MS = 86_400_000;

function toUtc(day: Day): number {
  const [y, m, d] = day.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromUtc(ms: number): Day {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Local date of `now`. */
export function todayLocal(now: Date = new Date()): Day {
  return fromUtc(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

export function addDays(day: Day, n: number): Day {
  return fromUtc(toUtc(day) + n * DAY_MS);
}

/** Monday of the week containing `day`. */
export function mondayOf(day: Day): Day {
  const weekday = new Date(toUtc(day)).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}

/** Day of a wall clock time stored as UTC milliseconds (`Summary.local`, `Activity.localStart`). */
export function dayOfLocal(localMs: number): Day {
  return fromUtc(localMs);
}

/** Whole days from `from` to `to`. */
export function daysBetween(from: Day, to: Day): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}
