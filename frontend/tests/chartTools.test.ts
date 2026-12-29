import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { interpolateX, straighten } from "../src/chartTools";
import { inputFields, configuredSource } from "../src/lab/inputs";
import { compilePine } from "../src/lab/script";

test("fractional drawing anchors interpolate on integer-only time scales", () => {
  const map = (i: number) => (Number.isInteger(i) ? 128 + 8 * i : 0);
  for (const i of [-2, -0.5, 0, 0.1, 0.25, 0.5, 5, 15.25, 320.75])
    assert.equal(interpolateX(i, map), 128 + 8 * i);
});
test("straight trend lines in all quadrants use screen angle and preserve the origin", () => {
  const origin = { t: 4, p: 20 },
    xy = ({ t, p }: typeof origin) => ({ x: t * 2, y: -p }),
    point = ({ x, y }: { x: number; y: number }) => ({ t: x / 2, p: -y });
  for (const dir of [-1, 1]) {
    assert.equal(
      straighten(origin, { t: 4 + dir * 10, p: 22 }, xy, point).p,
      20,
    );
    assert.equal(
      straighten(origin, { t: 5, p: 20 + dir * 10 }, xy, point).t,
      4,
    );
    assert.equal(
      straighten(origin, { t: 4 + dir * 5, p: 20 + dir * 9 }, xy, point).p,
      20 + dir * 10,
    );
  }
});
test("all nine Midnight OR inputs can be configured without modifying saved source", () => {
  const source = readFileSync("tests/fixtures/midnight.pine", "utf8");
  const fields = inputFields(source);
  assert.equal(fields.length, 9);
  const values = [
    "GMT-4 (Fixed)",
    "0001-0030:1234567",
    false,
    "#88888855",
    "#ffffffee",
    "#cccccc",
    "#eeeeee",
    "#555555",
    12,
  ];
  const modified = configuredSource(
    source,
    Object.fromEntries(fields.map((f, i) => [f.key, values[i]])),
  );
  assert.deepEqual(
    inputFields(modified).map((f) => f.value),
    values,
  );
  const start = Date.UTC(2025, 6, 1, 4) / 1000,
    symbol = "XAUUSD",
    frame = "1m";
  const bars = Array.from({ length: 32 }, (_, i) => ({
    time: start + 60 * i,
    high: 12,
    low: 9,
    open: 10,
    close: 10,
  }));
  const marks = compilePine(modified, { symbol, frame }).run(bars, {
    secondary: [{ symbol, frame, bars }],
  }).visuals.marks;
  assert.ok(marks.some((m) => m.kind === "box" && m.bg === "#88888855"));
  assert.ok(marks.some((m) => m.kind === "line" && m.color === "#555555"));
  assert.equal(
    configuredSource(source, {
      [fields[8].key]: 49,
      [fields[0].key]: "bad option",
      [fields[1].key]: "2460-2615",
    }),
    source,
  );
});
