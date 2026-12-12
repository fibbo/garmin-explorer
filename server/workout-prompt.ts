// What Claude is told to turn a planned session into a Garmin workout on the watch.

import type { PlanSession, SentWorkout } from "../src/data-format.ts";
import type { Day } from "../src/days.ts";

export const WORKOUT_SYSTEM_PROMPT = `You turn one planned training session into a Garmin workout and put it on the athlete's watch, using the Garmin tools you have. Your answer is only the JSON format you are given.

Building the workout:
- Build the steps from the session's warm-up, main set and cool-down. Use repeat groups for repeated intervals.
- Name the workout after the session title.
- After strides or short sprints, the recovery step ends on the lap button.
- No pace targets, unless the session asks for an exact pace.
- Where the session gives a heart rate range in bpm, use a custom heart rate target. Where it names a zone like Z2, use that heart rate zone.
- Workout sport types: 1 running, 2 cycling, 4 swimming, 5 strength training.

Order of the tool calls:
1. Only when the prompt names an old workout: remove it as the prompt says. If it is already gone, go on. Never touch any other workout.
2. upload_workout.
3. schedule_workout on the session's date.
4. get_devices, then push_workout_to_device once to the watch (not to a heart rate strap or other sensor).

The answer:
- workoutId is the id upload_workout returned, also when a later step fails. It is null only when the upload failed. scheduledId is the calendar entry id schedule_workout returned, or null if it returned none.
- steps has one short line per step in the order the watch shows them, for example "Warm-up 10 min Z1-Z2" or "6x: 20 s strides, walk until lap".
- error is null when every step worked. Otherwise it says in one plain sentence what failed.
- Write in plain, simple English. Never use the em dash.`;

export const WORKOUT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["workoutId", "scheduledId", "steps", "error"],
  properties: {
    workoutId: { type: ["number", "null"] },
    scheduledId: { type: ["number", "null"] },
    steps: { type: "array", items: { type: "string" } },
    error: { type: ["string", "null"] },
  },
};

export function buildWorkoutPrompt(o: {
  session: PlanSession;
  date: Day;
  travel: boolean;
  old: SentWorkout | null;
}): string {
  const s = o.session;
  const lines = [
    `Session on ${o.date}:`,
    `- Sport: ${s.sport}`,
    `- Title: ${s.title}`,
    `- Duration: ${s.minutes} min${s.km === null ? "" : `, ${s.km} km`}`,
    `- Intensity: ${s.intensity}`,
    `- Warm-up: ${s.warmup}`,
    `- Main set: ${s.main}`,
    `- Cool-down: ${s.cooldown}`,
    "",
  ];
  if (o.travel)
    lines.push(
      `Open warm-up: name the workout "${s.title} (+ travel)". The first step is a warm-up with no target that ends on the lap button. It is the way to the start and not part of the session, so the session's own warm-up follows it.`,
      "",
    );
  else lines.push(`Name the workout "${s.title}".`, "");
  if (o.old) {
    lines.push("Old workout of this session, to remove first:");
    if (o.old.scheduledId !== null)
      lines.push(
        `- unschedule_workout with scheduled_workout_id ${o.old.scheduledId}`,
      );
    lines.push(
      `- delete_workout with workout_id ${o.old.workoutId} and confirm=true`,
      "",
    );
  }
  lines.push("Then upload, schedule and push the new workout.");
  return lines.join("\n");
}
