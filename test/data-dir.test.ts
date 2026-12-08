import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import {
  readCoach,
  readHealth,
  readPlan,
  writeCoach,
  writeHealth,
  writePlan,
} from "../server/data-dir.ts";
import type { HealthDay, PlanFile } from "../src/data-format.ts";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "data-dir-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const day = (date: string): HealthDay => ({
  date,
  rhr: 50,
  rhr7: 51,
  sleep: 27000,
  stress: 25,
  bbWake: 80,
  bbHigh: 90,
  bbLow: 20,
  spo2: 96,
  resp: 14,
  hrv: 60,
  hrvWeek: 58,
  hrvLow: 50,
  hrvHigh: 70,
  hrvStatus: "BALANCED",
  vo2Run: 55,
  vo2Bike: null,
});

test("missing files read as null", () => {
  assert.equal(readHealth(dir), null);
  assert.equal(readPlan(dir), null);
  assert.equal(readCoach(dir), null);
});

test("health round trip keeps the days oldest first", () => {
  writeHealth(dir, [day("2026-12-02"), day("2026-12-01")]);
  assert.deepEqual(
    readHealth(dir)!.days.map((d) => d.date),
    ["2026-12-01", "2026-12-02"],
  );
});

test("another version reads as null", () => {
  writeFileSync(join(dir, "plan.json"), JSON.stringify({ version: 99 }));
  writeFileSync(join(dir, "health.json"), JSON.stringify({ version: 99 }));
  writeFileSync(join(dir, "coach.json"), JSON.stringify({ version: 99 }));
  assert.equal(readPlan(dir), null);
  assert.equal(readHealth(dir), null);
  assert.equal(readCoach(dir), null);
});

test("a file that is not JSON reads as null", () => {
  writeFileSync(join(dir, "plan.json"), "{oops");
  writeFileSync(join(dir, "health.json"), "");
  writeFileSync(join(dir, "coach.json"), "nope");
  assert.equal(readPlan(dir), null);
  assert.equal(readHealth(dir), null);
  assert.equal(readCoach(dir), null);
});

test("writeCoach stamps the time", () => {
  const coach = writeCoach(dir, "Sub-20 5K");
  assert.equal(readCoach(dir)!.notes, "Sub-20 5K");
  assert.ok(Date.parse(coach.updated) > 0);
});

test("plan round trip", () => {
  const plan: PlanFile = {
    version: 1,
    generated: "2026-12-08T10:00:00.000Z",
    note: { title: "Title", text: "Text" },
    phases: [],
    days: [],
    basedOn: {
      date: "2026-12-08",
      activityId: null,
      healthDate: null,
      notesUpdated: null,
    },
    changed: [],
  };
  writePlan(dir, plan);
  assert.deepEqual(readPlan(dir), plan);
});
