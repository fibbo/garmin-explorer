import assert from "node:assert/strict";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import type { Summary, SyncEvent } from "../src/data-format.ts";
import {
  fillBestEfforts,
  fitPath,
  readIndex,
  saveFit,
  writeIndex,
} from "../server/data-dir.ts";
import { scanFit } from "../server/fit-scan.ts";
import { syncWith } from "../server/sync.ts";
import { fitFile } from "./fit-fixture.ts";

const start = Date.UTC(2026, 11, 7, 6);
let dir: string;
beforeEach(() => (dir = mkdtempSync(join(tmpdir(), "best-test-"))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** Samples every second at `speed` m/s for `metres` m, from `from` s and `fromMetres` m */
function steady(speed: number, metres: number, from = 0, fromMetres = 0) {
  const out: [number, number][] = [];
  for (let s = 0; s * speed <= metres; s++)
    out.push([from + s, fromMetres + s * speed]);
  return out;
}

const summary = (o: Partial<Summary> = {}) =>
  ({ id: 1, start, elapsed: null, dur: null, ...o }) as Summary;

function store(activity: Summary, data: Uint8Array) {
  assert.ok(saveFit(dir, activity, data, scanFit(data)));
  return activity;
}

test("saveFit stores best efforts for a GPS run", () => {
  const a = store(summary(), fitFile({ start, samples: steady(4, 6000) }));
  assert.equal(a.best?.[0], 1250);
  assert.equal(a.best?.[1], null);
});

test("saveFit stores null for a run without GPS", () => {
  const a = store(
    summary(),
    fitFile({ start, samples: steady(4, 6000), gps: false }),
  );
  assert.equal(a.best, null);
});

test("a run session only uses its own span of a multisport file", () => {
  const bike = steady(6.5, 10000);
  const t = bike.at(-1)![0] + 1;
  const samples = [...bike, ...steady(3, 5100, t, 10000)];
  const data = fitFile({
    start,
    samples,
    sessions: [
      [0, t - 1],
      [t, samples.at(-1)![0] - t],
    ],
  });
  const runLeg = store(
    summary({
      id: 2,
      start: start + t * 1000,
      elapsed: samples.at(-1)![0] - t,
    }),
    data,
  );
  assert.ok(Math.abs(runLeg.best![0]! - 5000 / 3) < 0.2, String(runLeg.best));
});

test("a run with no duration only uses its own session, not the bike leg after it", () => {
  const runLeg = steady(3, 5100);
  const t = runLeg.at(-1)![0] + 1;
  const samples = [...runLeg, ...steady(5.5, 6000, t, 5100)];
  const data = fitFile({
    start,
    samples,
    sessions: [
      [0, t - 1],
      [t, samples.at(-1)![0] - t],
    ],
  });
  const a = store(summary({ elapsed: null, dur: null }), data);
  assert.ok(Math.abs(a.best![0]! - 5000 / 3) < 0.2, String(a.best));
});

test("fillBestEfforts fills activities that have a recording and no best, and skips them next time", () => {
  mkdirSync(join(dir, "fit"));
  writeFileSync(fitPath(dir, 1), fitFile({ start, samples: steady(4, 6000) }));
  writeFileSync(fitPath(dir, 2), "not read");
  const activities = [
    summary({ track: true }),
    summary({ id: 2, track: true, best: null }),
    summary({ id: 3, track: false }),
  ];
  assert.equal(fillBestEfforts(dir, activities), 1);
  assert.equal(activities[0].best?.[0], 1250);
  assert.equal(fillBestEfforts(dir, activities), 0);
});

test("sync fills best efforts for activities synced before", async () => {
  const plan = join(import.meta.dirname, "fixtures", "fake-claude-plan.ts");
  chmodSync(plan, 0o755);
  mkdirSync(join(dir, "fit"));
  writeFileSync(fitPath(dir, 1), fitFile({ start, samples: steady(4, 6000) }));
  writeIndex(dir, [summary({ name: "Run", type: "running", track: true })]);
  const events: SyncEvent[] = [];
  await syncWith(
    {
      activities: async () => [
        {
          activityId: 1,
          activityName: "Run",
          activityType: { typeKey: "running" },
          beginTimestamp: start,
          startTimeGMT: "2026-12-07 06:00:00",
          startTimeLocal: "2026-12-07 07:00:00",
          distance: 6000,
          duration: 1500,
        },
      ],
      fitFiles: async () => [],
      dailySummary: async () => ({}),
      hrvDays: async () => [],
      vo2maxDays: async () => [],
    },
    dir,
    (e) => events.push(e),
    { today: "2026-12-08", bin: plan },
  );
  assert.equal(readIndex(dir)[0].best?.[0], 1250);
  assert.ok(
    events.some(
      (e) =>
        e.type === "status" &&
        e.text === "Computing best times for 1 older activity",
    ),
  );
});
