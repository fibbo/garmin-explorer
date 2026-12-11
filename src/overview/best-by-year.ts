import { BEST_DISTANCES } from "../data-format.ts";
import type { Activity } from "../types.ts";

export interface BestCell {
  seconds: number;
  activity: Activity;
  /** The fastest of its column over all years */
  allTime: boolean;
}

/** Best times per year and race distance, for the runs in `activities` */
export function bestByYear(activities: Activity[]) {
  const byYear = new Map<number, (BestCell | null)[]>();
  for (const a of activities) {
    if (a.sport !== "run" || !a.bestEfforts) continue;
    a.bestEfforts.forEach((seconds, i) => {
      if (seconds == null) return;
      let cells = byYear.get(a.year);
      if (!cells) byYear.set(a.year, (cells = BEST_DISTANCES.map(() => null)));
      if (!cells[i] || seconds < cells[i].seconds)
        cells[i] = { seconds, activity: a, allTime: false };
    });
  }
  const years = [...byYear.keys()].sort((a, b) => b - a);
  const columns = BEST_DISTANCES.flatMap((_, i) =>
    years.some((y) => byYear.get(y)![i]) ? [i] : [],
  );
  for (const i of columns) {
    let best: BestCell | null = null;
    // Oldest first, so a tie goes to the year that set it first
    for (const y of [...years].reverse()) {
      const cell = byYear.get(y)![i];
      if (cell && (!best || cell.seconds < best.seconds)) best = cell;
    }
    best!.allTime = true;
  }
  return {
    columns,
    rows: years.map((year) => ({
      year,
      cells: columns.map((i) => byYear.get(year)![i]),
    })),
  };
}
