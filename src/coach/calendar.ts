import { addDays, dayOfLocal, mondayOf, type Day } from "../days.ts";
import type { PlanFile, PlanSession } from "../data-format.ts";
import type { Activity } from "../types.ts";

export interface CalendarDay {
  date: Day;
  isToday: boolean;
  isPast: boolean;
  sessions: (PlanSession & { changed: boolean })[];
  /** Activities done that day that no session of that day claims */
  extra: Activity[];
  /** No sessions and no activities */
  rest: boolean;
}

export interface WeekTotals {
  runKm: number;
  minutes: number;
}

export interface CalendarWeek {
  label: string;
  start: Day;
  days: CalendarDay[];
  planned: WeekTotals;
  /** Last week and this week only */
  actual: WeekTotals | null;
}

const LABELS = ["Last week", "This week", "Week 2", "Week 3", "Week 4"];

/** Five calendar weeks, from last week to three weeks ahead. */
export function buildCalendar(
  plan: PlanFile | null,
  activities: Activity[],
  today: Day,
): CalendarWeek[] {
  const start = addDays(mondayOf(today), -7);
  const sessionsByDay = new Map<Day, PlanSession[]>();
  for (const day of plan?.days ?? []) sessionsByDay.set(day.date, day.sessions);
  const changed = new Set(plan?.changed ?? []);
  const activitiesByDay = new Map<Day, Activity[]>();
  for (const a of activities) {
    const day = dayOfLocal(a.localStart.getTime());
    const list = activitiesByDay.get(day) ?? [];
    list.push(a);
    activitiesByDay.set(day, list);
  }

  return LABELS.map((label, w) => {
    const weekStart = addDays(start, w * 7);
    const days: CalendarDay[] = [];
    const planned = { runKm: 0, minutes: 0 };
    const actual = { runKm: 0, minutes: 0 };
    for (let i = 0; i < 7; i++) {
      const date = addDays(weekStart, i);
      const sessions = (sessionsByDay.get(date) ?? []).map((s) => ({
        ...s,
        changed: changed.has(s.id),
      }));
      const dayActivities = activitiesByDay.get(date) ?? [];
      for (const s of sessions) {
        planned.minutes += s.minutes;
        if (s.sport === "run") planned.runKm += s.km ?? 0;
      }
      for (const a of dayActivities) {
        actual.minutes += (a.activeTime ?? 0) / 60;
        if (a.sport === "run") actual.runKm += (a.distance ?? 0) / 1000;
      }
      // A moved session claims an activity of another day, which still shows on its own day
      const claimed = new Set(sessions.flatMap((s) => s.activityIds));
      const extra = dayActivities.filter((a) => !claimed.has(a.id));
      days.push({
        date,
        isToday: date === today,
        isPast: date < today,
        sessions,
        extra,
        rest: !sessions.length && !dayActivities.length,
      });
    }
    return {
      label,
      start: weekStart,
      days,
      planned: totals(planned),
      actual: w < 2 ? totals(actual) : null,
    };
  });
}

function totals(t: WeekTotals): WeekTotals {
  return {
    runKm: Math.round(t.runKm * 10) / 10,
    minutes: Math.round(t.minutes),
  };
}
