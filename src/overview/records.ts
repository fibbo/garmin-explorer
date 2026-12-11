import { BEST, type BestSport } from "../data-format.ts";
import {
  formatDistance,
  formatDuration,
  formatKmh,
  formatNumber,
  formatPace,
} from "../format.ts";
import type { Activity } from "../types.ts";

export interface RecordEntry {
  label: string;
  activity: Activity | null;
  value: (a: Activity) => string;
}

type NumberField =
  "distance" | "ascent" | "duration" | "trainingLoad" | "avgHr";

/** The activity with the highest `field` among those that pass `filter` */
function highest(
  activities: Activity[],
  field: NumberField,
  filter: (a: Activity) => boolean = () => true,
) {
  let best: Activity | null = null;
  for (const a of activities)
    if (
      filter(a) &&
      a[field] &&
      (!best || (a[field] ?? 0) > (best[field] ?? 0))
    )
      best = a;
  return best;
}

const BEST_SUFFIX = { run: "", bike: " ride", hike: " hike" };

/** Entries for the first `count` distances of `sport`: the activity with the fastest stretch over each */
function bestEffortEntries(
  activities: Activity[],
  sport: BestSport,
  count = BEST[sport].distances.length,
): RecordEntry[] {
  const { distances, labels } = BEST[sport];
  return distances.slice(0, count).map((metres, index) => {
    const timeOf = (activity: Activity) =>
      activity.bestEfforts?.[index] ?? null;
    const fastest = activities.reduce<Activity | null>((best, activity) => {
      const time = timeOf(activity);
      return activity.sport === sport &&
        time != null &&
        (!best || time < timeOf(best)!)
        ? activity
        : best;
    }, null);
    const speed = (seconds: number) =>
      sport === "bike"
        ? `${formatKmh(metres / seconds)} km/h`
        : `${formatDuration(seconds / (metres / 1000))} /km`;
    return {
      label: `Fastest ${labels[index].toLowerCase()}${BEST_SUFFIX[sport]}`,
      activity: fastest,
      value: (activity) => {
        const seconds = timeOf(activity)!;
        return `${formatDuration(seconds)} · ${speed(seconds)}`;
      },
    };
  });
}

export function records(activities: Activity[]): RecordEntry[] {
  const distance = (a: Activity) => formatDistance(a.distance, a);
  return [
    {
      label: "Longest run",
      activity: highest(activities, "distance", (a) => a.sport === "run"),
      value: distance,
    },
    {
      label: "Fastest run (≥ 5 km)",
      activity: activities
        .filter(
          (a) =>
            a.sport === "run" &&
            (a.distance || 0) >= 5000 &&
            a.avgSpeed &&
            a.type !== "treadmill_running",
        )
        .reduce<Activity | null>(
          (best, a) =>
            !best || (a.avgSpeed || 0) > (best.avgSpeed || 0) ? a : best,
          null,
        ),
      value: (a) => formatPace(a.avgSpeed, a) + " /km",
    },
    ...bestEffortEntries(activities, "run"),
    {
      label: "Longest ride",
      activity: highest(activities, "distance", (a) => a.sport === "bike"),
      value: distance,
    },
    ...bestEffortEntries(activities, "bike", 2),
    {
      label: "Longest swim",
      activity: highest(activities, "distance", (a) => a.sport === "swim"),
      value: distance,
    },
    ...bestEffortEntries(activities, "hike", 2),
    {
      label: "Most climbing",
      activity: highest(activities, "ascent"),
      value: (a) => formatNumber(a.ascent) + " m",
    },
    {
      label: "Longest activity",
      activity: highest(activities, "duration"),
      value: (a) => formatDuration(a.duration),
    },
    {
      label: "Highest training load",
      activity: highest(activities, "trainingLoad"),
      value: (a) => formatNumber(a.trainingLoad),
    },
    {
      label: "Hardest effort (avg HR)",
      activity: highest(activities, "avgHr", (a) => (a.duration || 0) > 1200),
      value: (a) => Math.round(a.avgHr || 0) + " bpm",
    },
  ];
}
