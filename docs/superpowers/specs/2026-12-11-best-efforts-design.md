# Best efforts: fastest times over set distances

## Why

Philipp is building toward trail races and wants to see his fastest times over the standard race distances, both all-time and per year, to track progress.
Today the app only knows "Fastest run (≥ 5 km)", which is the average pace of a whole activity, not the fastest stretch inside it.

## Goals

- Find the fastest 5 km, 10 km, 15 km, half marathon (21.0975 km) and marathon (42.195 km) inside any run, using a rolling window over the recorded distance.
- Show them in the Records card on Overview, following the year selector (All years = all-time).
- Show a year-by-year table of best times, so progress is visible at a glance.

## Non-goals

- Highlighting the fastest stretch on the map and charts (a natural follow-up, since the search knows where the stretch starts and ends).
- Other sports (cycling, swimming).
- Custom distances.

## Anti-goals

- A fake record from a GPS glitch.
  A wrong record is worse than a missing one.
- Any new request to Garmin.
  Everything is computed from the FIT files already on disk.

## Decisions

- **Time counted:** the real clock time of the stretch.
  Standing still counts (decided by Philipp).
- **Runs included:** every activity with sport `run` whose recording has GPS.
  This drops treadmill and indoor runs, whose distance is a watch estimate (plan-time call, shown to Philipp before execution).
- **Distance source:** the `distance` field of each FIT record message (the watch's own cumulative distance).
- **Exact ends:** the window's start and end times are interpolated between samples, so a 5 km stretch is exactly 5000 m.
- **GPS glitch checks:**
  - A step between two samples that adds more than 7 m/s (2:23 /km) held for at least 10 seconds (so more than 70 m in one step) splits the run at that point.
    No window may cross it.
    A plain 7 m/s per-step limit split 76 real runs on single noisy steps of 7 to 9 m, so the limit looks at a 10 second minimum (builder's call after checking the real data).
  - A result faster than the men's world record for that distance is dropped.
- **Computed on the server** while reading each FIT file during sync, stored per activity in `index.json` as best times per distance (seconds).
  Activities synced before this change get a one-time pass over their local FIT file.
- **Records card:** one row per distance that at least one shown run covers ("Fastest 5 km · 21:48"), each linking to its activity.
  Rows follow the year selector.
- **Year-by-year table:** a new full-width card "Best times by year" on Overview.
  - One row per year with at least one run, newest first; one column per distance.
  - Each cell shows the time and links to its activity; "–" where no run that year covered the distance.
  - A column appears only if some year has a value, so the marathon column appears the day there is one.
  - The all-time best in each column is marked.
  - When a year is selected, its row is highlighted.

## Left to the builder

- Exact field names and storage shape in `index.json`.
- How the one-time pass is triggered (for example: compute when the field is missing).
- Styling of the marked best and the highlighted row, within the existing table style.

## Follow-up (decided 2026-12-11)

- **Per sport:** runs 5, 10, 15 km, half marathon and marathon; rides 10, 20, 40 and 100 km; hikes 5, 10 and 20 km.
  Each activity stores the sport its times were computed for, and an activity whose sport changed is computed again.
- **GPS jumps are capped, not split:** each step adds at most the sport's top speed times its duration (7 m/s for runs and hikes, 25 m/s for rides).
  A jump then adds no more than a fast step would, and runs are never cut into pieces.
  A noisy step loses a metre or two, which can only make a time slightly slower.
  This replaces the 70 m split rule above.
- **Broken files:** a file that can't be read or searched gets no times and never stops a sync or import.
- **Progress:** the one-time pass reports progress like the download step.
- **Layout:** the year table gets a Run / Ride / Hike switch, showing only sports with times.
  Records shows every run distance and the two shortest ride and hike distances.
