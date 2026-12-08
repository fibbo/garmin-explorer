// Turns the daily data of Garmin Connect into the days of data/health.json.
import type { HealthDay, SyncEvent } from "../src/data-format.ts";
import { addDays, type Day } from "../src/days.ts";
import { readHealth, writeHealth } from "./data-dir.ts";
import type { ApiHrv, GarminApi } from "./garmin-api.ts";

const BACKFILL_DAYS = 365;

const num = (v: unknown) => (typeof v === "number" ? v : null);

/** Garmin uses negative values for "no data". */
const positive = (v: unknown) => {
  const n = num(v);
  return n !== null && n >= 0 ? n : null;
};

/** For values that can't be 0: Garmin stores 0 for "no data" there, e.g. sleep on nights without the watch. */
const aboveZero = (v: unknown) => {
  const n = num(v);
  return n !== null && n > 0 ? n : null;
};

/** One day of health data from the daily summary, the HRV entry and the VO2 max of that day. */
export function healthDay(
  date: Day,
  summary: Record<string, unknown> | null,
  hrv: ApiHrv | undefined,
  vo2: { run: number | null; bike: number | null } | undefined,
): HealthDay {
  const s = summary ?? {};
  return {
    date,
    rhr: aboveZero(s.restingHeartRate),
    rhr7: aboveZero(s.lastSevenDaysAvgRestingHeartRate),
    sleep: aboveZero(s.sleepingSeconds),
    stress: positive(s.averageStressLevel),
    bbWake: num(s.bodyBatteryAtWakeTime),
    bbHigh: num(s.bodyBatteryHighestValue),
    bbLow: num(s.bodyBatteryLowestValue),
    spo2: aboveZero(s.averageSpo2),
    resp: aboveZero(s.avgWakingRespirationValue),
    hrv: aboveZero(hrv?.lastNightAvg),
    hrvWeek: aboveZero(hrv?.weeklyAvg),
    hrvLow: num(hrv?.baseline?.balancedLow),
    hrvHigh: num(hrv?.baseline?.balancedUpper),
    hrvStatus: hrv?.status ?? null,
    vo2Run: vo2?.run ?? null,
    vo2Bike: vo2?.bike ?? null,
  };
}

/** From the newest stored day (it may have been incomplete) to today. A year when nothing is stored. */
export function datesToFetch(stored: HealthDay[], today: Day): Day[] {
  const newest = stored.reduce<Day | null>(
    (a, d) => (a === null || d.date > a ? d.date : a),
    null,
  );
  const first =
    newest === null || newest > today
      ? addDays(today, 1 - BACKFILL_DAYS)
      : newest;
  const dates: Day[] = [];
  for (let d = first; d <= today; d = addDays(d, 1)) dates.push(d);
  return dates;
}

/** Fetches the missing health days into data/health.json. Returns whether the file changed. */
export async function syncHealth(
  api: Pick<GarminApi, "dailySummary" | "hrvDays" | "vo2maxDays">,
  out: string,
  today: Day,
  report: (event: SyncEvent) => void,
) {
  const stored = readHealth(out)?.days ?? [];
  const dates = datesToFetch(stored, today);
  report({ type: "status", text: "Loading health data" });

  const hrv = new Map(
    (await api.hrvDays(dates[0], today)).map((h) => [h.calendarDate, h]),
  );
  const vo2 = new Map<Day, { run: number | null; bike: number | null }>();
  for (const item of await api.vo2maxDays(dates[0], today)) {
    const run = item.generic;
    const bike = item.cycling;
    const date = run?.calendarDate ?? bike?.calendarDate;
    if (date)
      vo2.set(date, {
        run: run?.vo2MaxPreciseValue ?? null,
        bike: bike?.vo2MaxPreciseValue ?? null,
      });
  }

  const days = new Map(stored.map((d) => [d.date, d]));
  const before = JSON.stringify([...stored].sort(byDate));
  for (const [i, date] of dates.entries()) {
    days.set(
      date,
      healthDay(
        date,
        await api.dailySummary(date),
        hrv.get(date),
        vo2.get(date),
      ),
    );
    report({
      type: "progress",
      done: i + 1,
      total: dates.length,
      text: `Health ${date}`,
    });
    if ((i + 1) % 50 === 0) writeHealth(out, [...days.values()]);
  }
  const merged = [...days.values()].sort(byDate);
  writeHealth(out, merged);
  return JSON.stringify(merged) !== before;
}

const byDate = (a: HealthDay, b: HealthDay) => a.date.localeCompare(b.date);
