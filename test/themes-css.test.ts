import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const SRC = new URL("../src/", import.meta.url).pathname;
const PALETTES = ["periwinkle", "coral", "cobalt"];
const MODES = ["light", "dark"];
const PER_THEME = [
  "--accent",
  "--sport-run",
  "--sport-bike",
  "--sport-swim",
  "--sport-hike",
  "--sport-strength",
  "--sport-other",
  "--hr",
  "--pace",
  "--elevation",
  "--cadence",
  "--power",
  "--temperature",
  "--map-track",
  "--map-highlight",
  "--brand-top",
  "--brand-bottom",
  "--zone-1",
  "--zone-2",
  "--zone-3",
  "--zone-4",
  "--zone-5",
];
const BASE = [
  "--bg",
  "--surface",
  "--surface-2",
  "--surface-3",
  "--border",
  "--text",
  "--text-2",
  "--muted",
  "--ok",
  "--bad",
  "--unknown",
];
const HEX = /^#[0-9a-f]{6}$/i;

/** The custom properties of every rule whose selector list contains `selector` */
function block(selector: string) {
  const css = readFileSync(join(SRC, "themes.css"), "utf8").replace(
    /\/\*[\s\S]*?\*\//g,
    "",
  );
  const vars: Record<string, string> = {};
  for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!selectors.split(",").some((s) => s.trim() === selector)) continue;
    for (const [, name, value] of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g))
      vars[name] = value.trim();
  }
  return vars;
}

test("every theme and mode defines every per-theme color as 6-digit hex", () => {
  for (const palette of PALETTES)
    for (const mode of MODES) {
      const vars = block(
        `:root[data-mode="${mode}"][data-palette="${palette}"]`,
      );
      for (const name of PER_THEME)
        assert.match(vars[name] ?? "", HEX, `${palette} ${mode} ${name}`);
    }
});

test("both modes define every base color as 6-digit hex", () => {
  for (const mode of MODES) {
    const vars = block(`:root[data-mode="${mode}"]`);
    for (const name of BASE)
      assert.match(vars[name] ?? "", HEX, `${mode} ${name}`);
  }
});

test("the map uses the light-mode track colors in both modes, since the map is always light", () => {
  for (const palette of PALETTES) {
    const light = block(`:root[data-mode="light"][data-palette="${palette}"]`);
    const dark = block(`:root[data-mode="dark"][data-palette="${palette}"]`);
    assert.equal(light["--map-track"], light["--accent"], palette);
    for (const name of ["--map-track", "--map-highlight"])
      assert.equal(dark[name], light[name], `${palette} ${name}`);
  }
});

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test("muted text keeps 4.5:1 contrast on the background and surfaces", () => {
  for (const mode of MODES) {
    const vars = block(`:root[data-mode="${mode}"]`);
    for (const bg of ["--bg", "--surface"])
      assert.ok(
        contrast(vars["--muted"], vars[bg]) >= 4.5,
        `${mode} --muted on ${bg}: ${contrast(vars["--muted"], vars[bg]).toFixed(2)}`,
      );
  }
});

function* sourceFiles(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* sourceFiles(path);
    else if (/\.(ts|svelte|css)$/.test(name)) yield path;
  }
}

test("no numbered color slots remain in src", () => {
  assert.ok(existsSync(join(SRC, "themes.css")));
  const found: string[] = [];
  for (const path of sourceFiles(SRC))
    readFileSync(path, "utf8")
      .split("\n")
      .forEach((line, i) => {
        if (/--(s\d|s-other|z\d)\b/.test(line))
          found.push(`${path.slice(SRC.length)}:${i + 1}: ${line.trim()}`);
      });
  assert.deepEqual(found, []);
});
