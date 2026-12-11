import assert from "node:assert/strict";
import { test } from "node:test";
import { bestByYear } from "../src/overview/best-by-year.ts";
import type { Activity } from "../src/types.ts";

let nextId = 1;
const run = (
  year: number,
  bestEfforts: (number | null)[] | null,
  o: Partial<Activity> = {},
) =>
  ({
    id: nextId++,
    year,
    sport: "run",
    type: "running",
    bestEfforts,
    ...o,
  }) as Activity;

const B = (
  five: number | null,
  ten: number | null = null,
  fifteen: number | null = null,
) => [five, ten, fifteen, null, null];

test("rows are newest first, one per year with a value", () => {
  const t = bestByYear("run", [
    run(2024, B(1400)),
    run(2026, B(1300)),
    run(2025, B(1350)),
  ]);
  assert.deepEqual(
    t.rows.map((r) => r.year),
    [2026, 2025, 2024],
  );
});

test("a year with runs but no best efforts has no row", () => {
  const t = bestByYear("run", [
    run(2026, B(1300)),
    run(2025, null),
    run(2024, B(null)),
    run(2023, B(900), { sport: "bike", type: "cycling" }),
  ]);
  assert.deepEqual(
    t.rows.map((r) => r.year),
    [2026],
  );
});

test("columns only include distances someone covered", () => {
  const t = bestByYear("run", [run(2026, B(1300)), run(2025, B(1350, 2900))]);
  assert.deepEqual(t.columns, [0, 1]);
  assert.equal(t.rows[0].cells.length, 2);
});

test("the fastest cell in each column is marked all-time, only once", () => {
  const t = bestByYear("run", [
    run(2026, B(1300, 3000)),
    run(2025, B(1300, 2900)),
    run(2025, B(1350)),
  ]);
  const marked = (col: number) =>
    t.rows.flatMap((r) => (r.cells[col]?.allTime ? [r.year] : []));
  // A tie goes to the year that set it first
  assert.deepEqual(marked(0), [2025]);
  assert.deepEqual(marked(1), [2025]);
});

test("each cell holds that year's fastest run and null where none", () => {
  const fast = run(2025, B(1320));
  const t = bestByYear("run", [
    run(2025, B(1400, 2900)),
    fast,
    run(2026, B(1300)),
  ]);
  const y2025 = t.rows.find((r) => r.year === 2025)!;
  assert.equal(y2025.cells[0]?.activity, fast);
  assert.equal(y2025.cells[0]?.seconds, 1320);
  const y2026 = t.rows.find((r) => r.year === 2026)!;
  assert.equal(y2026.cells[1], null);
});

test("each sport has its own table", () => {
  const ride = run(2026, [1200, 2500, null, null], {
    sport: "bike",
    type: "cycling",
  });
  const t = bestByYear("bike", [run(2026, B(1300)), ride]);
  assert.deepEqual(t.columns, [0, 1]);
  assert.equal(t.rows[0].cells[0]?.activity, ride);
  assert.deepEqual(bestByYear("hike", [ride]).rows, []);
});
