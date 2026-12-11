// The overview page: totals, a bar chart per year or month, totals per sport and records.
import { formatNumber, MONTHS } from "../format";
import type { Sport } from "../sports";
import type { OverviewMetric } from "../state.svelte";
import type { Activity, SportKey } from "../types";

export interface Bucket {
  /** Year, or month index 0-11 */
  key: number;
  label: string;
  shortLabel: string;
  activities: Activity[];
  bySport: Partial<Record<SportKey, number>>;
  total: number;
}

export interface Metric {
  label: string;
  value: (activity: Activity) => number;
  format: (value: number) => string;
}

export const METRICS: Record<OverviewMetric, Metric> = {
  dist: {
    label: "Distance",
    value: (activity) => (activity.distance || 0) / 1000,
    format: (km) => `${formatNumber(km, km < 10 ? 1 : 0)} km`,
  },
  time: {
    label: "Time",
    value: (activity) => (activity.activeTime || 0) / 3600,
    format: (hours) => `${formatNumber(hours, 1)} h`,
  },
  count: {
    label: "Count",
    value: () => 1,
    format: (count) => formatNumber(count),
  },
  up: {
    label: "Climbing",
    value: (activity) => activity.ascent || 0,
    format: (metres) => `${formatNumber(metres)} m`,
  },
};

export const sum = (
  activities: Activity[],
  value: (activity: Activity) => number | null,
) => activities.reduce((total, activity) => total + (value(activity) || 0), 0);

/** One bucket per year when `selectedYear` is "all", else one per month of that year */
export function buckets(
  years: number[],
  selectedYear: string,
  shown: Activity[],
  sports: Sport[],
  metric: Metric,
): Bucket[] {
  const bucket = (
    key: number,
    label: string,
    shortLabel: string,
    activities: Activity[],
  ): Bucket => {
    const bySport: Partial<Record<SportKey, number>> = {};
    for (const sport of sports)
      bySport[sport.key] = sum(
        activities.filter((activity) => activity.sport === sport.key),
        metric.value,
      );
    const total = Object.values(bySport).reduce(
      (subtotal, value) => subtotal + (value ?? 0),
      0,
    );
    return { key, label, shortLabel, activities, bySport, total };
  };
  if (selectedYear === "all")
    return [...years].reverse().map((year) =>
      bucket(
        year,
        String(year),
        "’" + String(year).slice(2),
        shown.filter((activity) => activity.year === year),
      ),
    );
  return MONTHS.map((month, monthIndex) =>
    bucket(
      monthIndex,
      `${month} ${selectedYear}`,
      month,
      shown.filter(
        (activity) => activity.localStart.getUTCMonth() === monthIndex,
      ),
    ),
  );
}

/** One row per sport. Avg HR is weighted by time. */
export function sportRows(shown: Activity[], sports: Sport[]) {
  return sports.map((sport) => {
    const ofSport = shown.filter((activity) => activity.sport === sport.key);
    const withHr = ofSport.filter((activity) => activity.avgHr);
    const hrTime = sum(withHr, (activity) => activity.activeTime);
    return {
      sport,
      count: ofSport.length,
      distance: sum(ofSport, (activity) => activity.distance),
      time: sum(ofSport, (activity) => activity.activeTime),
      ascent: sum(ofSport, (activity) => activity.ascent),
      avgHr: hrTime
        ? sum(
            withHr,
            (activity) => (activity.avgHr || 0) * (activity.activeTime || 0),
          ) / hrTime
        : null,
    };
  });
}
