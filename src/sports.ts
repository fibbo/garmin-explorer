import type { IconKey } from "./icons.ts";
import type { Activity, SportKey } from "./types.ts";

export interface Sport {
  key: SportKey;
  label: string;
  /** CSS variable holding the sport's color */
  colorVar: string;
  /** Garmin activity types that belong to this sport */
  garminTypes: string[];
}

export const SPORTS: Sport[] = [
  {
    key: "run",
    label: "Running",
    colorVar: "--sport-run",
    garminTypes: [
      "running",
      "treadmill_running",
      "trail_running",
      "track_running",
      "street_running",
      "virtual_run",
      "indoor_running",
    ],
  },
  {
    key: "bike",
    label: "Cycling",
    colorVar: "--sport-bike",
    garminTypes: [
      "cycling",
      "road_biking",
      "cyclocross",
      "indoor_cycling",
      "mountain_biking",
      "gravel_cycling",
      "virtual_ride",
      "e_bike_fitness",
      "bmx",
    ],
  },
  {
    key: "swim",
    label: "Swimming",
    colorVar: "--sport-swim",
    garminTypes: ["lap_swimming", "open_water_swimming", "swimming"],
  },
  {
    key: "hike",
    label: "Hiking & walking",
    colorVar: "--sport-hike",
    garminTypes: [
      "hiking",
      "walking",
      "casual_walking",
      "mountaineering",
      "speed_walking",
    ],
  },
  {
    key: "strength",
    label: "Gym & climbing",
    colorVar: "--sport-strength",
    garminTypes: [
      "strength_training",
      "yoga",
      "indoor_climbing",
      "bouldering",
      "breathwork",
      "pilates",
      "hiit",
      "cardio_training",
      "fitness_equipment",
    ],
  },
  { key: "other", label: "Other", colorVar: "--sport-other", garminTypes: [] },
];

const SPORT_BY_KEY = Object.fromEntries(
  SPORTS.map((s) => [s.key, s]),
) as Record<SportKey, Sport>;
const SPORT_BY_TYPE = new Map(
  SPORTS.flatMap((s) => s.garminTypes.map((type) => [type, s.key])),
);

export const sportOf = (garminType: string): SportKey =>
  SPORT_BY_TYPE.get(garminType) ?? "other";

export const sportColor = (sport: SportKey) =>
  `var(${SPORT_BY_KEY[sport].colorVar})`;

const ICON_BY_TYPE: Record<string, IconKey> = {
  treadmill_running: "treadmill",
  indoor_cycling: "pedal_bike",
  virtual_ride: "pedal_bike",
  e_bike_fitness: "electric_bike",
  open_water_swimming: "waves",
  walking: "directions_walk",
  casual_walking: "directions_walk",
  speed_walking: "directions_walk",
  indoor_climbing: "climbing",
  bouldering: "climbing",
  yoga: "self_improvement",
  pilates: "self_improvement",
  breathwork: "self_improvement",
  tennis: "sports_tennis",
  badminton: "badminton",
  resort_skiing: "downhill_skiing",
  kayaking: "kayaking",
  multi_sport: "sports",
  transition: "sports",
};

const ICON_BY_SPORT: Record<SportKey, IconKey> = {
  run: "directions_run",
  bike: "directions_bike",
  swim: "pool",
  hike: "hiking",
  strength: "fitness_center",
  other: "exercise",
};

/** The icon of an activity type, or its sport's icon when the type has none of its own */
export const activityIcon = (
  type: string | null | undefined,
  sport: SportKey,
): IconKey =>
  ICON_BY_TYPE[(type ?? "").replace(/_v\d+$/, "")] ?? ICON_BY_SPORT[sport];

/** "trail_running" -> "Trail running" */
export const activityTypeLabel = (type: string | null | undefined) =>
  (type || "other")
    .replace(/_v\d+$/, "")
    .replace(/_/g, " ")
    .replace(/^./, (c) => c.toUpperCase());

export const isSwim = (a: Activity) => a.sport === "swim";

/** Running and hiking: cadence is counted in steps, and .fit files store it per leg. */
export const isOnFoot = (a: Activity) =>
  a.sport === "run" || a.sport === "hike";

/** Show pace (time per km or per 100 m) instead of speed */
export const usesPace = (a: Activity) => isOnFoot(a) || isSwim(a);

/** Pace is per 100 m when swimming, per km otherwise */
export const paceDistance = (a: Activity) => (isSwim(a) ? 100 : 1000);
