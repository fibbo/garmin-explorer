import { addDays, dayOfLocal, type Day } from "../days.ts";
import type { HealthDay } from "../data-format.ts";
import type { Activity } from "../types.ts";

export type Trend = "good" | "bad" | "flat";

export interface Tile {
  key: string;
  label: string;
  value: string;
  unit: string;
  note: string;
  trend: Trend;
}

export type Range = "8w" | "3m" | "1y";

export interface HealthSeries {
  dates: Day[];
  rhr: (number | null)[];
  hrv: (number | null)[];
  hrvLow: (number | null)[];
  hrvHigh: (number | null)[];
  sleepHours: (number | null)[];
  load: number[];
}

const MISSING = "–";
const RANGE_DAYS: Record<Range, number> = { "8w": 56, "3m": 91, "1y": 365 };

function loadByDay(activities: Activity[]): Map<Day, number> {
  const byDay = new Map<Day, number>();
  for (const a of activities) {
    const day = dayOfLocal(a.localStart.getTime());
    byDay.set(day, (byDay.get(day) ?? 0) + (a.trainingLoad ?? 0));
  }
  return byDay;
}

function sumLoad(byDay: Map<Day, number>, day: Day, days: number): number {
  let sum = 0;
  for (let i = 0; i < days; i++) sum += byDay.get(addDays(day, -i)) ?? 0;
  return sum;
}

/** Load of the 7 days up to `day`, and the weekly average of the 28 days up to `day` */
export function trainingLoad(
  activities: Activity[],
  day: Day,
): { acute: number; chronicWeekly: number } {
  const byDay = loadByDay(activities);
  return {
    acute: sumLoad(byDay, day, 7),
    chronicWeekly: sumLoad(byDay, day, 28) / 4,
  };
}

type Field = "rhr" | "hrv" | "bbWake" | "vo2Run" | "sleep";

function mean(values: number[]): number | null {
  return values.length === 0
    ? null
    : values.reduce((a, b) => a + b, 0) / values.length;
}

function meanOver(
  byDate: Map<Day, HealthDay>,
  field: Field,
  today: Day,
  days: number,
): number | null {
  const values: number[] = [];
  for (let i = 0; i < days; i++) {
    const v = byDate.get(addDays(today, -i))?.[field];
    if (v != null) values.push(v);
  }
  return mean(values);
}

/** Newest day with a value, looking back `days` days from `today` */
function latestDay(
  byDate: Map<Day, HealthDay>,
  field: Field,
  today: Day,
  days: number,
): HealthDay | null {
  for (let i = 0; i < days; i++) {
    const d = byDate.get(addDays(today, -i));
    if (d && d[field] != null) return d;
  }
  return null;
}

function tile(
  key: string,
  label: string,
  value: string,
  unit: string,
  note = "",
  trend: Trend = "flat",
): Tile {
  return { key, label, value, unit, note, trend };
}

function missing(key: string, label: string, unit: string): Tile {
  return tile(key, label, MISSING, unit);
}

function arrow(diff: number): string {
  return diff < 0 ? "↓" : "↑";
}

/** Steady is decided on the raw difference, then the size is rounded for display */
function compare(
  raw: number,
  suffix: string,
  unit: string,
  higherIsGood: boolean,
  steadyBelow = 1,
): { note: string; trend: Trend } {
  if (Math.abs(raw) < steadyBelow) return { note: "→ steady", trend: "flat" };
  const good = raw > 0 === higherIsGood;
  return {
    note: `${arrow(raw)} ${Math.round(Math.abs(raw))}${unit} ${suffix}`,
    trend: good ? "good" : "bad",
  };
}

function vsAverage(
  byDate: Map<Day, HealthDay>,
  field: "rhr" | "bbWake",
  label: string,
  unit: string,
  higherIsGood: boolean,
  today: Day,
): Tile {
  const latest = latestDay(byDate, field, today, 3)?.[field];
  if (latest == null) return missing(field, label, unit);
  const avg = meanOver(byDate, field, today, 28);
  const value = String(Math.round(latest));
  if (avg == null) return tile(field, label, value, unit);
  const { note, trend } = compare(
    latest - avg,
    "vs 4 wk avg",
    "",
    higherIsGood,
  );
  return tile(field, label, value, unit, note, trend);
}

function hrvTile(byDate: Map<Day, HealthDay>, today: Day): Tile {
  const day = latestDay(byDate, "hrv", today, 3);
  if (!day || day.hrv == null) return missing("hrv", "HRV (last night)", "ms");
  let note = "";
  let trend: Trend = "flat";
  if (day.hrvStatus != null) {
    const status = day.hrvStatus.replaceAll("_", " ").toLowerCase();
    note = status.charAt(0).toUpperCase() + status.slice(1);
    if (day.hrvLow != null && day.hrvHigh != null)
      note += ` · base ${day.hrvLow}-${day.hrvHigh}`;
    trend = day.hrvStatus === "BALANCED" ? "good" : "bad";
  }
  return tile(
    "hrv",
    "HRV (last night)",
    String(Math.round(day.hrv)),
    "ms",
    note,
    trend,
  );
}

function sleepTile(byDate: Map<Day, HealthDay>, today: Day): Tile {
  const label = "Sleep (7 day avg)";
  const recent = meanOver(byDate, "sleep", today, 7);
  if (recent == null) return missing("sleep", label, "");
  const total = Math.round(recent / 60);
  const value = `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
  const avg = meanOver(byDate, "sleep", today, 28);
  if (avg == null) return tile("sleep", label, value, "");
  const { note, trend } = compare(
    (recent - avg) / 60,
    "vs 4 wk avg",
    " min",
    true,
    5,
  );
  return tile("sleep", label, value, "", note, trend);
}

function vo2Tile(byDate: Map<Day, HealthDay>, today: Day): Tile {
  const label = "VO2max (run)";
  const dates = [...byDate.keys()].sort();
  let latest: number | null = null;
  let older: number | null = null;
  const cutoff = addDays(today, -28);
  for (const date of dates) {
    const v = byDate.get(date)?.vo2Run;
    if (v == null) continue;
    if (date <= today) latest = v;
    if (date <= cutoff) older = v;
  }
  if (latest == null) return missing("vo2Run", label, "");
  const value = String(Math.round(latest));
  if (older == null) return tile("vo2Run", label, value, "");
  const { note, trend } = compare(latest - older, "vs 4 wk ago", "", true);
  return tile("vo2Run", label, value, "", note, trend);
}

function loadTile(activities: Activity[], today: Day): Tile {
  const { acute, chronicWeekly } = trainingLoad(activities, today);
  const value = String(Math.round(acute));
  const unit = `/ ${Math.round(chronicWeekly)}`;
  const label = "Load 7 d / 28 d avg";
  if (chronicWeekly === 0) return tile("load", label, value, unit);
  // The zone follows the ratio as it is shown
  const ratio = Math.round((acute / chronicWeekly) * 100) / 100;
  const zone = ratio < 0.8 ? "low" : ratio > 1.3 ? "high" : "in range";
  return tile(
    "load",
    label,
    value,
    unit,
    `ratio ${ratio.toFixed(2)} · ${zone}`,
    zone === "in range" ? "good" : "bad",
  );
}

/** Older files store 0 seconds of sleep for nights without data */
function indexByDate(days: HealthDay[]): Map<Day, HealthDay> {
  return new Map(
    days.map((d) => [
      d.date,
      d.sleep != null && d.sleep <= 0 ? { ...d, sleep: null } : d,
    ]),
  );
}

export function healthTiles(
  days: HealthDay[],
  activities: Activity[],
  today: Day,
): Tile[] {
  const byDate = indexByDate(days);
  return [
    vsAverage(byDate, "rhr", "Resting HR", "bpm", false, today),
    hrvTile(byDate, today),
    sleepTile(byDate, today),
    vsAverage(byDate, "bbWake", "Body Battery at wake", "", true, today),
    vo2Tile(byDate, today),
    loadTile(activities, today),
  ];
}

export function healthSeries(
  days: HealthDay[],
  activities: Activity[],
  today: Day,
  range: Range,
): HealthSeries {
  const byDate = indexByDate(days);
  const byDay = loadByDay(activities);
  const n = RANGE_DAYS[range];
  const dates = Array.from({ length: n }, (_, i) => addDays(today, i - n + 1));
  const pick = (f: (d: HealthDay) => number | null) =>
    dates.map((date) => {
      const d = byDate.get(date);
      return d ? f(d) : null;
    });
  return {
    dates,
    rhr: pick((d) => d.rhr),
    hrv: pick((d) => d.hrv),
    hrvLow: pick((d) => d.hrvLow),
    hrvHigh: pick((d) => d.hrvHigh),
    sleepHours: pick((d) =>
      d.sleep == null ? null : Math.round((d.sleep / 3600) * 100) / 100,
    ),
    load: dates.map((date) => byDay.get(date) ?? 0),
  };
}
