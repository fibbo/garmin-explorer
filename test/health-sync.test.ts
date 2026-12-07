import assert from "node:assert/strict";
import { test } from "node:test";
import { datesToFetch, healthDay } from "../server/health.ts";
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
