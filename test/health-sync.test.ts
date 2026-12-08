import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { readHealth, writeHealth } from "../server/data-dir.ts";
import type { ApiHrv, ApiVo2 } from "../server/garmin-api.ts";
import { datesToFetch, healthDay, syncHealth } from "../server/health.ts";
import type { HealthDay } from "../src/data-format.ts";

const day = (date: string): HealthDay =>
  healthDay(date, null, undefined, undefined);

test("healthDay maps the summary, HRV and VO2max", () => {
  const d = healthDay(
    "2026-12-06",
    {
      restingHeartRate: 46,
      lastSevenDaysAvgRestingHeartRate: 47,
      sleepingSeconds: 25200,
      averageStressLevel: 24,
      bodyBatteryAtWakeTime: 78,
      bodyBatteryHighestValue: 90,
      bodyBatteryLowestValue: 20,
      averageSpo2: 95,
      avgWakingRespirationValue: 14,
    },
    {
      calendarDate: "2026-12-06",
      lastNightAvg: 58,
      weeklyAvg: 64,
      status: "BALANCED",
      baseline: { balancedLow: 56, balancedUpper: 70 },
    },
    { run: 50.1, bike: null },
  );
  assert.deepEqual(d, {
    date: "2026-12-06",
    rhr: 46,
    rhr7: 47,
    sleep: 25200,
    stress: 24,
    bbWake: 78,
    bbHigh: 90,
    bbLow: 20,
    spo2: 95,
    resp: 14,
    hrv: 58,
    hrvWeek: 64,
    hrvLow: 56,
    hrvHigh: 70,
    hrvStatus: "BALANCED",
    vo2Run: 50.1,
    vo2Bike: null,
  });
});

test("missing and negative values become null", () => {
  const d = healthDay(
    "2026-12-06",
    { averageStressLevel: -1 },
    undefined,
    undefined,
  );
  assert.equal(d.stress, null);
  assert.equal(d.rhr, null);
  assert.equal(d.hrv, null);
});

test("zero placeholders become null where 0 can't be real", () => {
  const d = healthDay(
    "2026-12-06",
    {
      sleepingSeconds: 0,
      restingHeartRate: 0,
      lastSevenDaysAvgRestingHeartRate: 0,
      averageSpo2: 0,
      avgWakingRespirationValue: 0,
      bodyBatteryAtWakeTime: 0,
    },
    { lastNightAvg: 0, weeklyAvg: 0 } as ApiHrv,
    undefined,
  );
  assert.equal(d.sleep, null);
  assert.equal(d.rhr, null);
  assert.equal(d.rhr7, null);
  assert.equal(d.spo2, null);
  assert.equal(d.resp, null);
  assert.equal(d.hrv, null);
  assert.equal(d.hrvWeek, null);
  // Body Battery can really be 0
  assert.equal(d.bbWake, 0);
});

test("datesToFetch backfills a year, then continues from the newest day", () => {
  const all = datesToFetch([], "2026-12-08");
  assert.equal(all.length, 365);
  assert.equal(all[0], "2025-12-09");
  assert.equal(all.at(-1), "2026-12-08");
  assert.deepEqual(datesToFetch([day("2026-12-06")], "2026-12-08"), [
    "2026-12-06",
    "2026-12-07",
    "2026-12-08",
  ]);
});

const fakeApi = (
  rhr: (date: string) => number | null,
  hrv: ApiHrv[] = [],
  vo2: ApiVo2[] = [],
) => ({
  dailySummary: async (date: string) => {
    const value = rhr(date);
    return value === null ? null : { restingHeartRate: value };
  },
  hrvDays: async () => hrv,
  vo2maxDays: async () => vo2,
});

const dirs: string[] = [];
const tempDir = () => {
  const dir = mkdtempSync(join(tmpdir(), "health-sync-"));
  dirs.push(dir);
  return dir;
};
after(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

test("syncHealth fetches the newest stored day again and merges by date", async () => {
  const out = tempDir();
  writeHealth(out, [day("2026-12-05"), day("2026-12-06")]);
  const fetched: string[] = [];
  const api = fakeApi((date) => {
    fetched.push(date);
    return 50;
  });
  const changed = await syncHealth(api, out, "2026-12-07", () => {});
  assert.equal(changed, true);
  assert.deepEqual(fetched, ["2026-12-06", "2026-12-07"]);
  const days = readHealth(out)?.days ?? [];
  assert.deepEqual(
    days.map((d) => [d.date, d.rhr]),
    [
      ["2026-12-05", null],
      ["2026-12-06", 50],
      ["2026-12-07", 50],
    ],
  );
});

test("syncHealth reports whether the data changed", async () => {
  const out = tempDir();
  const api = fakeApi(() => 50);
  assert.equal(await syncHealth(api, out, "2026-12-07", () => {}), true);
  assert.equal(await syncHealth(api, out, "2026-12-07", () => {}), false);
  assert.equal(
    await syncHealth(
      fakeApi(() => 51),
      out,
      "2026-12-07",
      () => {},
    ),
    true,
  );
});

test("syncHealth copes with empty HRV and VO2max lists", async () => {
  const out = tempDir();
  await syncHealth(
    fakeApi(() => 50),
    out,
    "2026-12-07",
    () => {},
  );
  const last = readHealth(out)?.days.at(-1);
  assert.equal(last?.rhr, 50);
  assert.equal(last?.hrv, null);
  assert.equal(last?.vo2Run, null);
});

test("syncHealth fills HRV and VO2max from the lists", async () => {
  const out = tempDir();
  const api = fakeApi(
    () => 50,
    [{ calendarDate: "2026-12-07", lastNightAvg: 60 }],
    [{ generic: { calendarDate: "2026-12-07", vo2MaxPreciseValue: 50.1 } }],
  );
  const events: string[] = [];
  await syncHealth(api, out, "2026-12-07", (e) => events.push(e.type));
  const last = readHealth(out)?.days.at(-1);
  assert.equal(last?.hrv, 60);
  assert.equal(last?.vo2Run, 50.1);
  assert.equal(events[0], "status");
});
