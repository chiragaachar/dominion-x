import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyTick,
  Bar,
  Study,
  studies,
  ha,
  sessions,
  bucket,
  closeAt,
  frames,
  validStudies,
} from "../src/domain";
import { calc, project, ema, sma } from "../src/indicators";
import { snap, rr, stretch, newDrawing } from "../src/drawing";
import { style, tools } from "../src/domain";
const bars: Bar[] = Array.from({ length: 400 }, (_, i) => ({
  open: i + 1,
  high: i + 3,
  low: i + 1,
  close: i + 2,
  time: 1704067200 + 60 * i,
  volume: i + 10,
}));
const study: Study = {
  name: "SMA",
  n: 14,
  slow: 26,
  smooth: 3,
  frame: "",
  id: "test",
  color: "#ffffff",
  factor: 2,
  show: true,
};
test("timeframes and UTC boundaries", () => {
  assert.equal(new Set(frames).size, 32);
  for (const f of ["4m", "2d", "3d", "2w", "3M", "6M", "12M"])
    assert.ok(frames.includes(f));
  for (const f of [...frames, "7s", "7m", "5h", "3d", "2w", "3M"]) {
    const t = 1714560107,
      b = bucket(t, f);
    assert.ok(b <= t && closeAt(b, f) > t);
  }
  assert.equal(bucket(1704067200, "1w"), 1704067200);
  assert.equal(closeAt(1706745600, "1M"), 1709251200);
});
test("live bars, historical isolation and HA", () => {
  const a = bars.slice(0, 10),
    t = a[9].time;
  const b = applyTick(
    a,
    { price: 19, stamp: t * 1000, digits: 5, symbol: "EURUSD" },
    "1m",
  );
  assert.equal(b.at(-1)?.high, 19);
  assert.equal(a.at(-1)?.high, 12);
  assert.equal(ha(a)[0].open, 1.5);
});
test("all registered studies are causal and produce values", () => {
  for (const name of studies) {
    const x = calc(bars, { ...study, name }),
      y = calc(bars.slice(0, 250), { ...study, name });
    assert.ok(x.length && x.every((v) => v.values.some(Number.isFinite)), name);
    x.forEach((v, i) =>
      assert.deepEqual(v.values.slice(0, 250), y[i].values, name),
    );
  }
});
test("known arithmetic values", () => {
  assert.deepEqual(sma([1, 2, 3, 4], 3), [NaN, NaN, 2, 3]);
  assert.equal(ema([2, 4, 6, 8], 3)[3], 6);
  for (const [name, x] of Object.entries({
    RSI: 100,
    ATR: 2,
    Momentum: 14,
    SMA: 394.5,
    EMA: 394.5,
    SMMA: 388,
    MACD: 6,
    ADX: 100,
  }))
    assert.ok(
      Math.abs(calc(bars, { ...study, name })[0].values.at(-1)! - x) < 0.0001,
      name,
    );
});
test("no higher-frame lookahead", () => {
  const src = bars.filter((_, i) => i % 5 === 0);
  const a = project(
    bars,
    "1m",
    { ...study, frame: "5m", n: 2 },
    src,
    bars[12].time,
  )[0].values;
  assert.ok(Number.isNaN(a[8]));
  assert.equal(a[9], 4.5);
  assert.equal(a[11], a[9]);
});
test("no code imports and no fabricated volume", () => {
  assert.ok(!validStudies([{ ...study, name: "Custom" }]));
  assert.ok(
    calc(
      bars.map((b) => ({ ...b, volume: undefined })),
      { ...study, name: "Volume" },
    )[0].values.every(Number.isNaN),
  );
});
test("drawings, snapping and visual ratio", () => {
  assert.equal(snap(2.9, bars[0]), 3);
  for (const t of tools) {
    const s = stretch(
      newDrawing(t, { t: 100, p: 10 }, style),
      { t: 120, p: 8 },
      { t: 120, p: 11 },
    );
    if (t.endsWith("position"))
      assert.equal(rr(s.points[0], s.points[1], s.points[2]), 2);
    assert.ok(s.points.every((p) => Number.isFinite(p.t + p.p)));
  }
});
test("London and New York daylight saving", () => {
  assert.equal(sessions(Date.parse("2025-01-06T07:30Z"))[2].on, false);
  assert.equal(sessions(Date.parse("2025-07-07T07:30Z"))[2].on, true);
  assert.ok(sessions(Date.parse("2025-07-05T15:00Z")).every((s) => !s.on));
});
