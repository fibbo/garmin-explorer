// Reads and writes data/: index.json with the activity summaries, the .fit file of each activity, and health.json, coach.json and plan.json of the Coach tab.
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import {
  COACH_VERSION,
  isBestSport,
  DATA_VERSION,
  HEALTH_VERSION,
  PLAN_VERSION,
  type CoachFile,
  type HealthDay,
  type HealthFile,
  type Index,
  type PlanFile,
  type Summary,
} from "../src/data-format.ts";
import { sportOf } from "../src/sports.ts";
import { bestEfforts } from "./best-efforts.ts";
import { type FitScan, scanFit } from "./fit-scan.ts";

export const DATA_DIR = join(import.meta.dirname, "..", "data");

/** A problem the user has to fix. The message says how. */
export class UserError extends Error {}

export const fitPath = (out: string, id: number) =>
  join(out, "fit", `${id}.fit`);

/** Writes to a temporary file first, so readers never see a half-written file. */
function writeAtomically(path: string, data: string | Uint8Array) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(`${path}.tmp`, data);
  renameSync(`${path}.tmp`, path);
}

/** The activities in data/index.json, or none when there is no such file. */
export function readIndex(out: string): Summary[] {
  const path = join(out, "index.json");
  if (!existsSync(path)) return [];
  const index = JSON.parse(readFileSync(path, "utf8")) as Index;
  if (index.version !== DATA_VERSION)
    throw new UserError(
      `${path} was written by another version of Garmin Explorer. Import your export again, or move ${out} away and sync again.`,
    );
  return index.activities;
}

export function writeIndex(out: string, activities: Summary[]) {
  activities.sort((a, b) => b.start - a.start);
  const index: Index = {
    version: DATA_VERSION,
    generated: new Date().toISOString(),
    activities,
  };
  writeAtomically(join(out, "index.json"), JSON.stringify(index));
}

/** The file as JSON, or null when it is missing, unreadable or from another version. */
function readVersioned<T extends { version: number }>(
  path: string,
  version: number,
): T | null {
  if (!existsSync(path)) return null;
  try {
    const file = JSON.parse(readFileSync(path, "utf8")) as T;
    return file?.version === version ? file : null;
  } catch {
    return null;
  }
}

export const readHealth = (out: string) =>
  readVersioned<HealthFile>(join(out, "health.json"), HEALTH_VERSION);

export function writeHealth(out: string, days: HealthDay[]) {
  days.sort((a, b) => a.date.localeCompare(b.date));
  const health: HealthFile = {
    version: HEALTH_VERSION,
    generated: new Date().toISOString(),
    days,
  };
  writeAtomically(join(out, "health.json"), JSON.stringify(health));
}

export const readCoach = (out: string) =>
  readVersioned<CoachFile>(join(out, "coach.json"), COACH_VERSION);

export function writeCoach(out: string, notes: string) {
  const coach: CoachFile = {
    version: COACH_VERSION,
    notes,
    updated: new Date().toISOString(),
  };
  writeAtomically(join(out, "coach.json"), JSON.stringify(coach));
  return coach;
}

export const readPlan = (out: string) =>
  readVersioned<PlanFile>(join(out, "plan.json"), PLAN_VERSION);

export function writePlan(out: string, plan: PlanFile) {
  writeAtomically(join(out, "plan.json"), JSON.stringify(plan));
}

/** Stores the .fit file of an activity and flags it in the summary. false when it has no samples. */
export function saveFit(
  out: string,
  activity: Summary,
  data: Uint8Array,
  scan: FitScan | null,
) {
  if (!scan?.samples) return false;
  writeAtomically(fitPath(out, activity.id), data);
  activity.track = true;
  activity.gps = scan.gps;
  try {
    activity.best = bestOf(activity, scan);
  } catch {
    activity.best = { sport: sportOf(activity.type), times: null };
  }
  return true;
}

/** Best efforts from the samples inside the activity's own time span */
function bestOf(activity: Summary, scan: FitScan): Summary["best"] {
  const sport = sportOf(activity.type);
  if (!isBestSport(sport) || !scan.gps) return { sport, times: null };
  // Without a duration, the shortest session that starts with the activity, so
  // a later leg of a multisport file never counts
  let seconds = activity.elapsed ?? activity.dur ?? Infinity;
  if (!Number.isFinite(seconds))
    for (const [spanStart, length] of scan.spans)
      if (Math.abs(spanStart - activity.start) < 1000)
        seconds = Math.min(seconds, length);
  if (!Number.isFinite(seconds)) return { sport, times: null };
  const end = activity.start + seconds * 1000;
  const time: number[] = [],
    distance: (number | null)[] = [];
  scan.track.time.forEach((t, k) => {
    if (t < activity.start || t > end) return;
    time.push((t - activity.start) / 1000);
    distance.push(scan.track.distance[k]);
  });
  return { sport, times: bestEfforts(sport, time, distance) };
}

/** Whether the stored best efforts fit the activity's current sport and format */
const bestIsCurrent = ({ best, type }: Summary) =>
  !!best && !Array.isArray(best) && best.sport === sportOf(type);

/** Recorded activities whose best efforts were not computed yet, or are out of date */
export const missingBestEfforts = (activities: Summary[]) =>
  activities.filter((a) => a.track && !bestIsCurrent(a));

/**
 * Computes best efforts for recorded activities that lack them. A file that
 * can't be read gets no times. Returns how many it filled.
 */
export function fillBestEfforts(
  out: string,
  activities: Summary[],
  onProgress?: (done: number, total: number, activity: Summary) => void,
) {
  const todo = missingBestEfforts(activities).filter((a) =>
    existsSync(fitPath(out, a.id)),
  );
  for (const [i, activity] of todo.entries()) {
    try {
      const scan = scanFit(
        new Uint8Array(readFileSync(fitPath(out, activity.id))),
      );
      activity.best = scan
        ? bestOf(activity, scan)
        : { sport: sportOf(activity.type), times: null };
    } catch {
      activity.best = { sport: sportOf(activity.type), times: null };
    }
    onProgress?.(i + 1, todo.length, activity);
  }
  return todo.length;
}

/** Rounds to `digits` decimals. Keeps null and undefined as null. */
export const round = (value: number | null | undefined, digits = 0) =>
  value == null ? null : Math.round(value * 10 ** digits) / 10 ** digits;
