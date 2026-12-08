import assert from "node:assert/strict";
import { test } from "node:test";
import type {
  PlanDay,
  PlanDraft,
  PlanFile,
  PlanSession,
} from "../src/data-format.ts";
import {
  PLAN_SCHEMA,
  PlanError,
  changedSessions,
  checkDraft,
  mergePastDays,
  needsUpdate,
  planWindow,
} from "../server/plan-check.ts";

const today = "2026-12-08";
const ctx = { today, activityIds: new Set([10, 11]) };

function session(
  id: string,
  overrides: Record<string, unknown> = {},
): PlanSession {
  return {
    id,
    sport: "run",
    title: "Easy run",
    short: "40 min Z2",
    minutes: 40,
    km: null,
    intensity: "Z2",
    warmup: "",
    main: "Easy",
    cooldown: "",
    why: "Base",
    status: null,
    movedTo: null,
    activityIds: [],
    ...overrides,
  } as PlanSession;
}

function draft(days: PlanDay[], overrides: Partial<PlanDraft> = {}): PlanDraft {
  return {
    note: { title: "Plan", text: "Keep it easy" },
    phases: [
      { name: "Base", start: "2026-11-30", end: "2026-12-13", focus: "Easy" },
    ],
    days,
    ...overrides,
  };
}

function plan(days: PlanDay[]): PlanFile {
  return {
    ...draft(days),
    version: 1,
    generated: "2026-12-08T06:00:00.000Z",
    basedOn: {
      date: today,
      activityId: 10,
      healthDate: "2026-12-07",
      notesUpdated: "2026-12-01T00:00:00.000Z",
    },
    changed: [],
  };
}

const valid = draft([
  {
    date: "2026-12-02",
    sessions: [
      session("p", { status: "done", activityIds: [10], movedTo: null }),
    ],
  },
  { date: "2026-12-09", sessions: [session("a"), session("b", { km: 8 })] },
]);

const rejects = (d: unknown, pattern: RegExp) =>
  assert.throws(
    () => checkDraft(d, ctx),
    (e) => {
      assert.ok(e instanceof PlanError);
      assert.match(e.message, pattern);
      return true;
    },
  );

test("planWindow spans last week to three weeks after this one", () => {
  assert.deepEqual(planWindow("2026-12-08"), {
    start: "2026-11-30",
    end: "2027-01-03",
  });
});

test("PLAN_SCHEMA is strict JSON Schema", () => {
  const text = JSON.stringify(PLAN_SCHEMA);
  assert.doesNotMatch(text, /\$ref|"format"/);
  const walk = (node: unknown) => {
    if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === "object") {
      const o = node as Record<string, any>;
      if (o.type === "object") {
        assert.equal(o.additionalProperties, false);
        assert.deepEqual(
          [...o.required].sort(),
          Object.keys(o.properties).sort(),
        );
      }
      Object.values(o).forEach(walk);
    }
  };
  walk(PLAN_SCHEMA);
});

test("PLAN_SCHEMA describes the intensity as a zone or a pace", () => {
  const session = (PLAN_SCHEMA as any).properties.days.items.properties.sessions
    .items;
  assert.match(session.properties.intensity.description, /Z1 to Z5/);
  assert.match(session.properties.intensity.description, /RPE 6\/10/);
});

test("checkDraft accepts a valid draft and returns a clean copy", () => {
  const withExtra = structuredClone(valid) as any;
  withExtra.extra = 1;
  withExtra.days[1].sessions[0].junk = true;
  const clean = checkDraft(withExtra, ctx);
  assert.deepEqual(clean, valid);
});

test("checkDraft rejects a day outside the window", () => {
  rejects(
    draft([{ date: "2027-01-04", sessions: [] }]),
    /Day 2027-01-04 is outside the plan window 2026-11-30 to 2027-01-03/,
  );
});

test("checkDraft rejects a date twice", () => {
  rejects(
    draft([
      { date: "2026-12-09", sessions: [] },
      { date: "2026-12-09", sessions: [] },
    ]),
    /twice/,
  );
});

test("checkDraft rejects malformed and impossible dates", () => {
  rejects(draft([{ date: "tomorrow", sessions: [] }]), /date/i);
  rejects(draft([{ date: "2026-02-30", sessions: [] }]), /date/i);
  rejects(draft([{ date: "2026-12-9", sessions: [] }]), /date/i);
  rejects(
    draft([{ date: "2026-12-09", sessions: [session("a", { movedTo: "x" })] }]),
    /movedTo/,
  );
  rejects(
    draft([
      {
        date: "2026-12-09",
        sessions: [session("a", { movedTo: "2027-02-01" })],
      },
    ]),
    /movedTo.*window/,
  );
  rejects(
    draft([], {
      phases: [{ name: "B", start: "nope", end: "2026-12-13", focus: "" }],
    }),
    /date/i,
  );
});

test("checkDraft rejects unknown sports and activity ids", () => {
  rejects(
    draft([
      { date: "2026-12-09", sessions: [session("a", { sport: "rowing" })] },
    ]),
    /sport/,
  );
  rejects(
    draft([
      {
        date: "2026-12-02",
        sessions: [session("a", { status: "done", activityIds: [1] })],
      },
    ]),
    /activity/,
  );
});

test("checkDraft rejects a status in the future", () => {
  rejects(
    draft([
      { date: "2026-12-10", sessions: [session("a", { status: "done" })] },
    ]),
    /status/,
  );
  rejects(
    draft([
      { date: "2026-12-02", sessions: [session("a", { status: "bad" })] },
    ]),
    /status/,
  );
});

test("checkDraft rejects minutes and km out of range", () => {
  for (const minutes of [-1, 601, NaN, "40"])
    rejects(
      draft([{ date: "2026-12-09", sessions: [session("a", { minutes })] }]),
      /minutes/,
    );
  for (const km of [-1, 201, "5"])
    rejects(
      draft([{ date: "2026-12-09", sessions: [session("a", { km })] }]),
      /km/,
    );
});

test("checkDraft rejects bad phases, notes and duplicate ids", () => {
  rejects(
    draft([], {
      phases: [
        { name: "B", start: "2026-12-13", end: "2026-12-01", focus: "x" },
      ],
    }),
    /phase/i,
  );
  rejects(draft([], { note: { title: "T", text: "  " } }), /note/i);
  rejects(
    draft([
      { date: "2026-12-09", sessions: [session("a")] },
      { date: "2026-12-10", sessions: [session("a")] },
    ]),
    /duplicate|twice/i,
  );
});

test("checkDraft rejects non-objects and missing fields", () => {
  rejects("plan", /plan/i);
  rejects(null, /plan/i);
  rejects({ note: { title: "a", text: "b" }, phases: [] }, /days/);
  rejects(draft([{ date: "2026-12-09", sessions: "x" as any }]), /sessions/);
});

const oldPlan = plan([
  { date: "2026-12-01", sessions: [session("a")] },
  { date: "2026-12-09", sessions: [session("b", { title: "Intervals" })] },
  { date: "2026-12-10", sessions: [session("c")] },
]);

test("past days keep the old sessions, only the status comes from Claude", () => {
  const days = mergePastDays(
    oldPlan,
    draft([
      {
        date: "2026-12-01",
        sessions: [
          session("a", { title: "Rewritten", status: "missed" }),
          session("z"),
        ],
      },
    ]),
    today,
  );
  const sessions = days.find((d) => d.date === "2026-12-01")!.sessions;
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].title, "Easy run");
  assert.equal(sessions[0].status, "missed");
  assert.equal(days.length, 35);
  assert.equal(days[0].date, "2026-11-30");
  assert.equal(days[34].date, "2027-01-03");
  assert.deepEqual(days.find((d) => d.date === "2026-12-20")!.sessions, []);
});

test("a past session cannot be rewritten through a future copy", () => {
  const old = plan([
    {
      date: "2026-12-01",
      sessions: [session("a", { status: "done", activityIds: [10] })],
    },
  ]);
  const days = mergePastDays(
    old,
    draft([{ date: "2026-12-10", sessions: [session("a")] }]),
    today,
  );
  const past = days.find((d) => d.date === "2026-12-01")!.sessions[0];
  assert.equal(past.status, "done");
  assert.deepEqual(past.activityIds, [10]);
  assert.equal(
    days.find((d) => d.date === "2026-12-10")!.sessions[0].id,
    "a-2",
  );
});

test("a past session the draft omits keeps its old values", () => {
  const old = plan([
    {
      date: "2026-12-01",
      sessions: [
        session("a", {
          status: "moved",
          movedTo: "2026-12-03",
          activityIds: [11],
        }),
      ],
    },
  ]);
  const days = mergePastDays(old, draft([]), today);
  const a = days.find((d) => d.date === "2026-12-01")!.sessions[0];
  assert.equal(a.status, "moved");
  assert.equal(a.movedTo, "2026-12-03");
  assert.deepEqual(a.activityIds, [11]);
});

test("merged ids are unique", () => {
  const old = plan([
    { date: "2026-12-01", sessions: [session("a"), session("a-2")] },
  ]);
  const days = mergePastDays(
    old,
    draft([
      { date: "2026-12-10", sessions: [session("a"), session("b")] },
      { date: "2026-12-11", sessions: [session("a-2")] },
    ]),
    today,
  );
  const ids = days.flatMap((d) => d.sessions.map((s) => s.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(ids, ["a", "a-2", "a-3", "b", "a-2-2"]);
});

test("without an old plan the draft's past days are used", () => {
  const days = mergePastDays(
    null,
    draft([{ date: "2026-12-01", sessions: [session("x")] }]),
    today,
  );
  assert.equal(days.find((d) => d.date === "2026-12-01")!.sessions[0].id, "x");
});

test("changedSessions marks new and edited future sessions only", () => {
  const newDays: PlanDay[] = [
    { date: "2026-12-01", sessions: [session("a", { title: "Other" })] },
    { date: "2026-12-09", sessions: [session("b", { title: "Intervals" })] },
    { date: "2026-12-10", sessions: [session("c", { minutes: 45 })] },
    { date: "2026-12-11", sessions: [session("d")] },
  ];
  assert.deepEqual(changedSessions(oldPlan, newDays, today).sort(), ["c", "d"]);
  assert.deepEqual(changedSessions(null, newDays, today), []);
});

test("needsUpdate", () => {
  const base = { today, activityId: 1, healthDate: null, notesUpdated: null };
  assert.equal(needsUpdate({ plan: null, ...base }), true);
  const same = {
    plan: oldPlan,
    ...oldPlan.basedOn,
    today: oldPlan.basedOn.date,
  };
  assert.equal(needsUpdate(same), false);
  assert.equal(needsUpdate({ ...same, today: "2026-12-09" }), true);
  assert.equal(needsUpdate({ ...same, activityId: 11 }), true);
  assert.equal(needsUpdate({ ...same, healthDate: "2026-12-08" }), true);
  assert.equal(needsUpdate({ ...same, notesUpdated: null }), true);
});
