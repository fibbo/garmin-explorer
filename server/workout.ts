// Sends a planned session to the watch as a Garmin workout and keeps what was sent in data/workouts.json.

import {
  WORKOUTS_VERSION,
  type PlanSession,
  type SentWorkout,
} from "../src/data-format.ts";
import type { Day } from "../src/days.ts";
import { canSend, sessionHash } from "../src/workouts.ts";
import { readPlan, readWorkouts, writeWorkouts } from "./data-dir.ts";
import { buildWorkoutPrompt } from "./workout-prompt.ts";

/** An error with the HTTP status to answer with. The message can be shown as it is. */
export class SendError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function findSession(
  out: string,
  id: string,
): { session: PlanSession; date: Day } | null {
  for (const day of readPlan(out)?.days ?? [])
    for (const session of day.sessions)
      if (session.id === id) return { session, date: day.date };
  return null;
}

const isId = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

export async function sendWorkout(o: {
  out: string;
  sessionId: string;
  travel: boolean;
  today: Day;
  run: (prompt: string) => Promise<unknown>;
}): Promise<SentWorkout> {
  const found = findSession(o.out, o.sessionId);
  if (!found)
    throw new SendError(404, "This session is not in the plan any more.");
  const { session, date } = found;
  if (!canSend(session, date, o.today))
    throw new SendError(
      400,
      "Only runs, rides, swims and strength sessions from today on can be sent.",
    );

  const old = readWorkouts(o.out)?.sessions[o.sessionId] ?? null;
  const answer = (await o.run(
    buildWorkoutPrompt({ session, date, travel: o.travel, old }),
  )) as {
    workoutId?: unknown;
    scheduledId?: unknown;
    steps?: unknown;
    error?: unknown;
  } | null;
  const steps = Array.isArray(answer?.steps)
    ? answer.steps.filter((s): s is string => typeof s === "string")
    : [];
  const error =
    typeof answer?.error === "string" && answer.error.trim()
      ? answer.error.trim()
      : null;
  const failed = (reason: string | null) =>
    new SendError(
      502,
      `The workout could not be sent.${reason ? ` ${reason}` : ""}`,
    );
  if (!isId(answer?.workoutId)) throw failed(error);

  // Kept even when a later step failed, so the next send removes this workout
  const sent: SentWorkout = {
    workoutId: answer.workoutId,
    scheduledId: isId(answer.scheduledId) ? answer.scheduledId : null,
    sentAt: new Date().toISOString(),
    sessionHash: sessionHash(session, date),
    steps,
    error,
  };
  // Read again: the file may have changed while Claude Code ran
  const file = readWorkouts(o.out) ?? {
    version: WORKOUTS_VERSION,
    sessions: {},
  };
  file.sessions[o.sessionId] = sent;
  writeWorkouts(o.out, file);
  if (error) throw failed(error);
  return sent;
}
