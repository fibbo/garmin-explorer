import assert from "node:assert/strict";
import { test } from "node:test";
import type { PlanSession } from "../src/data-format.ts";
import { canSend, sessionHash } from "../src/workouts.ts";

const run: PlanSession = {
  id: "s1",
  sport: "run",
  title: "Easy run",
  short: "45 min Z2",
  minutes: 45,
  km: 8,
  intensity: "Z2",
  warmup: "10 min easy",
  main: "30 min Z2",
  cooldown: "5 min walk",
  why: "Base",
  status: null,
  movedTo: null,
  activityIds: [],
};

test("canSend allows runs today and later", () => {
  assert.equal(canSend(run, "2026-12-12", "2026-12-12"), true);
  assert.equal(canSend(run, "2026-12-20", "2026-12-12"), true);
});

test("canSend refuses the past", () => {
  assert.equal(canSend(run, "2026-12-11", "2026-12-12"), false);
});

test("canSend refuses done sessions", () => {
  assert.equal(
    canSend({ ...run, status: "done" }, "2026-12-12", "2026-12-12"),
    false,
  );
});

test("canSend refuses hike and other", () => {
  for (const sport of ["hike", "other"] as const)
    assert.equal(canSend({ ...run, sport }, "2026-12-12", "2026-12-12"), false);
});

test("sessionHash ignores why, status and activityIds", () => {
  const h = sessionHash(run, "2026-12-12");
  assert.equal(sessionHash({ ...run }, "2026-12-12"), h);
  assert.equal(
    sessionHash(
      { ...run, why: "other", status: "missed", activityIds: [1] },
      "2026-12-12",
    ),
    h,
  );
});

test("sessionHash changes with main, minutes and date", () => {
  const h = sessionHash(run, "2026-12-12");
  assert.notEqual(sessionHash({ ...run, main: "6x400m" }, "2026-12-12"), h);
  assert.notEqual(sessionHash({ ...run, minutes: 50 }, "2026-12-12"), h);
  assert.notEqual(sessionHash(run, "2026-12-13"), h);
});
