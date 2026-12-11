# Themes and Activity Icons Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Three selectable color themes (Periwinkle, Coral, Cobalt), each in light and dark, with gradient sport badges and one Material Symbols icon per activity type.

**Architecture:** Colors become named CSS variables in a new `src/themes.css`: one base block per mode and one block per theme × mode, selected by `data-palette` and `data-mode` on `<html>`.
`src/theme.svelte.ts` owns the choice, and a pure `src/theme-core.ts` resolves it so the same logic is unit-tested and mirrored by an inline no-flash script in `index.html`.
Icons are copied SVG paths in `src/icons.ts`, picked per activity type by `activityIcon()` in `src/sports.ts`.

**Tech Stack:** Svelte 5, TypeScript, Vite, plain CSS, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-11-themes-and-icons-design.md` (read it first: it holds every color value and the full type-to-icon table).

## Global Constraints

- Theme ids: `periwinkle` (default), `coral`, `cobalt`. Modes: `auto` (default), `light`, `dark`.
- Storage keys via `src/storage.ts`: `gx.palette` (new), `gx.theme` (existing, keeps holding the mode). Values are JSON strings, e.g. `"coral"`.
- Every color that charts, the map, health charts or the phase bar read with `cssVar()` must be 6-digit hex (`withAlpha()` in `src/detail/charts.ts` only handles that).
- No numbered color slots remain: no `--s1`..`--s8`, `--s-other`, `--z1`..`--z5` anywhere in `src/`.
- Material Symbols: Rounded, weight 400, filled, view box `0 -960 960 960`. Copied, not an npm dependency. Apache-2.0 license text ships next to them.
- Never use the em dash in any text or comment. Keep comments minimal.
- Run `npx prettier --write` on touched files before each commit; commits are GPG-signed (never `--no-gpg-sign`).
- Each commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

- A stored palette or mode that is unknown (old value, hand-edited) or storage that throws: the app shows Periwinkle / Auto, and the inline script and `theme.svelte.ts` agree. Tested in Task 1.
- The system switches light/dark while Auto is on and an activity with charts and a map is open: charts, map track and markers recolor without a reload. Checked in Task 2 Step 6.
- Garmin types with a version suffix (`tennis_v2`, `kayaking_v2`, `transition_v2`): get their own icon, not the group's. Tested in Task 4.
- A type in the "other" group that has no icon of its own (e.g. `golf`): gets `exercise`, never a broken or empty badge. Tested in Task 4.
- Clicking a theme row inside the picker must not close it; clicking outside or Esc must, and focus returns to the header button. Checked in Task 5.

---

### Task 1: Theme state, attributes and no-flash script

**Files:**

- Create: `src/theme-core.ts`
- Modify: `src/theme.svelte.ts`, `index.html`
- Test: `test/theme.test.ts`

**Interfaces:**

- Produces in `src/theme-core.ts`:
  - `type Palette = "periwinkle" | "coral" | "cobalt"`, `const PALETTES: Palette[]` (in that order), `const PALETTE_NAMES: Record<Palette, string>` ("Periwinkle", "Coral", "Cobalt").
  - `type ThemeMode = "auto" | "light" | "dark"`, `const MODES: ThemeMode[]`.
  - `resolveTheme(storedPalette: unknown, storedMode: unknown, systemDark: boolean): { palette: Palette; mode: ThemeMode; resolved: "light" | "dark" }` - unknown values fall back to `periwinkle` / `auto`.
- Produces in `src/theme.svelte.ts`: `theme` state `{ palette: Palette; mode: ThemeMode; systemChanges: number }`, `setPalette(p: Palette)`, `setMode(m: ThemeMode)`, `watchTheme()` (now also reads `theme.palette`). `nextTheme` is removed (Task 5 replaces its only caller; until then Header keeps working by calling `setMode` with the next mode).
- Sets on `document.documentElement`: `data-palette` and `data-mode` (resolved, always present).

- [ ] **Step 1: Write the failing tests in `test/theme.test.ts`**

```ts
test("resolveTheme defaults unknown values", () => {
  assert.deepEqual(resolveTheme(null, null, false), {
    palette: "periwinkle",
    mode: "auto",
    resolved: "light",
  });
  assert.deepEqual(resolveTheme("teal", 42, true), {
    palette: "periwinkle",
    mode: "auto",
    resolved: "dark",
  });
});
test("resolveTheme keeps valid values and resolves auto", () => {
  assert.deepEqual(resolveTheme("coral", "dark", false), {
    palette: "coral",
    mode: "dark",
    resolved: "dark",
  });
  assert.deepEqual(resolveTheme("cobalt", "light", true), {
    palette: "cobalt",
    mode: "light",
    resolved: "light",
  });
  assert.equal(resolveTheme("cobalt", "auto", true).resolved, "dark");
});
test("index.html inline script matches resolveTheme", () => {
  // Read index.html, extract the inline <script> (the one without src), and run it with
  // node:vm for every combination of stored palette (missing, "coral", "cobalt", "bogus"),
  // stored mode (missing, "light", "dark", "auto", "bogus"), systemDark (true/false),
  // plus one run where localStorage.getItem throws.
  // Fake: localStorage.getItem(k) returning JSON.stringify(value) for "gx.palette"/"gx.theme",
  // matchMedia(q) => ({ matches: systemDark }), document.documentElement with setAttribute recording calls.
  // Assert data-palette and data-mode equal resolveTheme(...).palette / .resolved.
});
```

- [ ] **Step 2: Run `npm test` - expect failure: cannot find `../src/theme-core.ts`.**

- [ ] **Step 3: Implement `src/theme-core.ts` as specified in Interfaces.**

- [ ] **Step 4: Add the inline script to `index.html`** as a plain `<script>` in `<head>` before the module script.
      It reads `gx.palette` and `gx.theme` with `JSON.parse`, inside `try`, applies the same fallback rules as `resolveTheme`, and sets `data-palette` and `data-mode`.
      It cannot import, so it repeats the three palette ids; the test from Step 1 is what keeps them in sync.

- [ ] **Step 5: Rewrite `src/theme.svelte.ts`** on top of `resolveTheme`: state as in Interfaces, `apply()` sets both attributes, `setPalette`/`setMode` save and apply, the `matchMedia` change listener re-applies and bumps `systemChanges`.
      Update `src/Header.svelte` to call `setMode(MODES[(MODES.indexOf(theme.mode) + 1) % MODES.length])` so it builds.

- [ ] **Step 6: Run `npm test` and `npm run check` - expect all pass.**

- [ ] **Step 7: Commit** `src/theme-core.ts src/theme.svelte.ts src/Header.svelte index.html test/theme.test.ts` with message "Add theme palette state and apply it before the first paint".

### Task 2: Named color tokens and the three themes

**Files:**

- Create: `src/themes.css`
- Modify: `src/app.css` (drop all color blocks and the two `.leaflet-tile` dark rules), `src/main.ts` (import `./themes.css` before `./app.css`), `src/sports.ts`, `src/detail/series.ts`, `src/detail/map.ts`, `src/detail/Zones.svelte`, `src/coach/HealthPanel.svelte`, `src/coach/PhaseBar.svelte`, `src/coach/Calendar.svelte`, `src/coach/GoalsCard.svelte`, `src/coach/ChangeNote.svelte`, `src/SyncPanel.svelte`
- Test: `test/themes-css.test.ts`

**Interfaces:**

- Consumes: `data-palette`, `data-mode` attributes from Task 1.
- Produces CSS variables (names exactly): base `--bg --surface --surface-2 --surface-3 --border --text --text-2 --muted --shadow --radius`; shared `--ok --bad --unknown`; per theme `--accent --sport-run --sport-bike --sport-swim --sport-hike --sport-strength --sport-other --hr --pace --elevation --cadence --power --temperature --map-highlight --brand-top --brand-bottom`; derived `--accent-soft --select --zone-1 --zone-2 --zone-3 --zone-4 --zone-5`.
- `Sport.colorVar` in `src/sports.ts` becomes `--sport-<key>` (`--sport-strength` for `strength`).

- [ ] **Step 1: Write the failing tests in `test/themes-css.test.ts`**

```ts
test("every theme and mode defines every per-theme token as 6-digit hex", () => {
  // Parse src/themes.css: for each of the 6 blocks selected by
  // [data-palette="X"][data-mode="Y"], collect "--name: value" pairs.
  // For every name in PER_THEME_TOKENS (list from Interfaces), assert present and /^#[0-9a-f]{6}$/i.
});
test("both base blocks define every base and shared token", () => {
  /* same, for [data-mode="light"|"dark"] */
});
test("zone ramp is 6-digit hex in all 6 combinations", () => {
  /* --zone-1..5 */
});
test("muted text keeps 4.5:1 contrast on bg and surface in both modes", () => {
  // WCAG relative luminance; assert contrast(--muted, --bg) >= 4.5 and contrast(--muted, --surface) >= 4.5.
});
test("no numbered color slots remain in src", () => {
  // Walk src/ (.ts, .svelte, .css); assert no match for /--(s\d|s-other|z\d)\b/.
});
```

- [ ] **Step 2: Run `npm test` - expect the new tests to fail (no `src/themes.css`).**

- [ ] **Step 3: Write `src/themes.css`** with the values from the spec's tables.
      Base blocks: `:root[data-mode="light"]` and `:root[data-mode="dark"]`, each also setting `color-scheme`; `--shadow` and `--radius` as in today's `app.css`.
      Six theme blocks: `:root[data-palette="periwinkle"][data-mode="dark"]` etc.
      `--brand-top`/`--brand-bottom`: Periwinkle and Coral take a lighter and a deeper stop of the accent and of the coral run color; Cobalt is `#3a5ad8` / `#7a3f9e`.
      Zones: a 5-step light-to-deep ramp of each theme's accent, written out as hex per block.
      `--accent-soft`/`--select`: accent at about 15% / 10% alpha via `color-mix` in one shared rule (not read by `cssVar`).
      Move the Leaflet tile filter here under `:root[data-mode="dark"] .leaflet-tile`.

- [ ] **Step 4: Replace every slot use** with its named token:
- `series.ts`: hr `--hr`, pace and speed `--pace`, alt `--elevation`, cad `--cadence`, power `--power`, temp `--temperature`.
- `HealthPanel.svelte`: Resting HR `--hr`, HRV `--cadence`, Sleep `--pace`, Training load `--power`; `.c.good` `--ok`, `.c.bad` `--bad`.
- `PhaseBar.svelte`: `COLORS = ["--sport-bike", "--sport-swim", "--sport-strength", "--sport-run", "--sport-hike", "--sport-other"]`.
- `map.ts`: highlight `--map-highlight`, start `--ok`, finish `--bad`.
- `Zones.svelte`: `var(--zone-N)`, zone 0 `var(--unknown)`.
- `Calendar.svelte` `.ok`/`.miss`, `GoalsCard`, `ChangeNote`, `SyncPanel` error text: `--ok`/`--bad`.

- [ ] **Step 5: Run `npm test`, `npm run check`, `npm run build` - expect all pass.**

- [ ] **Step 6: Check in the browser** (server on <http://localhost:8000>, rebuild with `npm run build`).
      For each of the 6 combinations (set attributes from the devtools console or `localStorage` + reload): Activities with an open run that has a map, Overview, Coach.
      Expect: no default-blue leftovers, heart rate and pace clearly apart, elevation and power clearly apart, sport bars distinguishable.
      With mode Auto, switch macOS appearance while an activity is open: charts, map track and markers recolor without reload.
      Take one screenshot per combination of the activity view and compare with `.superpowers/brainstorm/68950-1797013116/content/themes-v2.html`.

- [ ] **Step 7: Commit** with message "Replace numbered color slots with named tokens and add three themes".

### Task 3: Gradient badges and logo badge

**Files:**

- Modify: `src/SportBadge.svelte`, `src/app.css` (`.badge`), `src/Header.svelte` (brand), `index.html` (favicon color)

**Interfaces:**

- Consumes: `--sport-<key>`, `--brand-top`, `--brand-bottom` from Task 2.
- `SportBadge` sets `--c: var(--sport-<key>)` on the badge; `.badge` paints the gradient from `--c`, unless `--badge-top`/`--badge-bottom` are set (the per-theme override hook from the spec: a theme block sets `--sport-<key>-badge-top/-bottom`, and `SportBadge` passes them through as `--badge-top`/`--badge-bottom` with `--c`-based fallbacks).

- [ ] **Step 1: Implement the badge gradient in `.badge`:** `linear-gradient(145deg, top, bottom)` with top = `color-mix(in oklab, var(--c), white 25%)`, bottom = `color-mix(in oklab, var(--c), black 18%)` in dark mode and `var(--c)` in light mode; inset top highlight `inset 0 1px 0 #ffffff30`.
      Icon: white, with `filter: drop-shadow(0 0.5px 1px #0000004d)` on the svg (tune so it reads as an edge on deep badges).

- [ ] **Step 2: Header brand:** wrap the existing glyph in a 22 px rounded-square badge filled with `linear-gradient(160deg, var(--brand-top), var(--brand-bottom))`, glyph white. Favicon stroke color becomes `#5560e8`.

- [ ] **Step 3: Run `npm run check` and `npm run build` - expect pass.**

- [ ] **Step 4: Check by eye in all 6 combinations**, sidebar list (26-32 px badges) and the detail header: every white icon is readable, gold/amber/cyan/mint included.
      Where a computed gradient looks off, add `--sport-<key>-badge-top/-bottom` to that theme block in `src/themes.css`.

- [ ] **Step 5: Commit** with message "Draw sport badges and the logo as soft gradients".

### Task 4: Material Symbols icons per activity type

**Files:**

- Create: `src/icons.ts`, `src/icons/LICENSE-material-symbols.txt`
- Modify: `src/sports.ts` (remove `ICON_PATHS`, add `activityIcon`), `src/SportBadge.svelte`, `src/Sidebar.svelte:156`, `src/detail/Detail.svelte:60`, `src/overview/Records.svelte:15`, `README.md` (credits list)
- Test: `test/icons.test.ts`

**Interfaces:**

- Produces in `src/icons.ts`: `type IconKey = "directions_run" | "treadmill" | "directions_bike" | "pedal_bike" | "electric_bike" | "pool" | "waves" | "hiking" | "directions_walk" | "fitness_center" | "climbing" | "self_improvement" | "sports_tennis" | "badminton" | "downhill_skiing" | "kayaking" | "sports" | "exercise"` and `const ICONS: Record<IconKey, string>` (inner SVG markup on the `0 -960 960 960` grid, filled).
- Produces in `src/sports.ts`: `activityIcon(type: string | null | undefined, sport: SportKey): IconKey`.
- `SportBadge` props: `{ sport: SportKey; type?: string }`. Activities pass `type={a.type}`; `SessionDetail.svelte` passes only `sport`.

- [ ] **Step 1: Write the failing tests in `test/icons.test.ts`**

```ts
test("types map to their own icon", () => {
  assert.equal(activityIcon("treadmill_running", "run"), "treadmill");
  assert.equal(activityIcon("trail_running", "run"), "directions_run");
  assert.equal(activityIcon("indoor_cycling", "bike"), "pedal_bike");
  assert.equal(activityIcon("open_water_swimming", "swim"), "waves");
  assert.equal(activityIcon("bouldering", "strength"), "climbing");
  assert.equal(activityIcon("breathwork", "strength"), "self_improvement");
  assert.equal(activityIcon("resort_skiing", "other"), "downhill_skiing");
});
test("version suffixes are ignored", () => {
  assert.equal(activityIcon("tennis_v2", "other"), "sports_tennis");
  assert.equal(activityIcon("kayaking_v2", "other"), "kayaking");
  assert.equal(activityIcon("transition_v2", "other"), "sports");
});
test("unknown types fall back to the group icon", () => {
  assert.equal(activityIcon("golf", "other"), "exercise");
  assert.equal(activityIcon("something_new", "run"), "directions_run");
  assert.equal(activityIcon(undefined, "swim"), "pool");
});
test("every icon key has markup", () => {
  for (const [key, svg] of Object.entries(ICONS))
    assert.match(svg, /<path /, key);
});
```

- [ ] **Step 2: Run `npm test` - expect failure (no `src/icons.ts`).**

- [ ] **Step 3: Extract the 16 Material icons.**
      In the scratchpad: `npm pack @material-symbols/svg-400` and untar; read `package/rounded/<name>-fill.svg` for each Material key in `IconKey`, keep the inner `<path>` elements, and write them into `ICONS` with a one-line source note at the top of `src/icons.ts`.
      Copy `package/LICENSE` to `src/icons/LICENSE-material-symbols.txt`.

- [ ] **Step 4: Draw `climbing` and `treadmill`** on the same `0 -960 960 960` grid, filled, rounded joins, visual weight matching `directions_run` and `fitness_center` (compare side by side at 16 px and 21 px).
      Climbing: a figure on a wall reaching for a hold, or a single hold shape. Treadmill: a running figure on an inclined belt with a handrail.

- [ ] **Step 5: Implement `activityIcon`** with the spec's type table, after stripping `/_v\d+$/`; group fallbacks run `directions_run`, bike `directions_bike`, swim `pool`, hike `hiking`, strength `fitness_center`, other `exercise`.
      Remove `ICON_PATHS`.
      `SportBadge` renders `<svg viewBox="0 -960 960 960" fill="currentColor">{@html ICONS[activityIcon(type, sport)]}</svg>`; pass `type` at the three activity call sites.

- [ ] **Step 6: README:** add to the credits list: "Activity icons from [Material Symbols](https://github.com/google/material-design-icons) by Google (Apache-2.0)".

- [ ] **Step 7: Run `npm test`, `npm run check`, `npm run build` - expect pass. Check the sidebar by eye: treadmill, tennis, bouldering, open water and ski activities show their icons.**

- [ ] **Step 8: Commit** with message "Show a Material Symbols icon per activity type".

### Task 5: Theme picker menu

**Files:**

- Create: `src/ThemeMenu.svelte`
- Modify: `src/Header.svelte`

**Interfaces:**

- Consumes: `theme`, `setPalette`, `setMode` from Task 1; `PALETTES`, `PALETTE_NAMES`, `MODES` from `src/theme-core.ts`.
- `ThemeMenu` props: `{ onClose: () => void; anchor: HTMLElement }`.

- [ ] **Step 1: Build `ThemeMenu.svelte`** as in the mockup (`themes-v2.html`, "The picker"):
      a "Theme" label, three rows with `role="radiogroup"` / `role="radio"` + `aria-checked`, each with five swatches (run, bike, swim, hike, strength) drawn as small gradient squares.
      Swatches must show each theme's colors, not the active one's: put `data-palette="<id>"` on each row's swatch container and add matching selectors in `src/themes.css` (e.g. `[data-palette="coral"]` alongside `:root[data-palette="coral"]`, combined with the current `data-mode` on `:root`), so the sport variables resolve per row.
      Below a divider, the `.seg` control Auto | Light | Dark with `aria-pressed`.
      Choosing applies at once and keeps the menu open.
      Esc, a click outside the menu and the button, or the button closes it and returns focus to the button.
      Arrow keys move within the radio group; Tab moves to the mode control.

- [ ] **Step 2: Header:** the theme button toggles the menu (`aria-haspopup="menu"`, `aria-expanded`), keeps showing the current mode's icon, and its title becomes "Theme and mode".
      Remove the cycling call added in Task 1.

- [ ] **Step 3: Run `npm run check` and `npm run build` - expect pass.**

- [ ] **Step 4: Check in the browser:** open the menu, click through all themes and modes (the menu stays open, colors change live, charts and map recolor), reload (choice kept), press Esc (closes, focus on button), click inside a row (stays open), click outside (closes).
      Check the menu in all 6 combinations for alignment, spacing and that it does not overflow the window at 760 px wide.

- [ ] **Step 5: Commit** with message "Add a theme and mode picker to the header".

### Task 6: Final pass

**Files:** any touched above, plus whatever the pass finds.

- [ ] **Step 1: Run `npm test`, `npm run check`, `npm run build`, `npx prettier --check .` - expect all clean.**

- [ ] **Step 2: Walk the whole app in all 6 combinations** at desktop width and at 760 px: Activities (list, detail with map, charts, laps, zones), Overview (bars, records), Coach (calendar, phase bar, health charts, session detail, goals edit), Sync panel.
      Fix anything that looks off, including things not caused by this change.

- [ ] **Step 3: Commit** fixes with message "Polish themes across all views".
