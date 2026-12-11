# Themes and activity icons

## Intent

Philipp wants Garmin Explorer to look more individual.
Today it uses a standard dashboard palette (blue, orange, green, amber, pink, green, purple, red) and six simple hand-drawn line icons, one per sport group.
He likes the look of the Rex website (<https://www.superlogical.com/rex>): a neutral, slightly green-tinted base, bright warm-to-cool accents (coral, orange, magenta, lilac, periwinkle, mint), a cobalt-to-plum backdrop, and small rounded-square app icons with soft gradients and white glyphs.

He also wants the user to choose between three themes, each with a light and a dark version.
And he wants icons that show the actual activity, not just its group: his "Other" group holds tennis, skiing, badminton, kayaking and multisport, all shown as a clock today, and his gym group holds strength, climbing and yoga, all shown as a dumbbell.

The mockups he approved are in `.superpowers/brainstorm/68950-1797013116/content/` (git-ignored): `themes-v2.html` for the colors and the picker, `icons-v2.html` (set C) for the icons.

## Goals

- Three themes, **Periwinkle** (default), **Coral** and **Cobalt**, each with a light and a dark version.
- A picker in the header to choose the theme and the mode (Auto, Light, Dark).
  The choice is remembered.
- Every sport badge is a soft two-color gradient with a white icon, in all themes.
- One icon per activity type, from Material Symbols (Rounded, filled), plus two custom icons.
  The badge color still shows the sport group.
- The "Other" group gets a real color in each theme instead of gray.

## Non-goals

- No new sport groups.
  Tennis, skiing, badminton, kayaking and multisport stay in "Other".
- No user-defined colors and no more than three themes.
- No layout changes, apart from the picker menu and the logo mark.
- No dark map style.
  The inverted OpenStreetMap tiles looked muddy, so dark mode shows the normal light map, a little dimmed (decided 2026-12-11).
  The track and highlight use the light-mode colors (`--map-track`, `--map-highlight`) in both modes.

## Anti-goals

These would make it a failure even if it technically works:

- The page shows the wrong theme for a moment while it loads.
- Two colors that appear in the same view are hard to tell apart: heart rate vs pace, elevation vs power, or any two sports in the Overview bars and the sidebar chips.
- A white icon is hard to read on its badge, in any theme or mode.
- The app looks like a template again: falling back to the standard dashboard palette anywhere.

## Constraints

- Svelte 5 + Vite, plain CSS variables in `src/app.css`, no CSS framework.
- Chart colors are read with `cssVar()` and passed through `withAlpha()` (`src/detail/charts.ts`), which only works with 6-digit hex.
  Every color that charts, the map or the phase bar read must stay a 6-digit hex value.
- The charts and map re-read colors through `watchTheme()` (`src/theme.svelte.ts`).
  Changing the theme must trigger that, just like changing the mode does today.
- Settings are stored with `load`/`save` in `src/storage.ts` (`localStorage`, prefix `gx.`).
- Material Symbols are Apache-2.0.
  When the repo is shared (it is on GitHub), the license text and the credit to Google must go with the icons.

## Approaches

1. **Named colors, one CSS block per theme and mode (picked).**
   Replace the numbered slots `--s1`..`--s8` with names for what each color is for (`--sport-run`, `--hr`, `--ok`, ...).
   Write six blocks, 3 themes × light/dark.
   The app sets two attributes on `<html>`: the theme and the resolved mode.
   This removes today's duplicated dark block and makes rules like "Coral's heart rate is gold" explicit.
2. **Keep the numbered slots and add theme values.**
   Smallest change, but the new needs (badge gradients, an "Other" color, heart rate apart from running) don't fit eight shared slots, and the hidden coupling between uses (running = pace = sleep, heart rate = error text) gets worse.
3. **Themes defined in TypeScript and applied from code.**
   One source for colors and picker swatches, but colors only exist once the script has run, and CSS can no longer show them on its own.

Philipp picked option 1.

## Design

### How a theme is applied

- `<html>` carries `data-palette="periwinkle|coral|cobalt"` and `data-mode="light|dark"`.
  `data-mode` is always the resolved mode: with Auto, it follows `prefers-color-scheme` and changes when the system changes.
- `src/theme.svelte.ts` holds `palette` and `mode` (Auto/Light/Dark), saves both (`gx.palette`, `gx.theme` as today), sets both attributes, and bumps what `watchTheme()` watches on every change of palette, mode or system scheme.
- No flash of the wrong theme: a small inline script in `index.html` sets both attributes from `localStorage` before the first paint, with the same defaults and the same Auto logic.
  It must fall back to Periwinkle and Auto when storage is blocked or holds an unknown value.
- `color-scheme` follows `data-mode`, and the Leaflet tile filter applies under `data-mode="dark"`.

### Color tokens

The base (backgrounds, text, borders) is the same in all three themes and only depends on the mode.
It moves to the Rex website's base.

| Token         | Dark      | Light     |
| ------------- | --------- | --------- |
| `--bg`        | `#10120f` | `#f5f5f4` |
| `--surface`   | `#191b17` | `#fcfcfb` |
| `--surface-2` | `#20231e` | `#efefed` |
| `--surface-3` | `#252924` | `#e8e8e5` |
| `--border`    | `#2b2f29` | `#e0e1dc` |
| `--text`      | `#ececea` | `#181d16` |
| `--text-2`    | `#b9beb5` | `#4c5248` |
| `--muted`     | `#868d82` | `#6f756b` |

`--muted` must keep at least 4.5:1 contrast on `--bg` and `--surface`; adjust the value if it doesn't.

Shared by all themes:

| Token       | Dark      | Light     | Used for                                                 |
| ----------- | --------- | --------- | -------------------------------------------------------- |
| `--ok`      | `#3dd68c` | `#17985c` | done sessions, good trends, map start                    |
| `--bad`     | `#ff6369` | `#e0383e` | errors, missed sessions, bad trends, map finish          |
| `--unknown` | `#737b6f` | `#8a8f86` | zone 0, activity types without a group (was `--s-other`) |

Per theme, dark / light:

| Token                  | Periwinkle            | Coral                 | Cobalt                |
| ---------------------- | --------------------- | --------------------- | --------------------- |
| `--accent`             | `#8f9fff` / `#5560e8` | `#c989fe` / `#9147e0` | `#7b93ff` / `#3355e0` |
| `--sport-run`          | `#8f9fff` / `#5560e8` | `#ff6e81` / `#e3405a` | `#7b93ff` / `#3355e0` |
| `--sport-bike`         | `#ff8b5d` / `#e2601f` | `#ffc46b` / `#c98a0c` | `#e070d6` / `#a8379a` |
| `--sport-swim`         | `#5fc4f0` / `#1d8fc4` | `#8f9fff` / `#5560e8` | `#5fd0e6` / `#0e8fae` |
| `--sport-hike`         | `#3dd68c` / `#17985c` | `#3dd68c` / `#17985c` | `#4fd39a` / `#16864f` |
| `--sport-strength`     | `#ff71d6` / `#d23aa6` | `#c989fe` / `#9147e0` | `#f5b94a` / `#c27f0a` |
| `--sport-other`        | `#ffc46b` / `#c98a0c` | `#5fc4f0` / `#1d8fc4` | `#ff7a90` / `#d93a63` |
| `--hr`                 | `#ff6e81` / `#e3405a` | `#ffc46b` / `#c98a0c` | `#ff6e81` / `#e3405a` |
| `--pace` (also speed)  | `#8f9fff` / `#5560e8` | `#ff6e81` / `#e3405a` | `#7b93ff` / `#3355e0` |
| `--elevation`          | `#4fd1c5` / `#0f9a8c` | `#4fd1c5` / `#0f9a8c` | `#8fe3d0` / `#0f9a8c` |
| `--cadence`            | `#c989fe` / `#9147e0` | `#8f9fff` / `#5560e8` | `#e070d6` / `#a8379a` |
| `--power`              | `#ffc46b` / `#c98a0c` | `#c989fe` / `#9147e0` | `#f5b94a` / `#c27f0a` |
| `--temperature`        | `#ff8b5d` / `#e2601f` | `#5fc4f0` / `#1d8fc4` | `#5fd0e6` / `#0e8fae` |
| `--map-highlight`      | `#ff8b5d` / `#e2601f` | `#ffc46b` / `#c98a0c` | `#f5b94a` / `#c27f0a` |
| `--brand` (logo badge) | accent gradient       | coral gradient        | `#3a5ad8` → `#7a3f9e` |

The sport, accent, chart and status values above come from the approved mockups.
The cadence, power, temperature and "Other" values are new; they follow the same families and were picked so that colors shown together stay apart (see Anti-goals).
The builder may tune any of them for contrast or separation, and must keep the families.

Derived tokens, defined once in shared CSS from the ones above:

- `--accent-soft` and `--select`: the accent at about 15% and 10% alpha, as today.
- Coral's running coral is almost the same as `--bad`, and in Periwinkle and Coral hiking mint equals `--ok`.
  In the Coach calendar a run day's colored left edge can sit next to a red ✗, and a hike day's edge next to a green ✓.
  This is accepted (my call): the edge and the ✓/✗ mark are different shapes in different places, so `--ok` and `--bad` stay shared across themes.
- `--zone-1`..`--zone-5`: a light-to-deep ramp of the accent, as the blue ramp is today.
  They must be 6-digit hex if anything passes them to `withAlpha()`.
- Health charts: resting HR = `--hr`, HRV = `--cadence`, sleep = `--pace`, training load = `--power`.
- Phase bar: cycles through the theme's sport colors in the order bike, swim, strength, run, hike, other.
- Map: track = `--accent`, highlighted stretch = `--map-highlight`, start = `--ok`, finish = `--bad`.

### Badges

- Each badge is a gradient from a lighter top-left to a deeper bottom-right of its sport color, with a soft inner highlight on the top edge, as in the mockup.
- The gradient is computed from the sport color (`color-mix` in oklab: roughly 25% white for the top, 15-20% black for the bottom in dark mode; in light mode the sport color is already deep and only the top is lightened).
  A theme may override one badge's stops with `--sport-<key>-badge-top` / `-bottom` where the computed one looks off.
- The white icon gets a very soft dark drop shadow (as iOS does for white glyphs on bright icons), so it stays readable on the bright badges without darkening them.
  Gold, amber, cyan and mint badges measure only 2.2-2.8:1 for plain white, and Philipp chose to keep their bright look over darkening them to 3:1.
  The shadow should be barely visible on the deep badges: an edge, not a visible shadow.
- Every badge is checked by eye in all six theme and mode combinations, at sidebar size and at detail-header size.
- Chart lines, bars, dots and chips stay flat in the bright sport color.

### Logo

The brand mark in the header becomes a small rounded-square badge with the existing line glyph in white, filled with `--brand`.
The favicon uses the Periwinkle accent; it doesn't follow the theme.

### Picker

- The theme button in the header opens a small menu instead of cycling the mode.
- The menu has two independent parts:
  - **Theme**: three rows (Periwinkle, Coral, Cobalt) as a radio group; each row shows the theme's five main sport colors as small swatches in the current mode.
  - **Mode**: a segmented control Auto | Light | Dark, using the existing `.seg` style.
- Choosing applies at once; the menu stays open so the user can compare.
  Esc, a click outside, or the button closes it.
- Keyboard: the button opens the menu and moves focus into it; arrow keys move within each group; focus returns to the button on close.
- The button's icon stays the current mode's icon, as today.

### Icons

- Icons come from Material Symbols Rounded, weight 400, filled (`@material-symbols/svg-400`, `rounded/*-fill.svg`), on their `0 -960 960 960` view box.
- Only the icons used are copied into `src/icons.ts` (no npm dependency).
  The file starts with a one-line note on where they come from, and the license text goes next to it as `src/icons/LICENSE-material-symbols.txt` (or a layout the builder prefers that keeps license and icons together).
- Two custom icons, drawn by us in the same style (filled, rounded, same visual weight, same grid): **climbing** (a climbing hold or a climber on a wall) and **treadmill**.
  They are our own work and need no credit.
- The README credits list gets: Activity icons from Material Symbols by Google (Apache-2.0).
- The old hand-drawn `ICON_PATHS` are removed.

Activity type to icon (types are matched after stripping a `_v<N>` suffix, as `activityTypeLabel` does):

| Types                                                                              | Icon               |
| ---------------------------------------------------------------------------------- | ------------------ |
| running, street_running, track_running, trail_running, virtual_run, indoor_running | `directions_run`   |
| treadmill_running                                                                  | custom treadmill   |
| cycling, road_biking, gravel_cycling, cyclocross, mountain_biking, bmx             | `directions_bike`  |
| indoor_cycling, virtual_ride                                                       | `pedal_bike`       |
| e_bike_fitness                                                                     | `electric_bike`    |
| lap_swimming, swimming                                                             | `pool`             |
| open_water_swimming                                                                | `waves`            |
| hiking, mountaineering                                                             | `hiking`           |
| walking, casual_walking, speed_walking                                             | `directions_walk`  |
| strength_training, hiit, cardio_training, fitness_equipment                        | `fitness_center`   |
| indoor_climbing, bouldering                                                        | custom climbing    |
| yoga, pilates, breathwork                                                          | `self_improvement` |
| tennis                                                                             | `sports_tennis`    |
| badminton                                                                          | `badminton`        |
| resort_skiing                                                                      | `downhill_skiing`  |
| kayaking                                                                           | `kayaking`         |
| multi_sport, transition                                                            | `sports`           |

Any other type uses its group's icon: run `directions_run`, bike `directions_bike`, swim `pool`, hike `hiking`, strength `fitness_center`, other `exercise`.

- `SportBadge` takes the sport and, when known, the activity type.
  Activities pass both; planned sessions in the Coach tab only have a sport and get the group icon.

## Left to the builder

- Exact token names beyond the ones listed, and how the CSS is split (one file or a `themes.css`).
- The zone ramp values, the badge gradient mix amounts, and any tuning of the new colors, within the rules above.
- The drawing of the two custom icons.
- Tests.
  Worth having: the type-to-icon mapping, and a check that every theme × mode block defines every token the app reads.
- Where the inline no-flash script lives and how it shares defaults with `theme.svelte.ts`.
