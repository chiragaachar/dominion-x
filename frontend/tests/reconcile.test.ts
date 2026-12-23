import test from "node:test";
import assert from "node:assert/strict";
import { defaults, style } from "../src/domain";
import { reconcile, sameValue } from "../src/reconcile";
test("JSON key order does not cause a false conflict", () => {
  assert.equal(
    sameValue({ a: 1, b: ["a", "b"] }, { b: ["a", "b"], a: 1 }),
    true,
  );
  assert.equal(sameValue([1, 2], [2, 1]), false);
  const local = { ...defaults, stars: ["EURUSD"] };
  assert.deepEqual(
    reconcile(defaults, local, structuredClone(local)).conflicts,
    [],
  );
});
test("one symbol can be edited on each device without losing either drawing", () => {
  const shape = {
    ...style,
    id: "a",
    tool: "Text",
    locked: false,
    points: [{ t: 1, p: 1 }],
  };
  const local = { ...defaults, draw: { XAUUSD: [shape] } };
  const saved = { ...defaults, draw: { EURUSD: [{ ...shape, id: "b" }] } };
  const { merged, conflicts } = reconcile(defaults, local, saved);
  assert.deepEqual(conflicts, []);
  assert.deepEqual(merged.draw, { ...local.draw, ...saved.draw });
  assert.equal(Object.keys(saved.draw).length, 1);
});
test("preserve unrelated edits while resolving a group, even after a drawing deletion", () => {
  const shape = {
    ...style,
    id: "a",
    tool: "Text",
    locked: false,
    points: [{ t: 1, p: 1 }],
  };
  const base = { ...defaults, draw: { XAUUSD: [shape] } };
  const local = {
    ...defaults,
    draw: { XAUUSD: [] },
    displayName: "Local",
    theme: "Light",
    bg: "#ffffff",
  };
  const saved = {
    ...defaults,
    draw: { XAUUSD: [{ ...shape, label: "remote" }] },
    zone: "UTC",
    gridColor: "#abcdef",
  };
  const cloud = reconcile(base, local, saved, "cloud");
  assert.deepEqual(cloud.conflicts, [
    "theme and background",
    "XAUUSD drawings",
  ]);
  assert.equal(cloud.merged.displayName, "Local");
  assert.equal(cloud.merged.theme, "Dark");
  assert.deepEqual(cloud.merged.draw, saved.draw);
  const mine = reconcile(base, local, saved);
  assert.equal(mine.merged.zone, "UTC");
  assert.equal(mine.merged.theme, "Light");
  assert.deepEqual(mine.merged.draw, local.draw);
});
