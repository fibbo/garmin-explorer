// The fastest stretch over each race distance in a recording.
import { BEST, type BestSport } from "../src/data-format.ts";

interface Track {
  /** s, strictly increasing */
  times: number[];
  /** m, never decreasing */
  distances: number[];
}

/**
 * The usable samples, with each step's distance limited to what the sport can
 * cover in that time. A GPS jump then adds no more than a fast step would, and
 * a distance that goes back adds nothing.
 */
function cleanTrack(
  sport: BestSport,
  times: number[],
  distances: (number | null)[],
): Track {
  const { maxSpeed } = BEST[sport];
  const track: Track = { times: [], distances: [] };
  let lastRawDistance = 0;
  for (let sample = 0; sample < times.length; sample++) {
    const time = times[sample];
    const rawDistance = distances[sample];
    if (
      rawDistance == null ||
      !Number.isFinite(rawDistance) ||
      !Number.isFinite(time)
    )
      continue;
    const count = track.times.length;
    if (!count) {
      track.times.push(time);
      track.distances.push(0);
    } else {
      const timeStep = time - track.times[count - 1];
      if (timeStep <= 0) continue;
      const distanceStep = Math.min(
        Math.max(rawDistance - lastRawDistance, 0),
        maxSpeed * timeStep,
      );
      track.times.push(time);
      track.distances.push(track.distances[count - 1] + distanceStep);
    }
    lastRawDistance = rawDistance;
  }
  return track;
}

/** Time at `distance`, which lies between samples `index` and `index + 1` */
function timeAt({ times, distances }: Track, index: number, distance: number) {
  if (distances[index] === distance) return times[index];
  if (distances[index + 1] === distance) return times[index + 1];
  const fraction =
    (distance - distances[index]) / (distances[index + 1] - distances[index]);
  return times[index] + fraction * (times[index + 1] - times[index]);
}

/** Shortest time to cover `span` m in the track, or Infinity */
function fastestTimeOverSpan(track: Track, span: number) {
  const { times, distances } = track;
  const count = distances.length;
  let bestTime = Infinity;
  if (!count || distances[count - 1] - distances[0] < span) return bestTime;
  // Windows that end on a sample: start at the last point still span behind
  for (let end = 0, start = 0; end < count; end++) {
    const startDistance = distances[end] - span;
    if (startDistance < distances[0]) continue;
    while (start + 1 < count && distances[start + 1] <= startDistance) start++;
    const startTime = timeAt(track, start, startDistance);
    bestTime = Math.min(bestTime, times[end] - startTime);
  }
  // Windows that start on a sample: end at the first point span ahead
  for (let start = 0, end = 0; start < count; start++) {
    const endDistance = distances[start] + span;
    if (endDistance > distances[count - 1]) break;
    while (distances[end] < endDistance) end++;
    const endTime = timeAt(track, end - 1, endDistance);
    bestTime = Math.min(bestTime, endTime - times[start]);
  }
  return bestTime;
}

/**
 * Fastest clock time per distance of `sport` (see BEST), s, rounded to 0.1.
 * null where no stretch covers it. `times` in s.
 */
export function bestEfforts(
  sport: BestSport,
  times: number[],
  distances: (number | null)[],
): (number | null)[] {
  const { distances: spans, floors } = BEST[sport];
  const track = cleanTrack(sport, times, distances);
  return spans.map((span, index) => {
    const bestTime = fastestTimeOverSpan(track, span);
    return Number.isFinite(bestTime) && bestTime >= floors[index]
      ? Math.round(bestTime * 10) / 10
      : null;
  });
}
