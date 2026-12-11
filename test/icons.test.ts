import assert from "node:assert/strict";
import { test } from "node:test";
import { ICONS } from "../src/icons.ts";
import { activityIcon } from "../src/sports.ts";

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
