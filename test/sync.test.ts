import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, before, beforeEach, test } from "node:test";
import type { SyncEvent } from "../src/data-format.ts";
import { readHealth, readIndex } from "../server/data-dir.ts";
import { type ApiActivity, HttpError } from "../server/garmin-api.ts";
import { type SyncApi, syncWith } from "../server/sync.ts";

const PLAN = join(import.meta.dirname, "fixtures", "fake-claude-plan.ts");
const today = "2026-12-08";

let dir: string;
before(() => chmodSync(PLAN, 0o755));
beforeEach(() => (dir = mkdtempSync(join(tmpdir(), "sync-test-"))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const run: ApiActivity = {
  activityId: 1,
  activityName: "Morning run",
  activityType: { typeKey: "running" },
  beginTimestamp: Date.UTC(2026, 11, 7, 6),
  startTimeGMT: "2026-12-07 06:00:00",
  startTimeLocal: "2026-12-07 07:00:00",
  manualActivity: true,
  distance: 8000,
  duration: 2400,
};

function fakeApi(health: "ok" | "fails"): SyncApi {
  const fail = async (): Promise<never> => {
    throw new HttpError(500, "/hrv-service/hrv/daily");
  };
  return {
    activities: async () => [run],
    fitFiles: async () => [],
    dailySummary: async () => ({ restingHeartRate: 50 }),
    hrvDays: health === "ok" ? async () => [] : fail,
    vo2maxDays: async () => [],
  };
}

async function sync(api: SyncApi) {
  const events: SyncEvent[] = [];
  await syncWith(api, dir, (e) => events.push(e), { today, bin: PLAN });
  return events;
}

const label = (e: SyncEvent) =>
  e.type === "plan" ? `plan ${e.state}` : e.type === "status" ? e.text : e.type;

test("activities are saved before the health data is loaded", async () => {
  const events = (await sync(fakeApi("ok"))).map(label);
  const saved = events.indexOf("saved");
  assert.ok(saved >= 0);
  assert.ok(saved < events.indexOf("Loading health data"));
  // Again after health, before the plan step
  const beforePlan = events.slice(0, events.indexOf("plan updating"));
  assert.equal(beforePlan.lastIndexOf("saved"), beforePlan.length - 1);
  assert.equal(beforePlan.filter((e) => e === "saved").length, 2);
  assert.equal(readIndex(dir).length, 1);
  assert.equal(readHealth(dir)?.days.at(-1)?.rhr, 50);
});

test("a health failure is reported in the done text and the plan still runs", async () => {
  const events = await sync(fakeApi("fails"));
  const last = events.at(-1);
  assert.equal(last?.type, "done");
  assert.match(
    last?.type === "done" ? last.text : "",
    /^1 new activity\. Health not updated: Garmin Connect returned HTTP 500/,
  );
  assert.ok(events.map(label).includes("plan updated"));
  assert.equal(readIndex(dir).length, 1);
});
