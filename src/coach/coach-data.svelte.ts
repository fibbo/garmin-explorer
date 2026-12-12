// The data of the Coach tab: health, the training plan, the notes and the sessions sent to the watch,
// plus the state of the plan update and of a send.
import {
  COACH_VERSION,
  HEALTH_VERSION,
  PLAN_VERSION,
  WORKOUTS_VERSION,
  type CoachFile,
  type HealthDay,
  type HealthFile,
  type PlanFile,
  type SentWorkout,
  type WorkoutsFile,
} from "../data-format";
import { startSync } from "../sync.svelte";

export const coach = $state({
  health: [] as HealthDay[],
  plan: null as PlanFile | null,
  notes: null as CoachFile | null,
  /** By session id */
  workouts: {} as Record<string, SentWorkout>,
  /** Id of the session being sent */
  sending: null as string | null,
  sendError: null as { id: string; text: string } | null,
  planStatus: {
    state: null as "updating" | "failed" | null,
    text: "",
  },
});

/** The file, or null when it is missing, unreadable or of another version */
async function loadFile<T extends { version: number }>(
  path: string,
  version: number,
): Promise<T | null> {
  try {
    const response = await fetch(path, { cache: "no-cache" });
    if (!response.ok) {
      if (response.status !== 404)
        console.error(`${path}: HTTP ${response.status}`);
      return null;
    }
    const data = (await response.json()) as T;
    return data.version === version ? data : null;
  } catch (error) {
    console.error(`${path}:`, error);
    return null;
  }
}

/** Loads data/health.json, data/plan.json, data/coach.json and data/workouts.json. Never throws. */
export async function loadCoachData() {
  const [health, plan, notes, workouts] = await Promise.all([
    loadFile<HealthFile>("data/health.json", HEALTH_VERSION),
    loadFile<PlanFile>("data/plan.json", PLAN_VERSION),
    loadFile<CoachFile>("data/coach.json", COACH_VERSION),
    loadFile<WorkoutsFile>("data/workouts.json", WORKOUTS_VERSION),
  ]);
  coach.health = health?.days ?? [];
  coach.plan = plan;
  coach.notes = notes;
  coach.workouts = workouts?.sessions ?? {};
}

/** Saves the goals and notes. Throws with a message for the user when that fails. */
export async function saveNotes(notes: string) {
  let response: Response;
  try {
    response = await fetch("api/coach", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notes }),
    });
  } catch {
    throw new Error(
      "Lost the connection to the Garmin Explorer server. Is it still running?",
    );
  }
  if (!response.ok)
    throw new Error(
      (await response.text()) || `The server returned HTTP ${response.status}`,
    );
  coach.notes = (await response.json()) as CoachFile;
}

/** Has the server build the session as a Garmin workout and put it on the watch. Never throws. */
export async function sendToWatch(sessionId: string, travel: boolean) {
  coach.sending = sessionId;
  coach.sendError = null;
  try {
    const response = await fetch("api/workout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, travel }),
    });
    if (!response.ok)
      throw new Error(
        (await response.text()) ||
          `The server returned HTTP ${response.status}`,
      );
    coach.workouts[sessionId] = (await response.json()) as SentWorkout;
  } catch (error) {
    coach.sendError = {
      id: sessionId,
      text:
        error instanceof TypeError
          ? "Lost the connection to the Garmin Explorer server. Is it still running?"
          : (error as Error).message,
    };
  } finally {
    coach.sending = null;
  }
}

/** Has the server update the plan, or follows the run that is going. */
export const updatePlan = (onChange: () => void) => startSync(onChange, "plan");
