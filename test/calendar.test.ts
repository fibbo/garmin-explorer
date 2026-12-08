import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCalendar } from "../src/coach/calendar.ts";
import type { PlanFile, PlanSession } from "../src/data-format.ts";
import type { Activity, SportKey } from "../src/types.ts";

function act(
  id: number,
  sport: SportKey,
  localMs: number,
  distance: number | null,
  activeTime: number | null,
): Activity {
  return {
    id,
    sport,
    localStart: new Date(localMs),
    distance,
    activeTime,
    name: "x",
  } as Activity;
}

function session(id: string, over: Partial<PlanSession> = {}): PlanSession {
  return {
    id,
    sport: "run",
    title: "t",
    short: "s",
    minutes: 30,
    km: null,
    intensity: "Z2",
    warmup: "",
    main: "",
    cooldown: "",
    why: "",
    status: null,
    movedTo: null,
    activityIds: [],
    ...over,
  };
}

function planWith(
  days: Record<string, PlanSession[]>,
  changed: string[] = [],
): PlanFile {
  return {
    version: 1,
    generated: "2026-12-08T00:00:00Z",
    basedOn: {
      date: "2026-12-08",
      activityId: null,
      healthDate: null,
      notesUpdated: null,
    },
    note: { title: "", text: "" },
    phases: [],
    days: Object.entries(days).map(([date, sessions]) => ({ date, sessions })),
    changed,
  };
}

test("five weeks from the Monday of last week", () => {
  const weeks = buildCalendar(null, [], "2026-12-08");
  assert.deepEqual(
    weeks.map((w) => w.label),
    ["Last week", "This week", "Week 2", "Week 3", "Week 4"],
  );
  assert.equal(weeks[0].start, "2026-11-30");
  assert.equal(weeks[1].days[1].isToday, true);
  assert.equal(weeks[1].days[0].isPast, true);
});

test("no plan: unplanned activities still show", () => {
  const weeks = buildCalendar(
    null,
    [act(7, "run", Date.UTC(2026, 11, 6, 16, 40), 14000, 4740)],
    "2026-12-08",
  );
  assert.equal(weeks[0].days[6].extra[0].id, 7);
  assert.equal(weeks[0].days[6].rest, false);
  assert.equal(weeks[0].days[5].rest, true);
  assert.deepEqual(weeks[0].actual, { runKm: 14, minutes: 79 });
});

test("a 23:30 run counts on its own day", () => {
  const weeks = buildCalendar(
    null,
    [act(8, "run", Date.UTC(2026, 11, 1, 23, 30), 5000, 1500)],
    "2026-12-08",
  );
  assert.equal(weeks[0].days[1].extra.length, 1);
});

test("activities claimed by their own day are not listed again, changed sessions are marked, totals add up", () => {
  const weeks = buildCalendar(
    planWith(
      {
        "2026-12-01": [session("d", { status: "done", activityIds: [10] })],
        "2026-12-02": [
          session("a", {
            status: "moved",
            movedTo: "2026-12-03",
            activityIds: [9],
          }),
        ],
        "2026-12-09": [session("b", { sport: "run", km: 8, minutes: 45 })],
        "2026-12-10": [
          session("c", { sport: "strength", km: null, minutes: 30 }),
        ],
      },
      ["b"],
    ),
    [
      act(9, "run", Date.UTC(2026, 11, 3, 7, 0), 6000, 2100),
      act(10, "run", Date.UTC(2026, 11, 1, 7, 0), 5000, 1500),
    ],
    "2026-12-08",
  );
  assert.equal(weeks[0].days[1].extra.length, 0);
  // The moved session's activity shows on the day it was done, and counts once
  assert.deepEqual(
    weeks[0].days[3].extra.map((a) => a.id),
    [9],
  );
  assert.equal(weeks[0].days[3].rest, false);
  assert.deepEqual(weeks[0].actual, { runKm: 11, minutes: 60 });
  assert.equal(weeks[1].days[2].sessions[0].changed, true);
  assert.deepEqual(weeks[1].planned, { runKm: 8, minutes: 75 });
});

test("later weeks have no actual and ignore activities outside the window", () => {
  const weeks = buildCalendar(
    null,
    [act(1, "run", Date.UTC(2026, 10, 1, 7, 0), 5000, 1500)],
    "2026-12-08",
  );
  assert.equal(weeks[2].actual, null);
  assert.deepEqual(weeks[0].actual, { runKm: 0, minutes: 0 });
});
