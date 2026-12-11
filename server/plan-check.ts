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

type Fields = Record<string, unknown>;

function text(fields: Fields, key: string, what: string): string {
  const value = fields[key];
  if (typeof value !== "string") fail(`${what}: ${key} is not text`);
  return value;
}

function dayField(fields: Fields, key: string, what: string): Day {
  const value = fields[key];
  if (!isDay(value))
    fail(`${what}: ${key} is not a valid date (YYYY-MM-DD): ${String(value)}`);
  return value;
}

const inRange = (value: unknown, max: number): value is number =>
  typeof value === "number" && value >= 0 && value <= max;

interface DraftContext {
  today: Day;
  activityIds: Set<number>;
}

/** What checking a draft needs while it goes through the days */
interface CheckState extends DraftContext {
  window: { start: Day; end: Day };
  seenDates: Set<Day>;
  seenIds: Set<string>;
}

/** `date`, or a PlanError naming `subject` when it is outside the plan window */
function inWindow(date: Day, { window }: CheckState, subject: string) {
  if (date < window.start || date > window.end)
    fail(
      `${subject} ${date} is outside the plan window ${window.start} to ${window.end}`,
    );
  return date;
}

function checkNote(value: unknown) {
  const fields = record(value, "The plan note");
  const note = {
    title: text(fields, "title", "The plan note"),
    text: text(fields, "text", "The plan note"),
  };
  if (note.text.trim() === "") fail("The plan note has no text");
  return note;
}

function checkPhase(value: unknown): PlanPhase {
  const fields = record(value, "A phase");
  const name = text(fields, "name", "A phase");
  const what = `Phase ${name}`;
  const phase = {
    name,
    start: dayField(fields, "start", what),
    end: dayField(fields, "end", what),
    focus: text(fields, "focus", what),
  };
  if (phase.end < phase.start)
    fail(`${what} ends (${phase.end}) before it starts (${phase.start})`);
  return phase;
}

function checkDay(value: unknown, state: CheckState): PlanDay {
  const fields = record(value, "A day");
  const date = inWindow(dayField(fields, "date", "A day"), state, "Day");
  if (state.seenDates.has(date)) fail(`Day ${date} is listed twice`);
  state.seenDates.add(date);
  const sessions = list(fields.sessions, `Day ${date}: sessions`).map(
    (session) => checkSession(session, date, state),
  );
  return { date, sessions };
}

function checkSession(
  value: unknown,
  date: Day,
  state: CheckState,
): PlanSession {
  const fields = record(value, `A session on ${date}`);
  const id = fields.id;
  if (typeof id !== "string" || id === "")
    fail(`A session on ${date} has no id`);
  const what = `Session ${id} on ${date}`;
  if (state.seenIds.has(id)) fail(`Session id ${id} is used twice`);
  state.seenIds.add(id);

  const sport = fields.sport;
  if (!PLAN_SPORTS.includes(sport as never))
    fail(`${what}: unknown sport ${JSON.stringify(sport)}`);

  const minutes = fields.minutes;
  if (!inRange(minutes, 600))
    fail(`${what}: minutes must be a number from 0 to 600`);

  const km = fields.km;
  if (km !== null && !inRange(km, 200))
    fail(`${what}: km must be empty or a number from 0 to 200`);

  const status = fields.status;
  if (status !== null && !STATUSES.includes(status as never))
    fail(`${what}: unknown status ${JSON.stringify(status)}`);
  if (status !== null && date > state.today)
    fail(`${what}: status ${status} is set on a day after today`);

  const movedTo =
    fields.movedTo === null
      ? null
      : inWindow(dayField(fields, "movedTo", what), state, `${what}: movedTo`);

  const activityIds = list(fields.activityIds, `${what}: activityIds`).map(
    (activityId) => {
      if (typeof activityId !== "number" || !state.activityIds.has(activityId))
        fail(`${what}: unknown activity id ${String(activityId)}`);
      return activityId;
    },
  );

  return {
    id,
    sport: sport as PlanSession["sport"],
    title: text(fields, "title", what),
    short: text(fields, "short", what),
    minutes,
    km,
    intensity: text(fields, "intensity", what),
    warmup: text(fields, "warmup", what),
    main: text(fields, "main", what),
    cooldown: text(fields, "cooldown", what),
    why: text(fields, "why", what),
    status: status as PlanSession["status"],
    movedTo,
    activityIds,
  };
}

/** Validates what Claude returned and returns a clean copy. Throws a PlanError with a readable message. */
export function checkDraft(draft: unknown, context: DraftContext): PlanDraft {
  const fields = record(draft, "The plan");
  const state: CheckState = {
    ...context,
    window: planWindow(context.today),
    seenDates: new Set(),
    seenIds: new Set(),
  };
  return {
    note: checkNote(fields.note),
    phases: list(fields.phases, "The phases").map(checkPhase),
    days: list(fields.days, "The days").map((day) => checkDay(day, state)),
  };
}

function windowDates(today: Day): Day[] {
  const { start } = planWindow(today);
  return Array.from({ length: WINDOW_DAYS }, (_, offset) =>
    addDays(start, offset),
  );
}

const sessionsByDate = (days: PlanDay[]) =>
  new Map(days.map((day) => [day.date, day.sessions]));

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
  const draftDays = sessionsByDate(draft.days);
  const dates = windowDates(today);
  if (!old)
    return dates.map((date) => ({ date, sessions: draftDays.get(date) ?? [] }));
  const past = pastDays(old, draftDays, dates, today);
  const usedIds = new Set(
    [...past.values()].flat().map((session) => session.id),
  );
  return dates.map((date) => ({
    date,
    sessions:
      past.get(date) ??
      (draftDays.get(date) ?? []).map((session) =>
        withUniqueId(session, usedIds),
      ),
  }));
}

/** The old plan's days before today, with the status, movedTo and activityIds of the draft */
function pastDays(
  old: PlanFile,
  draftDays: Map<Day, PlanSession[]>,
  dates: Day[],
  today: Day,
) {
  const oldDays = sessionsByDate(old.days);
  const pastDates = dates.filter((date) => date < today);
  return new Map(
    pastDates.map((date) => [
      date,
      (oldDays.get(date) ?? []).map((session) => {
        const update = draftDays
          .get(date)
          ?.find((draftSession) => draftSession.id === session.id);
        return update
          ? {
              ...session,
              status: update.status,
              movedTo: update.movedTo,
              activityIds: update.activityIds,
            }
          : session;
      }),
    ]),
  );
}

/** `session` with an id not in `usedIds` yet, which it then adds there */
function withUniqueId(session: PlanSession, usedIds: Set<string>) {
  let id = session.id;
  for (let suffix = 2; usedIds.has(id); suffix++)
    id = `${session.id}-${suffix}`;
  usedIds.add(id);
  return id === session.id ? session : { ...session, id };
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
export function needsUpdate({
  plan,
  today,
  activityId,
  healthDate,
  notesUpdated,
}: {
  plan: PlanFile | null;
  today: Day;
  activityId: number | null;
  healthDate: Day | null;
  notesUpdated: string | null;
}): boolean {
  if (!plan) return true;
  const { basedOn } = plan;
  return (
    basedOn.date !== today ||
    basedOn.activityId !== activityId ||
    basedOn.healthDate !== healthDate ||
    basedOn.notesUpdated !== notesUpdated
  );
}
