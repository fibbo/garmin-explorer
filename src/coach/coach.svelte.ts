// The data of the Coach tab: health, the training plan and the notes, plus the state of the plan update.
import {
  COACH_VERSION,
  HEALTH_VERSION,
  PLAN_VERSION,
  type CoachFile,
  type HealthDay,
  type HealthFile,
  type PlanFile,
} from "../data-format";
import { startSync } from "../sync.svelte";

export const coach = $state({
  health: [] as HealthDay[],
  plan: null as PlanFile | null,
  notes: null as CoachFile | null,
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

/** Loads data/health.json, data/plan.json and data/coach.json. Never throws. */
export async function loadCoachData() {
  const [health, plan, notes] = await Promise.all([
    loadFile<HealthFile>("data/health.json", HEALTH_VERSION),
    loadFile<PlanFile>("data/plan.json", PLAN_VERSION),
    loadFile<CoachFile>("data/coach.json", COACH_VERSION),
  ]);
  coach.health = health?.days ?? [];
  coach.plan = plan;
  coach.notes = notes;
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

/** Has the server update the plan, or follows the run that is going. */
export const updatePlan = (onChange: () => void) => startSync(onChange, "plan");
