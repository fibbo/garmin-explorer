// The format of data/index.json, shared by the app and the scripts in server/ that write it.
// The summaries use short keys to stay small.
// Node runs server/ without a build step, so this file must not import anything.

/** Bump when the format of data/ changes */
export const DATA_VERSION = 2;

type Num = number | null;

/** Race distances for best efforts, m */
export const BEST_DISTANCES = [5000, 10000, 15000, 21097.5, 42195];
export const BEST_LABELS = [
  "5 km",
  "10 km",
  "15 km",
  "Half marathon",
  "Marathon",
];

/** One activity in data/index.json */
export interface Summary {
  id: number;
  name: string;
  /** Garmin activity type, e.g. "trail_running" */
  type: string;
  /** Garmin sport, e.g. "RUNNING". Only in activities from an export. */
  sport?: string | null;
  /** UTC start, ms */
  start: number;
  /** Local wall-clock start, as if it were UTC, ms */
  local: number;
  loc: string | null;
  /** m */
  dist: Num;
  /** s */
  dur: Num;
  /** Moving time, s */
  mov: Num;
  /** s */
  elapsed: Num;
  /** m/s */
  spd: Num;
  maxSpd: Num;
  hr: Num;
  maxHr: Num;
  /** m */
  up: Num;
  down: Num;
  /** kcal */
  cal: Num;
  /** steps/min on foot, rpm on the bike */
  cad: Num;
  /** W */
  pwr: Num;
  np: Num;
  maxPwr: Num;
  /** Training effect */
  te: Num;
  ate: Num;
  teLabel: string | null;
  load: Num;
  vo2: Num;
  /**
   * Fastest clock time per BEST_DISTANCES entry, s. null where no stretch covers
   * it, or for a recording without GPS. Missing when not computed yet.
   */
  best?: Num[] | null;
  steps: Num;
  laps: Num;
  /** Seconds below zone 1, in zones 1-5 and above zone 5 */
  zones: number[] | null;
  fav: boolean;
  pr: boolean;
  lat: Num;
  lon: Num;
  /** Whether data/fit/<id>.fit exists */
  track: boolean;
  /** Whether the recording has GPS positions */
  gps: boolean;
}

export interface Index {
  version: number;
  /** When the file was written, ISO 8601 */
  generated: string;
  activities: Summary[];
}

export const HEALTH_VERSION = 1;
export const COACH_VERSION = 1;
export const PLAN_VERSION = 1;

/** One day in data/health.json */
export interface HealthDay {
  date: string;
  rhr: Num;
  rhr7: Num;
  /** s */
  sleep: Num;
  stress: Num;
  bbWake: Num;
  bbHigh: Num;
  bbLow: Num;
  spo2: Num;
  resp: Num;
  /** ms */
  hrv: Num;
  hrvWeek: Num;
  hrvLow: Num;
  hrvHigh: Num;
  hrvStatus: string | null;
  vo2Run: Num;
  vo2Bike: Num;
}

export interface HealthFile {
  version: number;
  generated: string;
  /** Oldest first */
  days: HealthDay[];
}

/** data/coach.json: the notes the user wrote for the coach */
export interface CoachFile {
  version: number;
  notes: string;
  /** ISO 8601 */
  updated: string;
}

export const PLAN_SPORTS = [
  "run",
  "bike",
  "swim",
  "hike",
  "strength",
  "other",
] as const;
export type PlanSport = (typeof PLAN_SPORTS)[number];

export interface PlanSession {
  id: string;
  sport: PlanSport;
  title: string;
  /** The line under the title in the calendar cell */
  short: string;
  minutes: number;
  km: number | null;
  /** e.g. "Z2", "4:50-5:00/km" or "Z4, 4:10-4:15/km" */
  intensity: string;
  warmup: string;
  main: string;
  cooldown: string;
  why: string;
  /** Past sessions only */
  status: "done" | "missed" | "moved" | null;
  /** The day it was done instead, when moved */
  movedTo: string | null;
  activityIds: number[];
}

export interface PlanDay {
  date: string;
  sessions: PlanSession[];
}

export interface PlanPhase {
  name: string;
  start: string;
  end: string;
  focus: string;
}

/** What Claude returns */
export interface PlanDraft {
  note: { title: string; text: string };
  phases: PlanPhase[];
  days: PlanDay[];
}

/** data/plan.json */
export interface PlanFile extends PlanDraft {
  version: number;
  generated: string;
  basedOn: {
    date: string;
    activityId: number | null;
    healthDate: string | null;
    notesUpdated: string | null;
  };
  /** Ids of sessions that differ from the previous plan */
  changed: string[];
}

/**
 * How badly a recording fits an activity: the difference in start time plus
 * the difference in duration, both in seconds.
 */
export const recordingMismatch = (
  activityStart: number,
  activitySeconds: number,
  recordingStart: number,
  recordingSeconds: number,
) =>
  Math.abs(activityStart - recordingStart) / 1000 +
  Math.abs(activitySeconds - recordingSeconds);

/** What a sync reports while it runs. The server streams these to the page as JSON lines. */
export type SyncEvent =
  | { type: "status"; text: string }
  | { type: "progress"; done: number; total: number; text: string }
  | { type: "done"; text: string; changed: boolean }
  | { type: "error"; text: string }
  /** data/ changed mid-run; the page reloads it */
  | { type: "saved" }
  | {
      type: "plan";
      state: "updating" | "updated" | "unchanged" | "failed";
      text: string;
    };
