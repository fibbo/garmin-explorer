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

/** Whether the distance goes back, or moves too far or without time passing */
function isBreak(timeStep: number, distanceStep: number) {
  if (distanceStep < 0) return true;
  if (distanceStep === 0) return false;
  return (
    timeStep <= 0 ||
    distanceStep > MAX_STEP_SPEED * Math.max(timeStep, JUMP_MIN_SECONDS)
  );
}

/** Splits the samples wherever the distance jumps, goes back or moves without time passing */
function splitIntoSegments(
  times: number[],
  distances: (number | null)[],
): Segment[] {
  const segments: Segment[] = [];
  let current: Segment = { times: [], distances: [] };
  times.forEach((time, sample) => {
    const distance = distances[sample];
    if (distance == null || !isFinite(distance) || !isFinite(time)) return;
    const last = current.times.length - 1;
    if (last >= 0) {
      const timeStep = time - current.times[last];
      if (isBreak(timeStep, distance - current.distances[last])) {
        segments.push(current);
        current = { times: [], distances: [] };
      } else if (timeStep <= 0) return;
    }
    current.times.push(time);
    current.distances.push(distance);
  });
  segments.push(current);
  return segments;
}

/** Time at `distance`, which lies between samples `index` and `index + 1` */
function timeAt(
  { times, distances }: Segment,
  index: number,
  distance: number,
) {
  if (distances[index] === distance) return times[index];
  if (distances[index + 1] === distance) return times[index + 1];
  const fraction =
    (distance - distances[index]) / (distances[index + 1] - distances[index]);
  return times[index] + fraction * (times[index + 1] - times[index]);
}

/** Shortest time to cover `span` m in one segment, or Infinity */
function fastestTimeOverSpan(segment: Segment, span: number) {
  const { times, distances } = segment;
  const count = distances.length;
  let bestTime = Infinity;
  if (!count || distances[count - 1] - distances[0] < span) return bestTime;
  // Windows that end on a sample: start at the last point still span behind
  for (let end = 0, start = 0; end < count; end++) {
    const startDistance = distances[end] - span;
    if (startDistance < distances[0]) continue;
    while (start + 1 < count && distances[start + 1] <= startDistance) start++;
    const startTime = timeAt(segment, start, startDistance);
    bestTime = Math.min(bestTime, times[end] - startTime);
  }
  // Windows that start on a sample: end at the first point span ahead
  for (let start = 0, end = 0; start < count; start++) {
    const endDistance = distances[start] + span;
    if (endDistance > distances[count - 1]) break;
    while (distances[end] < endDistance) end++;
    const endTime = timeAt(segment, end - 1, endDistance);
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
