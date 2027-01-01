import test from "node:test";
import assert from "node:assert/strict";
import {
  advancesBar,
  appendQuote,
  applyUpdates,
  mergeHistory,
} from "../src/stream";
import { frames, Quote, validFrame } from "../src/domain";
import { fillBand } from "../src/cloudBand";
import { project } from "../src/indicators";

function tick(stamp: number, price: number): Quote {
  return { symbol: "XAUUSD", stamp, price, digits: 2 };
}
test("a frame crossing a second boundary keeps both candles and rejects stale ticks", () => {
  const initial = appendQuote(undefined, tick(59901, 10));
  const peak = appendQuote(initial, tick(59954, 31));
  const latest = appendQuote(
    appendQuote(peak, tick(59999, 9)),
    tick(60004, 22),
  );
  assert.equal(appendQuote(latest, tick(59999, 3)), latest);
  assert.equal(appendQuote(latest, tick(60004, 22)), latest);
  assert.deepEqual(applyUpdates([], latest.seconds, "1s"), [
    { time: 59, open: 10, high: 31, low: 9, close: 9 },
    { time: 60, open: 22, high: 22, low: 22, close: 22 },
  ]);
  assert.equal(applyUpdates([], latest.seconds, "1m").length, 2);
  assert.equal(peak.seconds.length, 1);
  assert.equal(initial.bar?.high, 10);
  assert.equal(appendQuote(latest, tick(81000, 19)).seconds.length, 1);
});
test("late history preserves streaming extrema, broker open and sorted timestamps", () => {
  const live = appendQuote(undefined, {
    ...tick(179086, 13),
    bar: { time: 179, open: 11, high: 21, low: 10, close: 13 },
  });
  const recent = applyUpdates(
    [],
    appendQuote(live, tick(180000, 15)).seconds,
    "1m",
  );
  const page = [
    { time: 60, open: 8, high: 10, low: 8, close: 9 },
    { time: 120, open: 9, high: 15, low: 7, close: 11, volume: 45 },
  ];
  const combined = mergeHistory(recent, page, 120);
  assert.deepEqual(
    combined.map((x) => x.time),
    [60, 120, 180],
  );
  assert.deepEqual(combined[1], {
    time: 120,
    open: 9,
    high: 21,
    low: 7,
    close: 13,
    volume: 45,
  });
  assert.deepEqual(mergeHistory(combined, page, 120), combined);
  assert.equal(mergeHistory(combined, page)[1].close, 11);
  assert.equal(page[1].close, 11);
});
test("valid intervals require a supported source and no more than 500 bars", () => {
  for (const frame of [
    ...frames,
    "7m",
    "7h",
    "60s",
    "2M",
    "7500s",
    "500m",
    "366d",
    "120M",
  ])
    assert.ok(validFrame(frame), frame);
  for (const frame of [
    "0s",
    "501s",
    "503m",
    "1001h",
    "367d",
    "53w",
    "121M",
    "1.5m",
  ])
    assert.equal(validFrame(frame), false, frame);
});
test("restarting indicator projection excludes future lower and higher timeframe values", () => {
  const bars = Array.from({ length: 100 }, (_, i) => ({
    time: i * 60,
    open: 10,
    high: 11,
    low: 9,
    close: 10,
  }));
  const study = {
    name: "EMA",
    id: "test",
    n: 2,
    slow: 3,
    smooth: 2,
    frame: "5m",
    show: true,
    factor: 2,
    color: "#006633",
  };
  const source = bars
    .filter((_, i) => i % 5 === 0)
    .map((x) => (x.time >= 1200 ? { ...x, close: 900 } : x));
  const end = 23 * 60;
  const replay = project(bars.slice(0, 23), "1m", study, source, end)[0].values;
  assert.equal(replay.at(-1), 10);
  assert.deepEqual(
    replay,
    project(bars.slice(0, 23), "1m", study, source.slice(0, 4), end)[0].values,
  );
  const low = project(
    source.slice(0, 5),
    "5m",
    { ...study, frame: "1m" },
    bars.map((x) => (x.time >= end ? { ...x, close: 900 } : x)),
    end,
  );
  assert.equal(low[0].values.at(-1), 10);
});
test("cloud switches fill at a crossing without bridging missing samples", () => {
  const colors: string[] = [];
  const vertices: number[][] = [];
  const ctx = {
    fillStyle: "",
    save() {},
    restore() {},
    beginPath() {},
    moveTo() {},
    lineTo(x: number, y: number) {
      vertices.push([x, y]);
    },
    closePath() {},
    fill() {
      colors.push(this.fillStyle);
    },
  };
  fillBand(
    ctx as unknown as CanvasRenderingContext2D,
    { a: [2, 4, NaN, 2], b: [4, 2, 3, 4] },
    0,
    3,
    (x) => x,
    (x) => x,
    "up",
    "down",
  );
  assert.deepEqual(colors, ["up", "down"]);
  assert.deepEqual(vertices[0], [0.5, 3]);
});

test("equal timestamp snapshots can extend highs and lows without moving the close", () => {
  const first = appendQuote(undefined, tick(60010, 12));
  const correction = {
    ...tick(60010, 12),
    bar: { time: 60, open: 12, high: 16, low: 9, close: 12 },
  };
  const next = appendQuote(first, correction);
  assert.ok(advancesBar(first, next));
  assert.equal(appendQuote(next, correction), next);
  assert.equal(
    appendQuote(next, { ...correction, stamp: 60009, ask: 17 }),
    next,
  );
  assert.equal(appendQuote(next, { ...correction, ask: 17 }).ask, 17);
  for (const frame of ["1s", "1m", "5m"]) {
    const updated = applyUpdates(
      applyUpdates([], first.seconds, frame),
      next.seconds,
      frame,
    );
    assert.equal(updated.length, 1);
    assert.equal(updated[0].high, 16);
    assert.equal(updated[0].low, 9);
    assert.equal(updated[0].close, 12);
  }
});

test("a later candle in history confirms the missed close after a gap", () => {
  const live = [
    { time: 60, open: 10, high: 14, low: 10, close: 14 },
    { time: 120, open: 19, high: 20, low: 18, close: 20 },
  ];
  const page = [
    { time: 60, open: 10, high: 17, low: 9, close: 15, volume: 25 },
    { time: 120, open: 16, high: 18, low: 15, close: 17, volume: 4 },
  ];
  assert.deepEqual(mergeHistory(live, page, 60), [
    page[0],
    { ...page[1], high: 20, close: 20 },
  ]);
  assert.equal(page[1].close, 17);
});
