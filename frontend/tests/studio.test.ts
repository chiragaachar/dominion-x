import { test } from "node:test";
import assert from "node:assert/strict";
import { axisPrice, appearanceOf, studioGray } from "../src/appearance";
import { style } from "../src/domain";
import { decodeTemplate } from "../src/workspace";
import { handles, resizeBox, fibPrice } from "../src/drawing";

test("axis drops padding after two digits and keeps significant third digit", () => {
  for (const [value, digits, expected] of [
    [3600, 5, "3600.00"],
    [3600.12, 5, "3600.12"],
    [1.05234, 5, "1.052"],
    [149.9999, 5, "150.00"],
    [1.004, 3, "1.004"],
    [13.52, 2, "13.52"],
  ] as const)
    assert.equal(axisPrice(value, digits), expected);
});
test("eight handles resize inverted rectangles without moving the opposite edge", () => {
  const a = { t: 30, p: 43 },
    b = { t: 5, p: 20 },
    q = { t: 4, p: 17 };
  assert.equal(handles({ x: 7, y: 8 }, { x: 2, y: 4 }).length, 8);
  const changed = [
    [q, b],
    [a, q],
    [
      { t: 4, p: 43 },
      { t: 5, p: 17 },
    ],
    [
      { t: 30, p: 17 },
      { t: 4, p: 20 },
    ],
    [{ t: 30, p: 17 }, b],
    [a, { t: 4, p: 20 }],
    [a, { t: 5, p: 17 }],
    [{ t: 4, p: 43 }, b],
  ];
  changed.forEach((expected, i) =>
    assert.deepEqual(resizeBox([a, b], i, q), expected),
  );
  assert.equal(fibPrice(200, 100, -0.5), 50);
  assert.equal(fibPrice(200, 100, 0.25, true), 175);
});
test("drawing style round trip only accepts bounded visual properties", () => {
  const decode = (detail: unknown) =>
    decodeTemplate(
      JSON.stringify({
        version: 2,
        template: {
          kind: "drawing",
          title: "Plan",
          body: { ...style, detail },
        },
      }),
    );
  const safe = {
    levelColors: ["#eeeeee"],
    disabled: [1, 2],
    reverse: true,
    fill: 13,
    extension: "Both",
  };
  assert.deepEqual(
    (decode(safe) as { body: { detail: object } }).body.detail,
    safe,
  );
  for (const detail of [
    { levelColors: ["url(bad)"] },
    { disabled: [36] },
    { disabled: ["2"] },
    { points: [] },
    { fill: 101 },
    { fill: "1" },
    { prices: 0 },
    { extension: "invalid" },
  ])
    assert.throws(() => decode(detail));
  assert.equal(appearanceOf(studioGray, true).axisColor, studioGray.axisColor);
});
