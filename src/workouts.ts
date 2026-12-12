import type { PlanSession, PlanSport } from "./data-format.ts";
import type { Day } from "./days.ts";

/** Sports a Garmin workout can be built for */
export const SEND_SPORTS: readonly PlanSport[] = [
  "run",
  "bike",
  "swim",
  "strength",
];

export const canSend = (session: PlanSession, date: Day, today: Day) =>
  SEND_SPORTS.includes(session.sport) &&
  date >= today &&
  session.status !== "done";

/** Changes when anything that goes into the workout changes (FNV-1a, base 36) */
export function sessionHash(session: PlanSession, date: Day): string {
  const s = session;
  const text = JSON.stringify([
    date,
    s.sport,
    s.title,
    s.minutes,
    s.km,
    s.intensity,
    s.warmup,
    s.main,
    s.cooldown,
  ]);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}
