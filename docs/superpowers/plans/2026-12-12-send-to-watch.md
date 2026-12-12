# Send to Watch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A "Send to watch" button in the session dialog that turns a planned session into a Garmin workout, schedules it and pushes it to the watch.

**Architecture:** The server gets `POST /api/workout`.
It runs Claude Code headless (like the plan update) with only the Garmin MCP server's workout tools, read from `~/.claude.json`.
The result is kept in `data/workouts.json` and shown in the dialog.

**Tech Stack:** Svelte 5 runes, TypeScript, Node 24 `node:test`, Claude Code CLI, Garmin MCP server (`garmin_mcp`).

**Spec:** `docs/superpowers/specs/2026-12-12-send-to-watch-design.md`

## Global Constraints

- Never use the em dash. Simple words in UI text and comments, comments kept to a minimum.
- Files loaded by `node --test` import with explicit `.ts` endings and never import `.svelte.ts`.
- `npm run check` (svelte-check `--fail-on-warnings`, both tsc projects), `npm test` and prettier must be clean after every task.
- POST endpoints check `req.headers.origin === \`http://${host}\``like`/api/coach`.
- Allowed MCP tools, exactly: `upload_workout`, `schedule_workout`, `unschedule_workout`, `delete_workout`, `push_workout_to_device`, `get_devices` (as `mcp__garmin__<name>`).
- Sendable sports: run, bike, swim, strength. Sendable dates: today or later, and status not "done".
- Timeout of one send: 3 minutes. One send at a time.
- Commits GPG-signed, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. No push without asking.
- Any real send to Garmin during E2E needs the user's OK first (it changes their Garmin account).

## Review Focus

1. The plan update changes or moves a sent session: the dialog must say "Changed since it was sent", and a resend must remove the old workout first.
2. The session id is not in plan.json any more (plan update removed it): the server answers 404 with a plain message, nothing is sent.
3. Claude Code returns output with a missing or non-numeric `workoutId`: the server must reject it and not write workouts.json.
4. The dialog is closed while sending and opened again: it must still show "Sending...", and the result must show up when it ends.
5. `~/.claude.json` is missing, unreadable or has no `garmin` server: a plain error that says how to fix it.

---

### Task 1: Shared workout helpers

**Files:**

- Create: `src/workouts.ts`
- Modify: `src/data-format.ts` (add the file format)
- Test: `test/workouts.test.ts`

**Interfaces:**

- Produces, in `src/data-format.ts`:
  - `export const WORKOUTS_VERSION = 1;`
  - `export interface SentWorkout { workoutId: number; scheduledId: number | null; sentAt: string; sessionHash: string; steps: string[] }`
  - `export interface WorkoutsFile { version: number; sessions: Record<string, SentWorkout> }`
- Produces, in `src/workouts.ts`:
  - `export const SEND_SPORTS: readonly PlanSport[]` = run, bike, swim, strength
  - `export function canSend(session: PlanSession, date: Day, today: Day): boolean`
  - `export function sessionHash(session: PlanSession, date: Day): string`: a short stable hash (e.g. FNV-1a, base 36) of date, sport, title, minutes, km, intensity, warmup, main and cooldown. Status, why and activityIds do not count.

- [ ] **Step 1: Write the failing tests** in `test/workouts.test.ts`:
  - `canSend` is true for a run today and in the future, false for yesterday, false for status "done", false for sport "hike" and "other".
  - `sessionHash` is equal for the same session, equal when only `why`, `status` or `activityIds` change, different when `main`, `minutes` or the date change.
- [ ] **Step 2: Run** `node --test test/workouts.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** the format and helpers.
- [ ] **Step 4: Run** `node --test test/workouts.test.ts && npm run check`. Expected: PASS, 0 errors.
- [ ] **Step 5: Commit** "Add the helpers that decide which sessions can be sent to the watch".

### Task 2: Claude Code with the Garmin tools

**Files:**

- Modify: `server/claude.ts`
- Test: `test/claude.test.ts`

**Interfaces:**

- Produces:
  - `runClaude` takes an optional `mcp?: { config: object; allowedTools: string[] }`. With it, the args get `--mcp-config <JSON.stringify(config)>` and `--allowedTools <tools joined by ",">`. Without it, the args are unchanged.
  - `runClaude` takes an optional `what = "plan"` used in "Claude Code returned no ${what}."
  - `export function garminMcpConfig(path = join(homedir(), ".claude.json")): { mcpServers: { garmin: object } }` throws `ClaudeError` "The Garmin MCP server is not set up in Claude Code. Add it as \"garmin\" with claude mcp add." when the file is missing, is not JSON, or has no `mcpServers.garmin`.

- [ ] **Step 1: Write the failing tests:**
  - with `mcp`, argv contains `--mcp-config` followed by the JSON and `--allowedTools` followed by `mcp__garmin__a,mcp__garmin__b`.
  - without `mcp`, argv has neither flag.
  - `garminMcpConfig` on a temp file with `{"mcpServers":{"garmin":{"command":"x"}}}` returns `{mcpServers:{garmin:{command:"x"}}}`; on a missing file, on `{}` and on `not json` throws `ClaudeError` with that message.
- [ ] **Step 2: Run** `node --test test/claude.test.ts`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `node --test test/claude.test.ts`. Expected: PASS.
- [ ] **Step 5: Check the flags against the real CLI.** Run `claude -p` with `--tools ""`, `--strict-mcp-config`, `--mcp-config` from `garminMcpConfig()` and `--allowedTools mcp__garmin__get_devices`, asking it to list the devices. Expected: the device list. This is read-only. If `--tools ""` hides MCP tools, rule on the smallest change and ledger it.
- [ ] **Step 6: Commit** "Let Claude Code runs use the Garmin MCP tools".

### Task 3: The send on the server

**Files:**

- Create: `server/workout.ts`, `server/workout-prompt.ts`
- Modify: `server/data-dir.ts` (read and write workouts.json), `server/serve.ts` (route), header comment of `serve.ts`
- Test: `test/workout.test.ts`

**Interfaces:**

- Consumes: Task 1 helpers and types, Task 2 `runClaude` options and `garminMcpConfig`.
- Produces:
  - `data-dir.ts`: `readWorkouts(out): WorkoutsFile | null` and `writeWorkouts(out, file)`, same pattern as `readPlan`/`writePlan`.
  - `workout-prompt.ts`: `WORKOUT_SYSTEM_PROMPT`, `WORKOUT_SCHEMA` (object with required `workoutId` number, `scheduledId` number or null, `steps` array of strings), `buildWorkoutPrompt(o: { session: PlanSession; date: Day; travel: boolean; old: SentWorkout | null }): string`.
  - `workout.ts`: `export class SendError extends Error { status: number }` and `export async function sendWorkout(o: { out: string; sessionId: string; travel: boolean; today: Day; run: (prompt: string) => Promise<unknown> }): Promise<SentWorkout>`.

Prompt rules (from the spec):

- Build the workout from the session's warm-up, main set and cool-down. Name it after the session title, adding " (+ travel)" with travel.
- With travel: the first step is a warm-up that ends on the lap button, with no target. It is not part of the session.
- Recovery after strides ends on the lap button. No pace targets unless the session asks for an exact pace. HR ranges as custom heart rate targets where the session gives them.
- With `old`: first `unschedule_workout` its `scheduledId` (when not null), then `delete_workout` its `workoutId` with `confirm=true`. Touch no other workout.
- Upload, schedule on `date`, push to the watch from `get_devices`. Answer with the ids and one short line per step.

- [ ] **Step 1: Write the failing tests** in `test/workout.test.ts`, using a temp data dir with a plan.json and a fake `run`:
  - unknown session id: `SendError` 404 "This session is not in the plan any more.", `run` not called.
  - past, done or hike session: `SendError` 400, `run` not called.
  - success: returns `{ workoutId, scheduledId, steps, sentAt, sessionHash }` with the hash from `sessionHash`, and workouts.json holds it under the session id.
  - resend: the prompt passed to `run` contains the old `workoutId` and `scheduledId`. The first send's prompt does not mention deleting.
  - travel false: the prompt does not ask for the open warm-up.
  - `run` returns `{ steps: [] }` without `workoutId`: `SendError` 502, workouts.json unchanged.
- [ ] **Step 2: Run** `node --test test/workout.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** `sendWorkout` and the prompt. Today comes from `todayLocal()` at the route.
- [ ] **Step 4: Run** `node --test test/workout.test.ts`. Expected: PASS.
- [ ] **Step 5: Add the route** in `serve.ts`: `POST /api/workout`, origin check, body `{ sessionId: string, travel: boolean }` (400 otherwise), 409 "A workout is being sent already." while one runs. It calls `sendWorkout` with `run` = `runClaude({ bin: findClaude(), prompt, systemPrompt, schema, timeoutMs: 180_000, what: "workout", mcp: { config: garminMcpConfig(), allowedTools } })`. Answers 200 with the `SentWorkout` as JSON. `SendError` and `ClaudeError` answer with their message as text, other errors 500 "The workout could not be sent", logged.
- [ ] **Step 6: Run** `npm test && npm run check`. Expected: all pass, 0 errors.
- [ ] **Step 7: Commit** "Send a planned session to the watch through Claude Code".

### Task 4: The button in the session dialog

**Files:**

- Modify: `src/coach/coach-data.svelte.ts`, `src/coach/SessionDetail.svelte`, `src/coach/Calendar.svelte` (only if the dialog needs the date from there), `README.md`

**Interfaces:**

- Consumes: `/api/workout`, `canSend`, `sessionHash`, `WorkoutsFile`.
- Produces, in `coach-data.svelte.ts`:
  - `coach.workouts: Record<string, SentWorkout>`, loaded from `data/workouts.json` in `loadCoachData` (empty when missing).
  - `coach.sending: string | null` (session id being sent) and `coach.sendError: { id: string; text: string } | null`.
  - `export async function sendToWatch(sessionId: string, travel: boolean): Promise<void>`: never throws; sets `sending`, on success stores the result in `coach.workouts`, on failure sets `sendError`.

Dialog (under the details, only when `canSend` or already sent):

- checkbox "Start with an open warm-up (ends on lap)", stored in localStorage `send-travel`, default on.
- not sent: button "Send to watch".
- sending: disabled button "Sending... (about a minute)".
- sent, hash equal: "On the watch since 12 Dec", the steps as a short list, button "Send again".
- sent, hash differs: "Changed since it was sent", button "Send again".
- error: the text, button "Try again".

- [ ] **Step 1: Implement** the state and the dialog section, styled like the dialog's existing `.done` row and buttons of the theme.
- [ ] **Step 2: Run** `npm run check && npm test && npx prettier --check .`. Expected: clean.
- [ ] **Step 3: E2E without Garmin** (headless Chrome scripts in the scratchpad): with the server's `/api/workout` answered by a stub via request interception, check each state renders, close and reopen while sending keeps "Sending...", phone width 390px and wide width, light and dark. Fix anything that looks off.
- [ ] **Step 4: E2E for real, after asking the user**: send one future session from the dialog, check it in Garmin with `get_scheduled_workouts`, then "Send again" and check only one copy is left.
- [ ] **Step 5: README:** one line on the button and that it needs the Garmin MCP server in Claude Code.
- [ ] **Step 6: Build** `npm run build`. Expected: OK.
- [ ] **Step 7: Commit** "Add a Send to watch button to the session dialog".
