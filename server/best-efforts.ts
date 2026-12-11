// The fastest stretch over each race distance in a recording.
import { BEST_DISTANCES } from "../src/data-format.ts";

/**
 * A step that adds more than this speed over at least JUMP_MIN_SECONDS is a
 * GPS jump, m/s. Single noisy steps of a few metres stay.
 */
const MAX_STEP_SPEED = 7;
const JUMP_MIN_SECONDS = 10;
/** Times below these are impossible (under the men's world records), s */
const MIN_PLAUSIBLE_SECONDS = [750, 1560, 2400, 3360, 7200];

interface Segment {
  times: number[];
  distances: number[];
}

/** Splits the samples wherever the distance jumps, goes back or moves without time passing */
function splitIntoSegments(
  times: number[],
  distances: (number | null)[],
): Segment[] {
  const segments: Segment[] = [];
  let current: Segment = { times: [], distances: [] };
  for (let sample = 0; sample < times.length; sample++) {
    const time = times[sample];
    const distance = distances[sample];
    if (distance == null || !isFinite(distance) || !isFinite(time)) continue;
    const count = current.times.length;
    if (count) {
      const timeStep = time - current.times[count - 1];
      const distanceStep = distance - current.distances[count - 1];
      const isJump =
        distanceStep > 0 &&
        (timeStep <= 0 ||
          distanceStep > MAX_STEP_SPEED * Math.max(timeStep, JUMP_MIN_SECONDS));
      if (distanceStep < 0 || isJump) {
        segments.push(current);
        current = { times: [], distances: [] };
      } else if (timeStep <= 0) continue;
    }
    current.times.push(time);
    current.distances.push(distance);
  }
  segments.push(current);
  return segments;
}

/** Shortest time to cover `span` m in one segment, or Infinity */
function fastestTimeOverSpan({ times, distances }: Segment, span: number) {
  const count = distances.length;
  let bestTime = Infinity;
  if (!count || distances[count - 1] - distances[0] < span) return bestTime;
  // Windows that end on a sample: start at the last point still span behind
  for (let end = 0, start = 0; end < count; end++) {
    const startDistance = distances[end] - span;
    if (startDistance < distances[0]) continue;
    while (start + 1 < count && distances[start + 1] <= startDistance) start++;
    const startTime =
      distances[start] === startDistance
        ? times[start]
        : times[start] +
          ((startDistance - distances[start]) /
            (distances[start + 1] - distances[start])) *
            (times[start + 1] - times[start]);
    bestTime = Math.min(bestTime, times[end] - startTime);
  }
  // Windows that start on a sample: end at the first point span ahead
  for (let start = 0, end = 0; start < count; start++) {
    const endDistance = distances[start] + span;
    if (endDistance > distances[count - 1]) break;
    while (distances[end] < endDistance) end++;
    const endTime =
      distances[end] === endDistance
        ? times[end]
        : times[end - 1] +
          ((endDistance - distances[end - 1]) /
            (distances[end] - distances[end - 1])) *
            (times[end] - times[end - 1]);
    bestTime = Math.min(bestTime, endTime - times[start]);
  }
  return bestTime;
}

/** Fastest clock time per BEST_DISTANCES entry, s, rounded to 0.1. `times` in s. */
export function bestEfforts(
  times: number[],
  distances: (number | null)[],
): (number | null)[] {
  const segments = splitIntoSegments(times, distances);
  return BEST_DISTANCES.map((span, index) => {
    const bestTime = Math.min(
      ...segments.map((segment) => fastestTimeOverSpan(segment, span)),
    );
    return isFinite(bestTime) && bestTime >= MIN_PLAUSIBLE_SECONDS[index]
      ? Math.round(bestTime * 10) / 10
      : null;
  });
}
