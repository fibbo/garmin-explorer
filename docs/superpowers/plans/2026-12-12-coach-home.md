# Coach as Home Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Merge the Activities and Coach tabs into one view: the list on the left, the coach on the right until an activity is opened.

**Architecture:** A small pure module `src/route.ts` turns the URL hash into a route and tells where closing an activity goes.
`App.svelte` applies the route to `app` state.
`ActivitiesView.svelte` shows the coach in its right pane when no activity is open; on phones CSS shows one of coach, list or activity.

**Tech Stack:** Svelte 5 runes, TypeScript, Vite, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-12-coach-home-design.md`

## Global Constraints

- Never use the em dash; use "-".
- Minimal comments, simple language.
- Files that `node --test` loads import with explicit `.ts` endings and must not import `.svelte.ts` files.
- `npm test`, `npm run check` (0 errors, 0 warnings) and `npx prettier --check .` stay clean after every task.
- Phones are `max-width: 760px`, as in the rest of the app.
- Commits are GPG-signed and end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

- Following the activity link inside the session dialog (a modal `<dialog>`) must leave no inert page or backdrop behind once the coach unmounts.
- Esc while the theme menu is open closes only the menu (it calls `preventDefault`), never the activity.
- Esc while the chart is zoomed resets the zoom first; only the next Esc closes the activity.
- A bad or unknown `#/a/<id>` shows the coach, not an empty pane.
- Overview "list this sport" links (`goToList`) must show the list on phones.

---

### Task 1: Routes and the merged tab

**Files:**

- Create: `src/route.ts`
- Test: `test/route.test.ts`
- Modify: `src/state.svelte.ts` (Tab type, `goToList`, new `returnTo`, new `closeActivity`)
- Modify: `src/App.svelte` (`route()`, keyboard guard, Esc)
- Modify: `src/Header.svelte` (two tabs)

**Interfaces:**

- Produces:
  - `type Route = { kind: "home" } | { kind: "list" } | { kind: "activity"; id: number } | { kind: "overview" }`
  - `parseRoute(hash: string): Route`
  - `canonicalHash(hash: string): string | null` - the hash to replace an old one with (`#/coach` gives `#/`), else `null`.
  - In `state.svelte.ts`: `type Tab = "coach" | "overview"`; `app.listOpen: boolean`; `app.returnTo: "#/" | "#/list"`; `closeActivity(): void`.

- [ ] **Step 1: Write the failing tests in `test/route.test.ts`**

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { canonicalHash, parseRoute } from "../src/route.ts";

test("the empty hash and #/ are home", () => {
  assert.deepEqual(parseRoute(""), { kind: "home" });
  assert.deepEqual(parseRoute("#/"), { kind: "home" });
});

test("#/coach is home and is replaced by #/", () => {
  assert.deepEqual(parseRoute("#/coach"), { kind: "home" });
  assert.equal(canonicalHash("#/coach"), "#/");
  assert.equal(canonicalHash("#/"), null);
});

test("#/list, #/overview and #/a/<id>", () => {
  assert.deepEqual(parseRoute("#/list"), { kind: "list" });
  assert.deepEqual(parseRoute("#/overview"), { kind: "overview" });
  assert.deepEqual(parseRoute("#/a/123"), { kind: "activity", id: 123 });
});

test("unknown hashes are home", () => {
  assert.deepEqual(parseRoute("#/a/abc"), { kind: "home" });
  assert.deepEqual(parseRoute("#/nope"), { kind: "home" });
});
```

- [ ] **Step 2: Run and watch it fail**

Run: `node --test test/route.test.ts`
Expected: FAIL, cannot find module `../src/route.ts`.

- [ ] **Step 3: Implement `src/route.ts`** with the two functions above. No imports.

- [ ] **Step 4: Run and watch it pass**

Run: `node --test test/route.test.ts`
Expected: 4 pass.

- [ ] **Step 5: Wire the routes**

- `state.svelte.ts`:
  - `Tab = "coach" | "overview"`, default `"coach"`.
  - Add `listOpen = $state(false)` (phones: the list replaces the coach) and `returnTo = $state<"#/" | "#/list">("#/")`.
  - `goToList` sets `location.hash = "#/list"`.
  - `closeActivity()` calls `location.replace(app.returnTo)`.
- `App.svelte` `route()`:
  - If `canonicalHash(location.hash)` is not null, `history.replaceState` to it first.
  - Then switch on `parseRoute(location.hash)`:
    - overview: `tab = "overview"`.
    - home: `tab = "coach"`, `detailOpen = false`, `listOpen = false`, `selectedId = null`, `returnTo = "#/"`.
    - list: the same but `listOpen = true`, `returnTo = "#/list"`.
    - activity: `tab = "coach"`, `listOpen = false`, `selectedId = id`, `detailOpen = app.byId.has(id)`.
  - Delete the "open the first activity on wide screens" lines.
- `App.svelte` `onKeyDown`: the guard checks `app.tab !== "coach"`. Esc resets the zoom if zoomed, else calls `closeActivity()` if `app.detailOpen`.
- `Header.svelte`: two tabs, "Coach" (`#/`, selected when `app.tab === "coach"`) then "Overview". Remove the activities branch of `openTab`. Update the phone comment that mentions three tabs.
- `ActivitiesView` gets `hidden={app.tab !== "coach"}`. `App.svelte` no longer renders `<Coach>` itself (Task 2 moves it into the pane).

- [ ] **Step 6: Verify and commit**

Run: `npm test && npm run check && npx prettier --check .`
Expected: all pass, 0 errors, 0 warnings.

```bash
git add src/route.ts test/route.test.ts src/state.svelte.ts src/App.svelte src/Header.svelte src/ActivitiesView.svelte
git commit -m "Merge the Activities and Coach tabs into one route set"
```

### Task 2: The coach in the right pane, and closing an activity

**Files:**

- Modify: `src/ActivitiesView.svelte`
- Modify: `src/coach/Coach.svelte`
- Modify: `src/detail/Detail.svelte`

**Interfaces:**

- Consumes: `app.detailOpen`, `closeActivity()` from Task 1.
- Produces: `ActivitiesView` takes `onChange: () => void` and passes it to `Coach`. `App.svelte` passes `load`.

- [ ] **Step 1: Pane content.** In `ActivitiesView`, the pane shows `<Detail>` when `app.detailOpen && activity`, else `<Coach {onChange} />`. Remove the "Select an activity" text.
- [ ] **Step 2: Coach root.** `Coach.svelte` root becomes `<div class="co">`, not `<main class="view">`, and drops its own `overflow-y`; the pane scrolls. Update its top comment.
- [ ] **Step 3: Scroll reset.** The pane scrolls to the top when `selectedId` or `detailOpen` changes.
- [ ] **Step 4: Close button.** In `Detail.svelte`, add an icon button `#close` titled "Close (Esc)" after the prev/next buttons, with a stroke X (`M6 6l12 12M18 6L6 18`), shown on wide screens only. The phone back button `#back` stays, is titled "Back", and calls `closeActivity()`. Delete the old `back()` function.
- [ ] **Step 5: Verify in the browser** at 1440x900 against `http://localhost:8000` (run `npm run build` first):
  - `#/` shows the list and the coach.
  - Clicking a list row shows the activity; X and Esc bring the coach back with the list scroll kept.
  - A "+" calendar link and the link in a session dialog open the activity, with no backdrop left.
  - `#/a/1` (unknown) shows the coach.
  - Zoom a chart, Esc resets the zoom, the next Esc closes.
  - Open the theme menu on an activity, Esc closes only the menu.
- [ ] **Step 6: Verify and commit**

Run: `npm test && npm run check && npx prettier --check .`
Expected: all pass.

```bash
git add src/ActivitiesView.svelte src/coach/Coach.svelte src/detail/Detail.svelte src/App.svelte
git commit -m "Show the coach next to the list until an activity is opened"
```

### Task 3: Phones

**Files:**

- Modify: `src/ActivitiesView.svelte` (phone CSS)
- Modify: `src/Header.svelte` (list button)

**Interfaces:**

- Consumes: `app.listOpen`, `app.detailOpen`, `#/list` from Task 1.

- [ ] **Step 1: Phone CSS.** `<main>` gets `class:list-open={app.listOpen}` beside `detail-open`. At 760 px and below: the sidebar shows only with `list-open`; the pane shows otherwise.
- [ ] **Step 2: List button.** In `Header.svelte`, add an icon button `#list-btn` before the sync button, visible only at 760 px and below and only when `app.tab === "coach"`. Title "Activities", `aria-pressed={app.listOpen}`, a stroke list icon in the header's SVG style (`M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01`). Click: `#/` when the list is open, else `#/list`.
- [ ] **Step 3: Verify in the browser** at 390x844:
  - `#/` shows the coach.
  - The list button shows the list; tapping a row opens the activity; Back returns to the list.
  - From the coach, a calendar "+" link opens the activity and Back returns to the coach.
  - Overview "list this sport" shows the list filtered.
- [ ] **Step 4: Verify and commit**

Run: `npm test && npm run check && npx prettier --check .`
Expected: all pass.

```bash
git add src/ActivitiesView.svelte src/Header.svelte
git commit -m "On phones, land on the coach and open the list from the header"
```

### Task 4: Coach layout next to the list

**Files:**

- Modify: `src/coach/Coach.svelte` and any coach card that looks cramped

- [ ] **Step 1: Screenshots** of `#/` at 1100x800, 1280x800 and 1440x900, light and dark, with the scratchpad `shoot.mjs`.
- [ ] **Step 2: Fix what is cramped.** Start by stacking `.co-top` when the viewport is 1180 px or narrower. Check that the calendar day cells, the health charts and the phase bar have no clipped text or overlaps.
- [ ] **Step 3: Screenshots again** at the same sizes. Expected: nothing clipped, overlapping or misaligned.
- [ ] **Step 4: Verify and commit**

Run: `npm test && npm run check && npx prettier --check . && npm run build`
Expected: all pass.

```bash
git add src/coach
git commit -m "Fit the coach next to the activity list"
```
