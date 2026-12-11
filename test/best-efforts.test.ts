import assert from "node:assert/strict";
import { test } from "node:test";
import { bestEfforts } from "../server/best-efforts.ts";

/** Samples every `step` seconds, each piece running `metres` at `speed` (0 = standing for `metres` seconds) */
function run(pieces: [speed: number, metres: number][], step = 1) {
  const time = [0],
    distance: (number | null)[] = [0];
  let t = 0,
    d = 0;
  for (const [speed, amount] of pieces) {
    const seconds = speed ? amount / speed : amount;
    const end = t + seconds;
    while (t + step <= end + 1e-9) {
      t += step;
      d += speed * step;
      time.push(t);
      distance.push(d);
    }
    if (t < end - 1e-9) {
      d += speed * (end - t);
      t = end;
      time.push(t);
      distance.push(d);
    }
  }
  return [time, distance] as const;
}

const near = (actual: number | null, expected: number) =>
  assert.ok(
    actual != null && Math.abs(actual - expected) <= 0.1,
    `${actual} vs ${expected}`,
  );

test("steady 4 m/s for 12 km gives 1250 s for 5 km and 2500 s for 10 km, null above", () => {
  const best = bestEfforts("run", ...run([[4, 12000]]));
  near(best[0], 1250);
  near(best[1], 2500);
  assert.deepEqual(best.slice(2), [null, null, null]);
});

test("the fastest stretch wins, not the whole run", () => {
  const best = bestEfforts(
    "run",
    ...run([
      [3, 3000],
      [5, 5000],
      [3, 2000],
    ]),
  );
  near(best[0], 1000);
});

test("ends are interpolated between samples", () => {
  near(bestEfforts("run", ...run([[3.3, 6000]], 10))[0], 5000 / 3.3);
});

test("standing still counts", () => {
  const best = bestEfforts(
    "run",
    ...run([
      [4, 2500],
      [0, 60],
      [4, 2500],
    ]),
  );
  near(best[0], 1310);
});

test("a GPS jump does not count as distance", () => {
  const [time, distance] = run([[4, 4000]]);
  const t = time.at(-1)!;
  const tail = run([[4, 4000]]);
  const best = bestEfforts(
    "run",
    [...time, ...tail[0].map((s) => s + t + 1)],
    [...distance, ...tail[1].map((m) => m! + 4500)],
  );
  // 5 km at 4 m/s plus the one-second jump step, which counts as 7 m
  assert.ok(best[0]! > 1249 && best[0]! < 1252, String(best[0]));
});

test("a single 60 m step in one second counts as 7 m", () => {
  const [time, distance] = run([[4, 6000]]);
  const jumped = distance.map((m, k) => (k >= 1000 ? m! + 56 : m));
  const best = bestEfforts("run", time, jumped)[0]!;
  assert.ok(best > 1248.5 && best < 1250.1, String(best));
});

test("one noisy step of a few metres costs at most a second", () => {
  const [time, distance] = run([[4, 6000]]);
  const noisy = distance.map((m, k) =>
    k === 1000 ? m! + 5 : k === 1001 ? m! + 1 : m,
  );
  const best = bestEfforts("run", time, noisy)[0]!;
  assert.ok(best >= 1250 && best <= 1251, String(best));
});

test("a time faster than the floor is dropped", () => {
  assert.equal(bestEfforts("run", ...run([[6.99, 6000]]))[0], null);
});

test("null distances, repeated timestamps and a falling distance do not crash", () => {
  const [time, distance] = run([[4, 6000]]);
  const best = bestEfforts(
    "run",
    [0, 1, 1, 2, 3, ...time.map((s) => s + 4)],
    [0, null, 5, 3, 3, ...distance.map((m) => m! + 3)],
  );
  near(best[0], 1250);
});

test("empty input gives all nulls", () => {
  assert.deepEqual(bestEfforts("run", [], []), [null, null, null, null, null]);
});

test("rides use ride distances and a higher speed limit", () => {
  const best = bestEfforts("bike", ...run([[10, 25000]]));
  near(best[0], 1000);
  near(best[1], 2000);
  assert.deepEqual(best.slice(2), [null, null]);
});

test("hikes use hike distances", () => {
  const best = bestEfforts("hike", ...run([[1.5, 12000]]));
  assert.equal(best.length, 3);
  near(best[1], 10000 / 1.5);
  assert.equal(best[2], null);
});

test("a long broken recording does not crash", () => {
  const time: number[] = [],
    distance: (number | null)[] = [];
  for (let k = 0; k < 300000; k++) {
    time.push(k % 7 === 0 ? NaN : k);
    distance.push(k % 2 ? k * 50 : k % 5 ? -k : Infinity);
  }
  const best = bestEfforts("run", time, distance);
  assert.equal(best.length, 5);
});
