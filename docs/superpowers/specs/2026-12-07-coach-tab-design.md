# Coach tab: training plan and health dashboard

## Intent

Philipp wants Claude to act as his running coach inside Garmin Explorer.
He wants one place in the app that shows how his body is doing and what to train in the next four weeks.
The plan must keep up with what he actually did, without him having to ask: every sync updates it.

His goals:

- Run 5 km in under 20 minutes, around late spring or early summer 2027.
  There is no race picked yet, so the coach picks a realistic target date.
- Run an ultra trail race in 2028 or 2029.

Where he stands (from `data/index.json`, 2026-12-07): about 19 km of running a week over the last 3 months, fastest recent 5 km about 22:35 (4:31/km), and almost every run at tempo or threshold effort (training effect 3.3 to 5.0).

## Goals

- A new **Coach** tab next to Activities and Overview, at `#/coach`.
- A 4-week training calendar, written and kept up to date by Claude.
- A health dashboard with the most important daily values and their trends.
- The plan updates on its own after every sync that brought something new.

## Non-goals

- Sending workouts to the watch or to the Garmin calendar.
  The Personal API has no workout or calendar endpoints (both return 404).
- Reading health data from a Garmin export.
  Health comes from the API only.
- Use by anyone but Philipp, or on any computer but this one.
- A chat with the coach inside the app.
  The goals and notes box is the only way to talk to it.

## Anti-goals

These would make the feature a failure even if it technically works:

- A plan that changes a lot on every sync, so it can't be trusted.
- A sync that fails, or shows activities late, because the plan update is slow or broken.
- Claude reading or writing anything on the computer beyond the data the server hands it.
- Training or health data going anywhere except to Claude through Claude Code.

## Approaches

How Claude updates the plan was the main choice:

| Approach                                                  | Trade-off                                                                                                        | Decision                                                    |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| A. The server calls the Claude API with the Anthropic SDK | Most predictable, but needs an API key and is billed per use, separately from the Claude subscription            | Rejected: Philipp has a Claude subscription, not an API key |
| B. The server runs Claude Code headless (`claude -p`)     | Uses the existing Claude Code login and subscription; needs Claude Code installed and logged in on this computer | **Chosen**                                                  |
| C. Claude updates the plan only when asked in a chat      | No automation                                                                                                    | Rejected: the plan must update on sync                      |

B was made robust by giving Claude no tools and no access to settings, and by validating its output on the server.

Layout: three layouts were mocked up (one stacked tab, one tab side by side, two tabs).
Philipp picked the stacked tab, with goals and Claude's note next to each other at the top.

## What Philipp decided

- Approach B.
- One Coach tab, stacked: goals and notes plus "What changed" in one row at the top, then the calendar, then health (mockup: `.superpowers/brainstorm/*/content/layout-v3.html`).
- Goals and notes are edited in the app and sent to Claude on every update.
- An **Update plan** button runs only the plan update.
- A season outline (phases until the ultra) is part of the plan.
- All five refinements:
  1. The plan stays stable: Claude keeps sessions unless there is a reason to change them, and prefers changing the next few days. Sessions changed by the last update get a marker.
  2. Clicking a session opens its details. On past days it links to the activity actually done.
  3. Each calendar week shows its planned totals, and last week its actual totals.
  4. Claude decides whether a past session was done, missed or moved to another day.
  5. Sync doesn't wait for the plan: activities and health show up first, the plan updates after.

## Design

### Data files

All in `data/` (ignored by git, served by `server/serve.ts` like the rest of `data/`).
Each has its own `version` field.

`data/health.json`, one entry per local calendar date:

| Field                                                 | From                                                                                                                       | Verified                                                                                                                                                |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Resting HR and its 7-day average                      | `/usersummary-service/usersummary/daily/?calendarDate=YYYY-MM-DD` (`restingHeartRate`, `lastSevenDaysAvgRestingHeartRate`) | Yes                                                                                                                                                     |
| Sleep time                                            | same (`sleepingSeconds`), or `/wellness-service/wellness/dailySleep?date=` for more detail                                 | Summary yes, sleep endpoint returns 200 but its fields are not checked yet                                                                              |
| Stress average                                        | same (`averageStressLevel`)                                                                                                | Yes                                                                                                                                                     |
| Body Battery at wake, high, low                       | same (`bodyBatteryAtWakeTime`, `bodyBatteryHighestValue`, `bodyBatteryLowestValue`)                                        | Yes                                                                                                                                                     |
| SpO2 average, waking breathing rate                   | same (`averageSpo2`, `avgWakingRespirationValue`)                                                                          | Yes                                                                                                                                                     |
| HRV last night, weekly average, baseline band, status | `/hrv-service/hrv/daily/{from}/{to}` (a range)                                                                             | Endpoint yes, fields of the range response not checked; the single-day endpoint has `hrvSummary` with `lastNightAvg`, `weeklyAvg`, `baseline`, `status` |
| VO2max running and cycling                            | `/metrics-service/metrics/maxmet/daily/{from}/{to}` (`generic`, `cycling`)                                                 | Yes                                                                                                                                                     |

The daily summary needs one request per day.
The first sync fetches 365 days, later syncs fetch from the last stored day (re-fetching that day, since it may have been incomplete) up to today.
Days without values are stored with nulls.
Training readiness and training status are not available (404).

`data/coach.json`: the goals and notes text and when it was last changed.

`data/plan.json`, written only by the plan step:

- When it was generated, and what it was based on: newest activity id, newest health date, the notes' last change.
- `note`: Claude's title and text for "What changed".
- `phases`: the season outline, each with a name, start and end date and a one-line focus.
- `days`: from the Monday of last week to the Sunday three weeks after the current week (5 calendar weeks).
  Each day has zero or more sessions; no session means rest.
  A session has an id, sport (from the app's sport groups), title, a short line for the calendar cell, planned duration, planned distance when it makes sense, intensity (HR zone and/or target pace), details (warm-up, main set, cool-down) and a one-line reason.
  Sessions on past days also have a status (`done`, `missed`, `moved`) and the ids of the matching activities.
  An activity done on a day with no planned session is shown as unplanned.
- `changed`: ids of sessions that differ from the previous plan.
  The server works this out by comparing the old and new plan, not Claude.

### The plan step

A new `server/coach.ts`, run after activities and health in the same sync child process, and on its own for **Update plan**.
`npm run coach` runs it in the terminal.

It runs when any of these is true: there is no plan, activities changed, health has a newer day, the notes changed, or the plan was made before today.
Otherwise it reports that the plan is up to date.

What Claude gets, as the prompt on stdin:

- Today's date, the goals and notes text.
- The current plan, with last week's sessions.
- The activities of the last 8 weeks with date, sport, name, distance, duration, pace or speed, average and max HR, time in HR zones, training effect and its label, and load.
- Weekly running distance and time for the last 12 months.
- The health values of the last 4 weeks, plus 8-week averages and the HRV baseline.
- The rules: keep sessions unchanged unless there is a reason, prefer changing the next few days, respect days the notes rule out, judge past sessions as done, missed or moved, keep the phases consistent with both goals, and explain the changes in the note in plain language.

How it runs:

```sh
claude -p --setting-sources "" --strict-mcp-config --tools "" --disable-slash-commands \
  --no-session-persistence --system-prompt "<coach prompt>" \
  --output-format json --json-schema '<plan schema>'
```

The working folder is an empty temporary folder.
This combination was tested on 2026-12-07: it uses the Claude Code login, loads no hooks, plugins, MCP servers or CLAUDE.md, and the result is in `structured_output`.
The model is Claude Code's default; there is no `--model` override.

The server still validates the result itself: dates inside the window, known sports, sane durations, activity ids that exist.
If anything fails, the old plan stays and the step reports why.
The run is stopped after 5 minutes.
`serve.command` is started by double-click, so `claude` may not be on its `PATH`: look it up on `PATH`, then in `~/.local/bin`, and say how to fix it when it is not found.

### Sync and progress

`server/serve.ts` keeps its one-run-at-a-time model.
`POST /api/sync` runs activities, health and the plan.
`POST /api/sync?only=plan` runs only the plan step.
A new `POST /api/coach` saves the goals and notes (same origin check as the sync).

A new event tells the page that `data/` changed mid-run, so it reloads activities and health before the plan step starts.
The sync panel then says "Updating plan" and the calendar shows that state.
A failed plan step doesn't turn the sync into a failure.
The panel shows the sync as finished with a line saying the plan was not updated and why, and the Coach tab shows the same message under "What changed".

### The Coach tab

Built like the Overview page (`src/overview/`), in a new `src/coach/`, with the app's cards, colors and fonts, in light and dark.

1. **Top row:** "Goals and notes" (text, Edit, Update plan) on the left, "What changed" on the right with when the plan was updated.
2. **Calendar:** five rows (last week, this week and three more), Monday to Sunday, today outlined.
   Each cell has the sport color, the title and one short line, plus ✓, ✗ or "moved" on past days and a marker on changed sessions.
   A last column has the week's totals: planned running distance and total time, and the actual totals for last week.
   Clicking a session opens its details; on past days, it links to the activity (`#/a/<id>`).
   Below the calendar, the phases bar from today to the ultra.
3. **Health:** six tiles (resting HR, HRV with status and baseline, 7-day sleep average, Body Battery at wake, running VO2max, training load of the last 7 days against the 28-day weekly average) with the change against the last 4 weeks.
   Four charts below (resting HR, HRV with the baseline band, sleep, training load), 8 weeks by default, with 3 months and 1 year buttons.
   The charts use uPlot, like the rest of the app.

Training load is worked out in the app from the `load` of each activity.
On phones the top row and the health tiles stack; the calendar keeps 7 columns and gets shorter cells.

## Left to the builder

- Exact field names and the JSON schema of the three files.
- The coach prompt's wording.
- How the session details open (popover or dialog), within the app's style.
- Whether to read sleep from the daily summary or the sleep endpoint, after checking what the sleep endpoint returns.
- Chart details, within the app's existing chart style.

## Calls made during the review

These weren't discussed with Philipp; each is a call he can change:

- The first sync fetches one year of health history, not all of it.
- The calendar is 5 calendar weeks (last, current, three more), so "this week" can be partly in the past.
- When the plan step runs (the list above), including once per new day.
- The server, not Claude, decides which sessions changed.
- Claude Code's default model, and a 5-minute limit per plan update.
- No automated tests exist in the project today; checking is `npm run check` plus trying it in the browser.
