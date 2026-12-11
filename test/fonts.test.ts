import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path: string) =>
  readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

/** The declarations of the first rule whose selector is exactly `selector` */
function rule(css: string, selector: string) {
  const match = css.match(
    new RegExp(
      `(?:^|\\})\\s*${selector.replace(/[.*]/g, "\\$&")}\\s*\\{([^}]*)\\}`,
    ),
  );
  assert.ok(match, selector);
  return match[1];
}

test("the bundled fonts are loaded", () => {
  const main = read("main.ts");
  assert.match(main, /import "@fontsource-variable\/geist";/);
  assert.match(main, /import "@fontsource-variable\/geist-mono";/);
});

test("text is Geist and only the big stat values are Geist Mono", () => {
  const css = read("app.css");
  assert.match(rule(css, "body"), /font:[^;]*"Geist Variable"/);
  assert.match(rule(css, ".tile .v"), /font-family:\s*"Geist Mono Variable"/);
  assert.doesNotMatch(css.replace(rule(css, ".tile .v"), ""), /Geist Mono/);
});
