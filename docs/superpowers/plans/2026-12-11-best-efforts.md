# Best Efforts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Find the fastest 5 km, 10 km, 15 km, half marathon and marathon inside every run, and show them in the Records card and a new year-by-year table on Overview.

**Architecture:** A pure rolling-window function on the server turns a FIT file's (time, distance) samples into best times.
`saveFit` stores them per activity in `index.json` as `best`, and a backfill fills activities synced before this change.
The app maps `best` onto `Activity.bestEfforts`, and two pure functions (`records`, `bestByYear`) feed the Records card and a new `BestByYear.svelte` card.

**Tech Stack:** Svelte 5, TypeScript, `@garmin/fitsdk` (Decoder, and Encoder in tests), `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-11-best-efforts-design.md`

## Global Constraints

- Distances, in metres: `[5000, 10000, 15000, 21097.5, 42195]`, labels `5 km`, `10 km`, `15 km`, `Half marathon`, `Marathon`.
- Time counted is clock time: standing still counts.
- A step between two samples that adds more than 7 m/s over at least 10 s (more than 70 m in one step) splits the run; no window crosses it.
- A result faster than the floor for its distance is dropped.
  Floors (seconds, rounded down below the men's world records): `[750, 1560, 2400, 3360, 7200]`.
- Runs included: sport `run` with GPS.
  Spec says "except `treadmill_running`"; ruling at plan time: use the recording's GPS flag instead, which also drops `indoor_running` and other runs whose distance is a watch estimate.
  The current "Fastest run" record keeps its own rule unchanged.
- No new Garmin requests: the backfill reads only `data/fit/*.fit`.
- `src/data-format.ts` must not import anything (Node runs `server/` without a build).
- `DATA_VERSION` stays 2: `best` is optional, so old files stay valid.
- No em dash in code, copy or docs. Minimal comments.

## Review Focus

1. Multisport files: a run session inside a triathlon file must only use samples inside its own time span, never the bike leg.
2. A run shorter than a distance gets `null` for it, never a time.
3. Samples with no distance (null), equal timestamps, or a distance that goes down must not crash or produce a fake best.
4. An activity whose `best` was computed and found nothing must not be re-scanned on every sync (`[]`-like "done" marker vs `undefined`).
5. A year with runs but no GPS runs, or no run reaching 5 km, must not show an empty row in the table.

---

### Task 1: The rolling-window search

**Files:**

- Modify: `src/data-format.ts` (add constants and the `best` field)
- Create: `server/best-efforts.ts`
- Test: `test/best-efforts.test.ts`

**Interfaces:**

- Produces, in `src/data-format.ts`:
  - `export const BEST_DISTANCES = [5000, 10000, 15000, 21097.5, 42195];`
  - `export const BEST_LABELS = ["5 km", "10 km", "15 km", "Half marathon", "Marathon"];`
  - On `Summary`: `best?: Num[] | null;` with the doc comment "Fastest clock time in seconds per BEST_DISTANCES entry, null when not covered. null for no GPS run. Missing when not computed yet."
- Produces, in `server/best-efforts.ts`:
  - `export function bestEfforts(time: number[], distance: (number | null)[]): (number | null)[]` - `time` in seconds, same length as `distance`; returns one value per `BEST_DISTANCES` entry, rounded to 0.1 s.

- [ ] **Step 1: Write the failing tests** in `test/best-efforts.test.ts`:
  - `steady 4 m/s for 12 km gives 1250 s for 5 km and 2500 s for 10 km, null above` - samples every second, `d = 4 * t`.
  - `the fastest stretch wins, not the whole run` - 3 km at 3 m/s, then 5 km at 5 m/s, then 2 km at 3 m/s: 5 km = 1000 s.
  - `ends are interpolated between samples` - samples every 10 s at 3.3 m/s: 5 km = 5000 / 3.3 within 0.1 s.
  - `standing still counts` - 2.5 km at 4 m/s, 60 s with no distance gain, 2.5 km at 4 m/s: 5 km = 1310 s.
  - `a GPS jump splits the run` - 4 km steady at 4 m/s, a one-second step of 500 m, 4 km more: 5 km is null.
  - `a time faster than the floor is dropped` - steady 6.99 m/s (no step over 7 m/s) gives 5 km in about 715 s, under the 750 s floor: 5 km is null.
  - `null distances, repeated timestamps and a falling distance do not crash` - mixed input, asserts a number for 5 km where a clean 5 km stretch exists after the bad samples.
  - `empty input gives all nulls`.

- [ ] **Step 2: Run them to see them fail**

Run: `node --test test/best-efforts.test.ts`
Expected: FAIL, cannot find module `../server/best-efforts.ts`.

- [ ] **Step 3: Implement `bestEfforts`**

Drop samples with a null distance.
Split into segments wherever `dt <= 0 && dd > 0`, `dd < 0`, or `dd / dt > 7`.
In each segment, for each distance, run two passes with two pointers: windows that end on a sample (start interpolated) and windows that start on a sample (end interpolated); the minimum over both is exact for piecewise-linear distance.
Keep the minimum over segments, then drop values below the floor.

- [ ] **Step 4: Run the tests to see them pass**

Run: `node --test test/best-efforts.test.ts`
Expected: PASS, 8 tests.

- [ ] **Step 5: Commit**

```bash
git add src/data-format.ts server/best-efforts.ts test/best-efforts.test.ts docs/superpowers
git commit -m "Find the fastest stretch over race distances in a run"
```

### Task 2: Store best efforts and backfill old activities

**Files:**

- Modify: `server/fit-scan.ts` (return the samples)
- Modify: `server/data-dir.ts` (`saveFit` sets `best`; add `fillBestEfforts`)
- Modify: `server/sync.ts`, `server/import.ts` (call the backfill)
- Create: `test/fit-fixture.ts` (builds a small FIT file with the SDK `Encoder`)
- Test: `test/best-efforts-store.test.ts`

**Interfaces:**

- Consumes: `bestEfforts`, `BEST_DISTANCES` (Task 1).
- Produces:
  - `FitScan.samples` stays the count; add `FitScan.track: { time: number[]; distance: (number | null)[] }` with `time` in UTC ms.
  - `saveFit(out, activity, data, scan)` unchanged signature; also sets `activity.best` from samples inside `[activity.start, activity.start + (activity.elapsed ?? activity.dur ?? Infinity) * 1000]`, or `null` when `scan.gps` is false.
  - `export function fillBestEfforts(out: string, activities: Summary[]): number` in `server/data-dir.ts` - for each activity with `track` and `best === undefined`, reads its FIT file, scans it and sets `best`; returns how many it filled.
  - `syncWith` calls `fillBestEfforts(out, activities)` before the final `writeIndex`; `import.ts` calls it before its final `writeIndex`.
  - `test/fit-fixture.ts`: `export function fitFile(o: { start: number; samples: [seconds: number, metres: number | null][]; gps?: boolean; sessions?: [startSeconds: number, seconds: number][] }): Uint8Array`.

- [ ] **Step 1: Write the failing tests** in `test/best-efforts-store.test.ts`:
  - `saveFit stores best efforts for a GPS run` - 6 km at 4 m/s: `best[0] === 1250`, `best[1] === null`.
  - `saveFit stores null for a run without GPS`.
  - `a run session only uses its own span of a multisport file` - file with a 10 km "bike" span at 6.5 m/s followed by a 5 km run span at 3 m/s; the run summary's `best[0]` is about 1667, not a bike time.
  - `fillBestEfforts fills activities that have a recording and no best, and skips them next time` - first call returns 1, second returns 0; an activity with `best: null` is not re-read.
  - `sync fills best efforts for activities synced before` - temp data dir with an index entry and FIT file but no `best`; after `syncWith` with the fake API from `test/sync.test.ts`, the index entry has `best`.

- [ ] **Step 2: Run them to see them fail**

Run: `node --test test/best-efforts-store.test.ts`
Expected: FAIL, `best` is undefined and `fillBestEfforts` is not exported.

- [ ] **Step 3: Implement** the `FitScan.track` field, `saveFit` change, `fillBestEfforts`, and the two calls.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npm test`
Expected: all pass.

- [ ] **Step 5: Backfill the real data and check it by hand**

Run `fillBestEfforts` on `data/` through a one-off script in the scratchpad (not committed), print the top 5 for each distance with name and date, and compare against runs Philipp knows (for example the Silvesterlauf).
Expected: no time faster than about 3:00 /km; any suspicious result traced to its samples and either explained or fixed with a new test.
Do not write `data/index.json` in this step; the next real sync writes it.

- [ ] **Step 6: Commit**

```bash
git add server test
git commit -m "Store best efforts per run and fill them for older activities"
```

### Task 3: Best efforts in the Records card

**Files:**

- Modify: `src/types.ts` (`Activity.bestEfforts`), `src/data.ts` (map `raw.best`)
- Modify: `src/overview/records.ts`
- Test: `test/records.test.ts`

**Interfaces:**

- Consumes: `BEST_DISTANCES`, `BEST_LABELS`, `Summary.best`.
- Produces:
  - `Activity.bestEfforts: (number | null)[] | null` - `raw.best ?? null`.
  - `records()` adds, right after "Fastest run (≥ 5 km)", one entry per distance with label `Fastest ${BEST_LABELS[i]}`, the run with the lowest `bestEfforts[i]` among `sport === "run"`, value `formatDuration(seconds)` plus pace, e.g. `21:48 · 4:22 /km`.
  - Entries with no activity are already hidden by `Records.svelte`.

- [ ] **Step 1: Write the failing tests** in `test/records.test.ts`:
  - `fastest 5 km is the run with the lowest best time, not the fastest average`.
  - `a distance nobody covered has no activity` - only 5 km and 10 km values present: the marathon entry's `activity` is null.
  - `non-run activities are ignored even with bestEfforts`.
  - `value shows time and pace` - 1308 s for 5 km gives `21:48 · 4:22 /km`.

- [ ] **Step 2: Run them to see them fail**

Run: `node --test test/records.test.ts`
Expected: FAIL, no entry labelled `Fastest 5 km`.

- [ ] **Step 3: Implement** the mapping and the entries.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npm test && npm run check`
Expected: all pass, 0 errors, 0 warnings.

- [ ] **Step 5: Commit**

```bash
git add src test
git commit -m "Show the fastest 5 km to marathon in Records"
```

### Task 4: Best times by year

**Files:**

- Create: `src/overview/best-by-year.ts`, `src/overview/BestByYear.svelte`
- Modify: `src/overview/Overview.svelte` (new full-width card after the By sport / Records row)
- Test: `test/best-by-year.test.ts`

**Interfaces:**

- Consumes: `Activity.bestEfforts`, `BEST_LABELS`, `openActivity`, `app.overviewYear`.
- Produces:
  - `export interface BestCell { seconds: number; activity: Activity; allTime: boolean }`
  - `export function bestByYear(activities: Activity[]): { columns: number[]; rows: { year: number; cells: (BestCell | null)[] }[] }` - `columns` are the `BEST_DISTANCES` indices with at least one value; `rows` are years with at least one value, newest first; `cells` align with `columns`; `allTime` marks the fastest cell of each column.
  - `BestByYear.svelte` props `{ activities: Activity[]; year: string }`; Overview passes `app.activities` (all years) and `year`; the card is hidden when `rows` is empty.
  - Table style: the existing Overview `table` styles; cells are clickable and open the activity; the all-time best cell uses `--accent` text and weight 600; the selected year's row uses `--select` background.

- [ ] **Step 1: Write the failing tests** in `test/best-by-year.test.ts`:
  - `rows are newest first, one per year with a value`.
  - `a year with runs but no best efforts has no row`.
  - `columns only include distances someone covered` - no marathon value anywhere: `columns` is `[0, 1, 2, 3]` or shorter as the data says.
  - `the fastest cell in each column is marked all-time, only once`.
  - `cells hold null where that year has no value`.

- [ ] **Step 2: Run them to see them fail**

Run: `node --test test/best-by-year.test.ts`
Expected: FAIL, cannot find module.

- [ ] **Step 3: Implement** `bestByYear`, the component and the Overview card.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npm test && npm run check && npm run build`
Expected: all pass, 0 errors, 0 warnings, build succeeds.

- [ ] **Step 5: Check in the browser**

Run a real sync (or the backfill script writing a copy of `data/`) so `best` exists, then screenshot Overview with All years and with 2026 selected, in two themes and both modes, and at 760 px.
Expected: rows and columns as the data says, clicking a cell opens its activity, the selected year highlighted, nothing clipped at 760 px (the table scrolls inside `.table-wrap`).

- [ ] **Step 6: Commit**

```bash
git add src test
git commit -m "Add a best times by year table to Overview"
```
