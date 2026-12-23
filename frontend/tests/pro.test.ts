import { test } from "node:test";
import assert from "node:assert/strict";
import { palette, effective, sourceValue, chartTypes } from "../src/appearance";
import { defaults, style, validTemplate } from "../src/domain";
import { newDrawing } from "../src/drawing";
import {
  upgrade,
  applyLook,
  decodeTemplate,
  presets,
  layoutPatch,
  recentList,
} from "../src/workspace";
import { appendQuote } from "../src/stream";

test("migration preserves private drawings, customised colours and eight-pane layouts", () => {
  const draw = {
    XAUUSD: [newDrawing("Horizontal line", { t: 100, p: 1 }, style)],
  };
  const legacy = {
    count: 8,
    cells: defaults.cells.slice(0, 8),
    draw,
    up: "#c11c92",
  };
  const next = upgrade(legacy);
  assert.equal(next.schemaVersion, 2);
  assert.equal(next.up, legacy.up);
  assert.equal(next.cells.length, 16);
  assert.deepEqual(next.cells.slice(0, 8), legacy.cells);
  assert.deepEqual(next.draw, draw);
  assert.deepEqual(upgrade(next), next);
  assert.ok(validTemplate({ title: "v1", kind: "layout", body: legacy }));
  assert.equal(layoutPatch(legacy).cells?.length, 16);
  const old = upgrade({
    up: "#26a69a",
    down: "#ef5350",
    bg: "#131722",
    gridColor: "#232733",
  });
  assert.equal(old.up, "#ffffff");
  assert.equal(old.down, "#000000");
  assert.equal(old.bg, "#000000");
});
test("schema rejects invalid, unknown and oversized imports", () => {
  const encode = (template: unknown) =>
    JSON.stringify({ version: 2, template });
  for (const look of presets)
    assert.deepEqual(decodeTemplate(encode(look)), look);
  for (const unsafe of [
    { ...presets[0], type: "script" },
    { ...presets[0], appearance: { axisSize: 0 } },
    { ...presets[0], style: { ...style, points: [{}] } },
    { ...presets[0], studies: [{ name: "Fake" }] },
    { ...presets[0], appearance: { bg: "url(evil)" } },
    { ...presets[0], title: "x".repeat(90) },
    { kind: "layout", title: "a", body: { cells: [], count: 16 } },
    { kind: "drawing", title: "X", body: { ...style, dash: "abc" } },
  ])
    assert.throws(() => decodeTemplate(encode(unsafe)));
  assert.throws(() => decodeTemplate("x".repeat(250001)));
});
test("eleven presets leave cells, drawings, intervals, saved templates and profile intact outside the selected scope", () => {
  assert.equal(presets.length, 11);
  for (const look of presets) {
    const patch = applyLook(defaults, 2, look);
    for (const key of [
      "draw",
      "templates",
      "count",
      "displayName",
      "stars",
      "looks",
    ])
      assert.ok(!Object.hasOwn(patch, key));
    assert.deepEqual(patch.cells?.[1], defaults.cells[1]);
    assert.equal(patch.cells?.[2].symbol, defaults.cells[2].symbol);
    assert.equal(patch.cells?.[2].frame, defaults.cells[2].frame);
  }
});
test("system colour resolution and candle sources do not alter the user's profile", () => {
  const sys = { ...defaults, theme: "System", up: "#112233" };
  assert.equal(effective(sys, true).bg, palette(true).bg);
  assert.equal(effective(sys, true).up, "#112233");
  assert.equal(sys.bg, "#000000");
  const bar = { open: 10, high: 14, low: 8, close: 11 };
  assert.equal(sourceValue(bar, "OHLC4"), 10.75);
  assert.equal(sourceValue(bar, "HL2"), 11);
  assert.equal(chartTypes.length, 11);
  assert.deepEqual(recentList(["4m", "1m", "1w"], "1m", "frame"), [
    "1m",
    "4m",
    "1w",
  ]);
});
test("ask-only updates are preserved without changing candle prices or making up spreads", () => {
  const q = {
    stamp: 1733000000000,
    price: 10,
    ask: 11,
    digits: 3,
    symbol: "XAUUSD",
  };
  const first = appendQuote(undefined, q),
    second = appendQuote(first, { ...q, ask: 10.8 });
  assert.equal(second.ask, 10.8);
  assert.equal(second.bar?.high, 10);
  assert.equal(second.seconds.length, 1);
  assert.equal(
    appendQuote(second, { ...q, ask: undefined, stamp: q.stamp + 1 }).ask,
    undefined,
  );
});
