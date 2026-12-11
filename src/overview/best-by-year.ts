import { BEST, type BestSport } from "../data-format.ts";
import type { Activity } from "../types.ts";

export interface BestCell {
  seconds: number;
  activity: Activity;
  /** The fastest of its column over all years */
  allTime: boolean;
}

/** Best times per year and distance, for the activities of `sport` */
export function bestByYear(sport: BestSport, activities: Activity[]) {
  const { distances } = BEST[sport];
  const cellsByYear = new Map<number, (BestCell | null)[]>();
  for (const activity of activities) {
    if (activity.sport !== sport || !activity.bestEfforts) continue;
    activity.bestEfforts.forEach((seconds, distanceIndex) => {
      if (seconds == null) return;
      let cells = cellsByYear.get(activity.year);
      if (!cells)
        cellsByYear.set(activity.year, (cells = distances.map(() => null)));
      const cell = cells[distanceIndex];
      if (!cell || seconds < cell.seconds)
        cells[distanceIndex] = { seconds, activity, allTime: false };
    });
  }
  const years = [...cellsByYear.keys()].sort((a, b) => b - a);
  const rows = years.map((year) => ({ year, cells: cellsByYear.get(year)! }));
  const columns = distances.flatMap((_, distanceIndex) =>
    rows.some((row) => row.cells[distanceIndex]) ? [distanceIndex] : [],
  );
  for (const distanceIndex of columns)
    // From the oldest year, so a tie goes to the year that set it first
    rows
      .map((row) => row.cells[distanceIndex])
      .filter((cell) => cell != null)
      .reduceRight((fastest, cell) =>
        cell.seconds < fastest.seconds ? cell : fastest,
      ).allTime = true;
  return {
    columns,
    rows: rows.map(({ year, cells }) => ({
      year,
      cells: columns.map((distanceIndex) => cells[distanceIndex]),
    })),
  };
}
