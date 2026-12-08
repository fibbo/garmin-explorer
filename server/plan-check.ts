// Validates the plan Claude returns, protects past days and works out what changed.

import { PLAN_SPORTS } from "../src/data-format.ts";
import type {
  PlanDay,
  PlanDraft,
  PlanFile,
  PlanPhase,
  PlanSession,
} from "../src/data-format.ts";
import { addDays, mondayOf } from "../src/days.ts";
import type { Day } from "../src/days.ts";

const STATUSES = ["done", "missed", "moved"] as const;
const WINDOW_DAYS = 35;

/** The days a plan covers: last week's Monday to the Sunday three weeks after this week. */
export function planWindow(today: Day): { start: Day; end: Day } {
  const start = addDays(mondayOf(today), -7);
  return { start, end: addDays(start, WINDOW_DAYS - 1) };
}

/** How a session's intensity is written, for the prompt and the schema */
export const INTENSITY_FORMAT =
  'The heart rate zone (Z1 to Z5, the zones in the activity data) and/or a target pace range, for example "Z2", "4:50-5:00/km" or "Z4, 4:10-4:15/km". For strength or other sessions, an effort like "RPE 6/10".';

const str = { type: "string" };
const nullableStr = { type: ["string", "null"] };

function object(properties: Record<string, unknown>) {
  return {
    type: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  };
}

/** JSON Schema of a PlanDraft, for `claude --json-schema` */
export const PLAN_SCHEMA = object({
  note: object({ title: str, text: str }),
  phases: {
    type: "array",
    items: object({ name: str, start: str, end: str, focus: str }),
  },
  days: {
    type: "array",
    items: object({
      date: str,
      sessions: {
        type: "array",
        items: object({
          id: str,
          sport: { type: "string", enum: [...PLAN_SPORTS] },
          title: str,
          short: str,
          minutes: { type: "number" },
          km: { type: ["number", "null"] },
          intensity: { type: "string", description: INTENSITY_FORMAT },
          warmup: str,
          main: str,
          cooldown: str,
          why: str,
          status: { type: ["string", "null"], enum: [...STATUSES, null] },
          movedTo: nullableStr,
          activityIds: { type: "array", items: { type: "number" } },
        }),
      },
    }),
  },
});

export class PlanError extends Error {}

function fail(message: string): never {
  throw new PlanError(message);
}

function isDay(value: unknown): value is Day {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (month < 1 || month > 12 || day < 1) return false;
  return addDays(value, 0) === value;
}

function record(value: unknown, what: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    fail(`${what} is not an object`);
  return value as Record<string, unknown>;
}

function list(value: unknown, what: string): unknown[] {
  if (!Array.isArray(value)) fail(`${what} is not a list`);
  return value;
}

function text(o: Record<string, unknown>, key: string, what: string): string {
  const value = o[key];
  if (typeof value !== "string") fail(`${what}: ${key} is not text`);
  return value;
}

function dayField(o: Record<string, unknown>, key: string, what: string): Day {
  const value = o[key];
  if (!isDay(value))
    fail(`${what}: ${key} is not a valid date (YYYY-MM-DD): ${String(value)}`);
  return value;
}

function checkSession(
  value: unknown,
  date: Day,
  ctx: { today: Day; activityIds: Set<number> },
  window: { start: Day; end: Day },
  seenIds: Set<string>,
): PlanSession {
  const o = record(value, `A session on ${date}`);
  const id = o.id;
  if (typeof id !== "string" || id === "")
    fail(`A session on ${date} has no id`);
  const what = `Session ${id} on ${date}`;
  if (seenIds.has(id)) fail(`Session id ${id} is used twice`);
  seenIds.add(id);

  const sport = o.sport;
  if (!PLAN_SPORTS.includes(sport as never))
    fail(`${what}: unknown sport ${JSON.stringify(sport)}`);

  const minutes = o.minutes;
  if (typeof minutes !== "number" || !(minutes >= 0 && minutes <= 600))
    fail(`${what}: minutes must be a number from 0 to 600`);

  const km = o.km;
  if (km !== null && (typeof km !== "number" || !(km >= 0 && km <= 200)))
    fail(`${what}: km must be empty or a number from 0 to 200`);

  const status = o.status;
  if (status !== null && !STATUSES.includes(status as never))
    fail(`${what}: unknown status ${JSON.stringify(status)}`);
  if (status !== null && date > ctx.today)
    fail(`${what}: status ${status} is set on a day after today`);

  let movedTo: Day | null = null;
  if (o.movedTo !== null) {
    movedTo = dayField(o, "movedTo", what);
    if (movedTo < window.start || movedTo > window.end)
      fail(
        `${what}: movedTo ${movedTo} is outside the plan window ${window.start} to ${window.end}`,
      );
  }

  const activityIds = list(o.activityIds, `${what}: activityIds`).map((a) => {
    if (typeof a !== "number" || !ctx.activityIds.has(a))
      fail(`${what}: unknown activity id ${String(a)}`);
    return a;
  });

  return {
    id,
    sport: sport as PlanSession["sport"],
    title: text(o, "title", what),
    short: text(o, "short", what),
    minutes,
    km,
    intensity: text(o, "intensity", what),
    warmup: text(o, "warmup", what),
    main: text(o, "main", what),
    cooldown: text(o, "cooldown", what),
    why: text(o, "why", what),
    status: status as PlanSession["status"],
    movedTo,
    activityIds,
  };
}

/** Validates what Claude returned and returns a clean copy. Throws a PlanError with a readable message. */
export function checkDraft(
  draft: unknown,
  ctx: { today: Day; activityIds: Set<number> },
): PlanDraft {
  const root = record(draft, "The plan");
  const window = planWindow(ctx.today);

  const noteIn = record(root.note, "The plan note");
  const note = {
    title: text(noteIn, "title", "The plan note"),
    text: text(noteIn, "text", "The plan note"),
  };
  if (note.text.trim() === "") fail("The plan note has no text");

  const phases = list(root.phases, "The phases").map((p): PlanPhase => {
    const o = record(p, "A phase");
    const name = text(o, "name", "A phase");
    const what = `Phase ${name}`;
    const phase = {
      name,
      start: dayField(o, "start", what),
      end: dayField(o, "end", what),
      focus: text(o, "focus", what),
    };
    if (phase.end < phase.start)
      fail(
        `Phase ${name} ends (${phase.end}) before it starts (${phase.start})`,
      );
    return phase;
  });

  const seenDates = new Set<Day>();
  const seenIds = new Set<string>();
  const days = list(root.days, "The days").map((d): PlanDay => {
    const o = record(d, "A day");
    const date = dayField(o, "date", "A day");
    if (date < window.start || date > window.end)
      fail(
        `Day ${date} is outside the plan window ${window.start} to ${window.end}`,
      );
    if (seenDates.has(date)) fail(`Day ${date} is listed twice`);
    seenDates.add(date);
    const sessions = list(o.sessions, `Day ${date}: sessions`).map((s) =>
      checkSession(s, date, ctx, window, seenIds),
    );
    return { date, sessions };
  });

  return { note, phases, days };
}

function windowDates(today: Day): Day[] {
  const { start } = planWindow(today);
  return Array.from({ length: WINDOW_DAYS }, (_, i) => addDays(start, i));
}

/**
 * Days before today keep the old plan's sessions and take only the status,
 * movedTo and activityIds from the draft session with the same id on the same day.
 * Later sessions whose id a kept past session already uses get a new id.
 * Returns every day of the window.
 */
export function mergePastDays(
  old: PlanFile | null,
  draft: PlanDraft,
  today: Day,
): PlanDay[] {
  const draftDays = new Map(draft.days.map((d) => [d.date, d.sessions]));
  const oldDays = new Map((old?.days ?? []).map((d) => [d.date, d.sessions]));
  const dates = windowDates(today);

  const used = new Set<string>();
  const past = new Map<Day, PlanSession[]>();
  if (old)
    for (const date of dates) {
      if (date >= today) break;
      const sessions = (oldDays.get(date) ?? []).map((s) => {
        const update = draftDays.get(date)?.find((d) => d.id === s.id);
        if (!update) return s;
        return {
          ...s,
          status: update.status,
          movedTo: update.movedTo,
          activityIds: update.activityIds,
        };
      });
      sessions.forEach((s) => used.add(s.id));
      past.set(date, sessions);
    }

  const uniqueId = (id: string) => {
    let next = id;
    for (let n = 2; used.has(next); n++) next = `${id}-${n}`;
    return next;
  };

  return dates.map((date) => {
    const kept = past.get(date);
    if (kept) return { date, sessions: kept };
    const sessions = (draftDays.get(date) ?? []).map((s) => {
      if (!old) return s;
      const id = uniqueId(s.id);
      used.add(id);
      return id === s.id ? s : { ...s, id };
    });
    return { date, sessions };
  });
}

const COMPARED = [
  "sport",
  "title",
  "short",
  "minutes",
  "km",
  "intensity",
] as const;

/** Ids of sessions from today on that are new or differ from the old plan's session with the same id. */
export function changedSessions(
  old: PlanFile | null,
  days: PlanDay[],
  today: Day,
): string[] {
  if (!old) return [];
  const before = new Map<string, { date: Day; session: PlanSession }>();
  for (const day of old.days)
    for (const session of day.sessions)
      before.set(session.id, { date: day.date, session });

  const changed: string[] = [];
  for (const day of days) {
    if (day.date < today) continue;
    for (const session of day.sessions) {
      const prev = before.get(session.id);
      if (
        !prev ||
        prev.date !== day.date ||
        COMPARED.some((key) => prev.session[key] !== session[key])
      )
        changed.push(session.id);
    }
  }
  return changed;
}

/** Whether the plan is missing or was made from older data than what is there now. */
export function needsUpdate(s: {
  plan: PlanFile | null;
  today: Day;
  activityId: number | null;
  healthDate: Day | null;
  notesUpdated: string | null;
}): boolean {
  if (!s.plan) return true;
  const b = s.plan.basedOn;
  return (
    b.date !== s.today ||
    b.activityId !== s.activityId ||
    b.healthDate !== s.healthDate ||
    b.notesUpdated !== s.notesUpdated
  );
}
