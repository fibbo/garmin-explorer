# Send to watch

## Why

The coach plans sessions in the calendar as text.
Today, getting one onto the watch means asking Claude by hand to build the workout.
A button in the session dialog should do that in one click.

## Approaches

1. **Claude Code with the Garmin MCP tools (picked).**
   The server runs Claude Code headless, as the plan update already does, but with the Garmin MCP server's workout tools.
   It turns the session text into steps, uploads, schedules and pushes the workout.
   Reuses the Garmin login the MCP server already has and handles free text well.
   Costs about a minute per send, and the steps can differ a little between sends.
2. **Unofficial Garmin login in the app.**
   Fast and repeatable, but stores a Garmin password, can break any time, and needs structured steps in the plan.
3. **A .fit workout file to copy over.**
   Needs a cable or a phone app.

The Personal API key the app syncs with is read-only, so it cannot do this.

## Design

- **Where:** a "Send to watch" button in the session dialog (`SessionDetail.svelte`), for sessions dated today or later that are not done, and for the sports run, bike, swim and strength.
- **Travel warm-up:** a checkbox "Start with an open warm-up (ends on lap)" next to the button, on by default, remembered in localStorage.
  When on, the workout starts with a warm-up step that ends on the lap button and is not part of the session.
- **Server:** `POST /api/workout` with `{ sessionId, travel }`, same origin check as the other POSTs.
  It finds the session in `data/plan.json`, runs Claude Code and answers when it is done.
  Only one send runs at a time.
- **Claude Code run:** `runClaude` gets optional MCP settings.
  The server reads the `garmin` entry under `mcpServers` in `~/.claude.json` and passes it with `--mcp-config` and `--strict-mcp-config`.
  Only these tools are allowed: `upload_workout`, `schedule_workout`, `unschedule_workout`, `delete_workout`, `push_workout_to_device`, `get_devices`.
  The prompt gives the session, the date, the travel choice and the rules from today: lap-button recovery after strides, no pace targets unless the session asks for an exact pace, HR ranges where the session gives them.
  The structured output is `{ workoutId, scheduledId, steps: string[] }`.
- **Sending again:** the server keeps `data/workouts.json`, mapping a session id to `{ workoutId, scheduledId, sentAt, sessionHash }`.
  When a session was sent before, the run first unschedules and deletes that old workout, so the library keeps one copy.
- **Dialog states:**
  - not sent: "Send to watch"
  - sending: disabled button with "Sending... (about a minute)"
  - sent: "On the watch since 12 Dec" with the step list, and "Send again"
  - sent, but the plan changed the session since then (hash differs): "Changed since it was sent" and "Send again"
  - failed: the error text and "Try again"
- **Errors:** no `garmin` entry in `~/.claude.json`, Claude Code missing, timeout (3 minutes) and Garmin errors all come back as plain messages.

## Non-goals

- Sending a whole week at once.
- Editing the steps in the app before sending.
- Removing a workout from the watch.

## Left to the builder

The exact prompt text, the layout of the step list, and the test split between `server/` and `test/`.
