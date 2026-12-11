// The fastest stretch over each race distance in a recording.
import { BEST_DISTANCES } from "../src/data-format.ts";

/**
 * A step that adds more than this speed over at least JUMP_SECONDS is a GPS
 * jump, m/s. Single noisy steps of a few metres stay.
 */
const MAX_STEP_SPEED = 7;
const JUMP_SECONDS = 10;
/** Times below these are impossible (under the men's world records), s */
const FLOORS = [750, 1560, 2400, 3360, 7200];

/** Splits the samples wherever the distance jumps, goes back or moves without time passing */
function segments(time: number[], distance: (number | null)[]) {
  const out: { t: number[]; d: number[] }[] = [];
  let cur = { t: [] as number[], d: [] as number[] };
  for (let k = 0; k < time.length; k++) {
    const d = distance[k];
    if (d == null || !isFinite(d) || !isFinite(time[k])) continue;
    const n = cur.t.length;
    if (n) {
      const dt = time[k] - cur.t[n - 1],
        dd = d - cur.d[n - 1];
      if (
        dd < 0 ||
        (dd > 0 &&
          (dt <= 0 || dd > MAX_STEP_SPEED * Math.max(dt, JUMP_SECONDS)))
      ) {
        out.push(cur);
        cur = { t: [], d: [] };
      } else if (dt <= 0) continue;
    }
    cur.t.push(time[k]);
    cur.d.push(d);
  }
  out.push(cur);
  return out;
}

/** Shortest time to cover `span` m in one segment, or Infinity */
function fastest({ t, d }: { t: number[]; d: number[] }, span: number) {
  const n = d.length;
  let best = Infinity;
  if (!n || d[n - 1] - d[0] < span) return best;
  // Windows that end on a sample: start at the last point still span behind
  for (let j = 0, i = 0; j < n; j++) {
    const s = d[j] - span;
    if (s < d[0]) continue;
    while (i + 1 < n && d[i + 1] <= s) i++;
    const ts =
      d[i] === s
        ? t[i]
        : t[i] + ((s - d[i]) / (d[i + 1] - d[i])) * (t[i + 1] - t[i]);
    best = Math.min(best, t[j] - ts);
  }
  // Windows that start on a sample: end at the first point span ahead
  for (let i = 0, j = 0; i < n; i++) {
    const e = d[i] + span;
    if (e > d[n - 1]) break;
    while (d[j] < e) j++;
    const te =
      d[j] === e
        ? t[j]
        : t[j - 1] + ((e - d[j - 1]) / (d[j] - d[j - 1])) * (t[j] - t[j - 1]);
    best = Math.min(best, te - t[i]);
  }
  return best;
}

/** Fastest clock time per BEST_DISTANCES entry, s, rounded to 0.1. `time` in s. */
export function bestEfforts(
  time: number[],
  distance: (number | null)[],
): (number | null)[] {
  const parts = segments(time, distance);
  return BEST_DISTANCES.map((span, k) => {
    const best = Math.min(...parts.map((p) => fastest(p, span)));
    return isFinite(best) && best >= FLOORS[k]
      ? Math.round(best * 10) / 10
      : null;
  });
}
