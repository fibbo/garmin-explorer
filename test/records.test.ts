import assert from "node:assert/strict";
import { test } from "node:test";
import { records } from "../src/overview/records.ts";
import type { Activity } from "../src/types.ts";

const activity = (o: Partial<Activity>) =>
  ({
    id: 1,
    name: "Run",
    type: "running",
    sport: "run",
    distance: 10000,
    avgSpeed: 3,
    bestEfforts: null,
    ...o,
  }) as Activity;

const entry = (list: Activity[], label: string) => {
  const e = records(list).find((r) => r.label === label);
  assert.ok(e, label);
  return e;
};

test("fastest 5 km is the run with the lowest best time, not the fastest average", () => {
  const list = [
    activity({
      id: 1,
      avgSpeed: 4,
      bestEfforts: [1400, null, null, null, null],
    }),
    activity({
      id: 2,
      avgSpeed: 3,
      bestEfforts: [1308, 2800, null, null, null],
    }),
  ];
  assert.equal(entry(list, "Fastest 5 km").activity?.id, 2);
});

test("a distance nobody covered has no activity", () => {
  const list = [activity({ bestEfforts: [1308, 2800, null, null, null] })];
  assert.equal(entry(list, "Fastest marathon").activity, null);
  assert.equal(entry(list, "Fastest 10 km").activity?.id, 1);
});

test("non-run activities are ignored even with bestEfforts", () => {
  const list = [
    activity({
      sport: "bike",
      type: "cycling",
      bestEfforts: [900, null, null, null, null],
    }),
  ];
  assert.equal(entry(list, "Fastest 5 km").activity, null);
});

test("value shows time and pace", () => {
  const a = activity({ bestEfforts: [1308, null, null, null, null] });
  const e = entry([a], "Fastest 5 km");
  assert.equal(e.value(a), "21:48 · 4:22 /km");
});

test("rides and hikes get their two shortest distances", () => {
  const ride = activity({
    id: 7,
    sport: "bike",
    type: "cycling",
    bestEfforts: [1200, 2500, 5100, null],
  });
  const hike = activity({
    id: 8,
    sport: "hike",
    type: "hiking",
    bestEfforts: [3000, null, null],
  });
  const labels = records([ride, hike]).map((r) => r.label);
  assert.ok(labels.includes("Fastest 10 km ride"));
  assert.ok(labels.includes("Fastest 20 km ride"));
  assert.ok(!labels.includes("Fastest 40 km ride"));
  assert.ok(labels.includes("Fastest 5 km hike"));
  assert.equal(entry([ride], "Fastest 20 km ride").activity?.id, 7);
  assert.equal(
    entry([ride], "Fastest 10 km ride").value(ride),
    "20:00 · 30.0 km/h",
  );
  assert.equal(
    entry([hike], "Fastest 5 km hike").value(hike),
    "50:00 · 10:00 /km",
  );
});
