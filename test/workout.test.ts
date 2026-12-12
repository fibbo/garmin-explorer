import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { readWorkouts, writePlan } from "../server/data-dir.ts";
import { SendError, sendWorkout } from "../server/workout.ts";
import type { PlanFile, PlanSession } from "../src/data-format.ts";
import { sessionHash } from "../src/workouts.ts";

const TODAY = "2026-12-12";

const session = (id: string, more: Partial<PlanSession> = {}): PlanSession => ({
  id,
  sport: "run",
  title: "Strides",
  short: "40 min Z2",
  minutes: 40,
  km: 7,
  intensity: "Z2",
  warmup: "10 min easy",
  main: "20 min Z2, then 6x20s strides with 1 min walk",
  cooldown: "5 min easy",
  why: "Speed",
  status: null,
  movedTo: null,
  activityIds: [],
  ...more,
});

const plan: PlanFile = {
  version: 1,
  generated: "2026-12-12T06:00:00Z",
  basedOn: {
    date: TODAY,
    activityId: null,
    healthDate: null,
    notesUpdated: null,
  },
  changed: [],
  note: { title: "", text: "" },
  phases: [],
  days: [
    { date: "2026-12-11", sessions: [session("past")] },
    {
      date: TODAY,
      sessions: [
        session("today"),
        session("done", { status: "done" }),
        session("hike", { sport: "hike" }),
      ],
    },
  ],
};

let out: string;
let prompts: string[];
beforeEach(() => {
  out = mkdtempSync(join(tmpdir(), "workout-"));
  writePlan(out, plan);
  prompts = [];
});
afterEach(() => rmSync(out, { recursive: true, force: true }));

const answer =
  (
    result: unknown = { workoutId: 11, scheduledId: 22, steps: ["Run 40 min"] },
  ) =>
  async (prompt: string) => {
    prompts.push(prompt);
    return result;
  };

const send = (sessionId: string, run = answer(), travel = true) =>
  sendWorkout({ out, sessionId, travel, today: TODAY, run });

const rejectsWith = (promise: Promise<unknown>, status: number) =>
  assert.rejects(promise, (e) => e instanceof SendError && e.status === status);

test("an unknown session is not sent", async () => {
  await assert.rejects(
    send("gone"),
    (e) =>
      e instanceof SendError &&
      e.status === 404 &&
      e.message === "This session is not in the plan any more.",
  );
  assert.equal(prompts.length, 0);
});

test("past, done and hike sessions are not sent", async () => {
  for (const id of ["past", "done", "hike"]) await rejectsWith(send(id), 400);
  assert.equal(prompts.length, 0);
});

test("a send stores the workout under the session id", async () => {
  const sent = await send("today");
  assert.equal(sent.workoutId, 11);
  assert.equal(sent.scheduledId, 22);
  assert.deepEqual(sent.steps, ["Run 40 min"]);
  assert.equal(sent.sessionHash, sessionHash(session("today"), TODAY));
  assert.equal(sent.error, null);
  assert.ok(!Number.isNaN(Date.parse(sent.sentAt)));
  assert.deepEqual(readWorkouts(out)?.sessions.today, sent);
});

test("a resend removes the old workout first", async () => {
  await send("today");
  assert.doesNotMatch(prompts[0], /delete_workout/);
  await send(
    "today",
    answer({ workoutId: 33, scheduledId: 44, steps: ["Run"] }),
  );
  assert.match(prompts[1], /unschedule_workout[^\n]*22/);
  assert.match(prompts[1], /delete_workout[^\n]*11/);
  assert.equal(readWorkouts(out)?.sessions.today.workoutId, 33);
});

test("the open warm-up is only asked for with travel", async () => {
  await send("today", answer(), true);
  await send("today", answer(), false);
  assert.match(prompts[0], /lap button/i);
  assert.match(prompts[0], /open warm-up/i);
  assert.doesNotMatch(prompts[1], /open warm-up/i);
});

test("an answer without a workout id is rejected", async () => {
  await rejectsWith(send("today", answer({ steps: [] })), 502);
  await rejectsWith(
    send("today", answer({ workoutId: "11", scheduledId: null, steps: [] })),
    502,
  );
  assert.equal(readWorkouts(out), null);
  assert.throws(() => readFileSync(join(out, "workouts.json")));
});

test("a send that fails after the upload is kept, so a resend removes it", async () => {
  await assert.rejects(
    send(
      "today",
      answer({
        workoutId: 11,
        scheduledId: null,
        steps: [],
        error: "The push failed.",
      }),
    ),
    (e) =>
      e instanceof SendError &&
      e.status === 502 &&
      e.message.includes("The push failed."),
  );
  assert.equal(readWorkouts(out)?.sessions.today.error, "The push failed.");
  await send("today");
  assert.match(prompts[1], /delete_workout[^\n]*11/);
  assert.equal(readWorkouts(out)?.sessions.today.error, null);
});
