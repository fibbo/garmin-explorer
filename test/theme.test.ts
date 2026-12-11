import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { resolveTheme } from "../src/theme-core.ts";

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

const inlineScript = (() => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const match = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(match, "index.html has an inline script");
  return match[1];
})();

function runInlineScript(
  stored: Record<string, unknown>,
  systemDark: boolean,
  storageThrows = false,
) {
  const attributes: Record<string, string> = {};
  vm.runInNewContext(inlineScript, {
    localStorage: {
      getItem(key: string) {
        if (storageThrows) throw new Error("blocked");
        return key in stored ? JSON.stringify(stored[key]) : null;
      },
    },
    matchMedia: () => ({ matches: systemDark }),
    document: {
      documentElement: {
        setAttribute(name: string, value: string) {
          attributes[name] = value;
        },
      },
    },
  });
  return attributes;
}

test("the inline script in index.html picks the same theme as resolveTheme", () => {
  for (const palette of [undefined, "coral", "cobalt", "bogus"])
    for (const mode of [undefined, "light", "dark", "auto", "bogus"])
      for (const systemDark of [false, true]) {
        const stored: Record<string, unknown> = {};
        if (palette !== undefined) stored["gx.palette"] = palette;
        if (mode !== undefined) stored["gx.theme"] = mode;
        const expected = resolveTheme(palette, mode, systemDark);
        assert.deepEqual(
          runInlineScript(stored, systemDark),
          { "data-palette": expected.palette, "data-mode": expected.resolved },
          `${palette} ${mode} ${systemDark}`,
        );
      }
});

test("the inline script falls back when storage throws", () => {
  assert.deepEqual(runInlineScript({}, true, true), {
    "data-palette": "periwinkle",
    "data-mode": "dark",
  });
});
