import { test } from "node:test";
import assert from "node:assert/strict";
import { axisPrice, appearanceOf, studioGray } from "../src/appearance";
import { style } from "../src/domain";
import { decodeTemplate } from "../src/workspace";
import {
  handles,
  resizeBox,
  fibPrice,
  positionMetrics,
  positionStyle,
  resizePosition,
} from "../src/drawing";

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

test("long and short position plans have symmetric quote-currency risk calculations", () => {
  for (const [tool, stop, target] of [
    ["Long position", 95, 110],
    ["Short position", 105, 90],
  ] as const) {
    const d = {
      ...style,
      tool,
      id: "plan",
      locked: false,
      detail: { position: { accountSize: 5000, riskPercent: 2 } },
      points: [
        { t: 1, p: 100 },
        { t: 2, p: stop },
        { t: 2, p: target },
      ],
    };
    assert.deepEqual(positionMetrics(d), {
      risk: 5,
      reward: 10,
      riskAmount: 100,
      quantity: 20,
      ratio: 2,
      targetAmount: 200,
      riskChange: 5,
      rewardChange: 10,
    });
    assert.equal(
      positionMetrics({
        ...d,
        points: [d.points[0], d.points[0], d.points[2]],
      }),
      null,
    );
    assert.deepEqual(resizePosition(d.points, 1, { t: 3, p: stop }), [
      d.points[0],
      { t: 3, p: stop },
      { t: 3, p: target },
    ]);
    assert.deepEqual(resizePosition(d.points, 2, { t: 4, p: target }), [
      d.points[0],
      { t: 4, p: stop },
      { t: 4, p: target },
    ]);
    assert.equal(positionStyle(d).targetColor, "#d4d4d4");
  }
});

test("position template round trip accepts separate colours, fills and risk settings", () => {
  const decode = (position: unknown) =>
    decodeTemplate(
      JSON.stringify({
        version: 2,
        template: {
          kind: "drawing",
          title: "Position",
          body: { ...style, detail: { position } },
        },
      }),
    );
  const position = {
    targetColor: "#123456",
    stopColor: "#654321",
    textColor: "#eeeeee",
    targetFill: 30,
    stopFill: 42,
    accountSize: 5000,
    riskPercent: 2,
    showMetrics: false,
    showPrices: true,
  };
  assert.deepEqual(
    (decode(position) as { body: { detail: { position: object } } }).body.detail
      .position,
    position,
  );
  for (const invalid of [
    { riskPercent: 0 },
    { riskPercent: 101 },
    { accountSize: -1 },
    { targetFill: 101 },
    { stopFill: 1.2 },
    { targetColor: "red" },
    { unknown: true },
    { showMetrics: "true" },
  ]) {
    assert.throws(() => decode(invalid));
  }
});

import {
  drawing,
  newDrawing,
  positionGrip,
  positionKnobs,
  positionHit,
  positionHandle,
  positionOutcome,
} from "../src/drawing";
import { anchorCount, drawingNames, toolGroups } from "../src/toolkit";
import { anchoredAverage, regression } from "../src/geometry";
import { toolIcon } from "../src/ToolIcons";
const bar = (
  time: number,
  close: number,
  low = close - 1,
  high = close + 1,
  volume = 1,
) => ({ time, open: close, close, low, high, volume });
test("separate grips preserve time and price invariants for both position directions", () => {
  for (const direction of [1, -1]) {
    const plan = [
      { t: 1, p: 100 },
      { t: 5, p: 100 - 5 * direction },
      { t: 5, p: 100 + 10 * direction },
    ];
    const stop = positionGrip(plan, 1, { t: 4, p: 100 - 3 * direction });
    assert.deepEqual(stop, [
      plan[0],
      { t: 5, p: 100 - 3 * direction },
      plan[2],
    ]);
    const target = positionGrip(plan, 2, { t: 4, p: 100 + 3 * direction });
    assert.deepEqual(target, [
      plan[0],
      plan[1],
      { t: 5, p: 100 + 3 * direction },
    ]);
    assert.deepEqual(positionGrip(plan, 3, { t: 8, p: 250 }), [
      plan[0],
      { ...plan[1], t: 8 },
      { ...plan[2], t: 8 },
    ]);
    assert.equal(positionGrip(plan, 3, { t: 1, p: 100 }), plan);
    assert.equal(positionGrip(plan, 1, plan[2]), plan);
    assert.equal(positionGrip(plan, 2, plan[1]), plan);
    assert.equal(positionGrip(plan, 0, { t: 2, p: 120 }), plan);
    const screen = plan.map((pt) => ({ x: pt.t * 30, y: pt.p * 10 }));
    positionKnobs(screen).forEach((k, i) => {
      assert.equal(positionHit(screen, k), true);
      assert.equal(positionHandle(screen, k), i);
    });
    assert.equal(positionHandle(screen, { x: 90, y: screen[1].y }), 1);
  }
});
test("position measurements only use loaded bars within the plan, including ambiguous and unfilled ranges", () => {
  const s = newDrawing("Long position", { t: 1, p: 100 }, style);
  s.points = [
    { t: 1, p: 100 },
    { t: 3, p: 95 },
    { t: 3, p: 110 },
  ];
  const a = bar(1, 100),
    b = bar(2, 102),
    c = bar(3, 109),
    later = bar(4, 90);
  assert.deepEqual(positionOutcome(s, [a, b, later]), {
    state: "Open",
    change: 2,
  });
  assert.deepEqual(positionOutcome(s, [a, b, c, later]), {
    state: "Target",
    change: 10,
  });
  assert.deepEqual(positionOutcome(s, [a, bar(2, 95)]), {
    state: "Stop",
    change: -5,
  });
  assert.deepEqual(positionOutcome(s, [a, bar(2, 100, 90, 120)]), {
    state: "Ambiguous",
    change: null,
  });
  assert.equal(positionOutcome(s, [bar(1, 88)]), null);
  assert.equal(positionOutcome(s, [b, c]), null);
  assert.deepEqual(
    positionOutcome(
      {
        ...s,
        tool: "Short position",
        points: [s.points[0], s.points[2], s.points[1]],
      },
      [a, bar(2, 95)],
    ),
    { state: "Target", change: 5 },
  );
});
test("regression and tick-weighted price are bounded by available history", () => {
  const bars = [bar(1, 10), bar(2, 12, 11, 13, 3), bar(3, 14)];
  assert.deepEqual(regression(bars), { start: 10, end: 14, deviation: 0 });
  assert.equal(regression([bars[0]]), null);
  assert.deepEqual(
    anchoredAverage([
      bars[0],
      bars[1],
      { ...bars[2], volume: undefined },
      bar(4, 15),
    ]),
    [
      { t: 1, p: 10 },
      { t: 2, p: 11.5 },
    ],
  );
  assert.equal(appearanceOf({ upAlpha: 50, downAlpha: -1 }).upAlpha, 50);
  assert.equal(appearanceOf({ upAlpha: 50, downAlpha: -1 }).downAlpha, 100);
});
test("every registered drawing has an icon, finite canvas geometry and a selectable anchor", () => {
  assert.equal(drawingNames.length, new Set(drawingNames).size);
  assert.equal(drawingNames.length, 88);
  const xy = ({ t, p }: { t: number; p: number }) => ({ x: t * 35, y: p * 8 });
  for (const g of toolGroups)
    for (const name of Object.values(g.sections).flat())
      assert.ok(toolIcon(name));
  for (const name of drawingNames) {
    const d = newDrawing(name, { p: 10, t: 1 }, { ...style, label: "Test" });
    assert.equal(d.points.length, anchorCount(name));
    d.points = d.points.map((_, i) => ({
      t: 1 + i,
      p: [10, 7, 13, 8, 12, 9, 11][i],
    }));
    if (name.endsWith("position")) {
      d.points[2].t = 2;
      if (name === "Short position")
        d.points = [d.points[0], d.points[2], d.points[1]];
    }
    if (["Brush", "Freehand", "Highlighter"].includes(name))
      d.points.push({ p: 7, t: 2 });
    const calls: string[] = [];
    const ctx = new Proxy({} as CanvasRenderingContext2D, {
      get: (obj, k) =>
        typeof k !== "string" || Reflect.has(obj, k)
          ? Reflect.get(obj, k)
          : (...args: unknown[]) => {
              assert.ok(
                args.every((v) => typeof v !== "number" || Number.isFinite(v)),
                name + " " + k,
              );
              calls.push(k);
              if (k === "measureText") return { width: 54 };
            },
    });
    const bars = [bar(1, 10), bar(2, 12), bar(3, 14)];
    drawing(ctx, d, xy, 600, 320, false, undefined, 3, bars);
    assert.ok(
      calls.some((op) =>
        ["stroke", "fillText", "strokeRect", "fillRect"].includes(op),
      ),
      name + " drew nothing",
    );
    assert.equal(
      drawing(ctx, d, xy, 600, 320, false, xy(d.points[0]), 3, bars),
      true,
      name,
    );
  }
});
