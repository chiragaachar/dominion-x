import test from "node:test";
import assert from "node:assert/strict";
import { compile, type Signal } from "../src/lab/script";
import {
  completed,
  build,
  defaultRules,
  sampleIndicator,
  sampleStrategy,
} from "../src/lab/model";
import {
  simulate,
  assumptions,
  paperOrder,
  initialPaper,
} from "../src/lab/simulation";
import { upgrade } from "../src/workspace";
const candles = (...prices: number[]) =>
  prices.map((p, i) => ({
    time: 1704067200 + i * 60,
    open: p,
    close: p,
    high: p + 1,
    low: p - 1,
  }));
const bars = candles(100, 101, 105);
const early: Signal = { when: [1, 0, 0], side: 1, id: "a" };
const later: Signal = { when: [0, 1, 0], side: 0, id: "a" };
function near(x: number, y: number) {
  assert.ok(Math.abs(x - y) < 1e-9, x + " vs " + y);
}
test("custom plots use backward history, signed changes, moving averages and population deviation", () => {
  const r = compile(
    'indicator("Study", overlay=true)\nn = input.int(2, minval=1)\nplot(ta.sma(close,n))\nplot(ta.wma(close,n))\nplot(ta.ema(close,3))\nplot(ta.stdev(close,n))\nplot(nz(close[1], open))\nplot(ta.change(close))\nplot(ta.atr(2))\nplot(ta.rsi(close,n))',
    bars,
  );
  assert.deepEqual(
    r.plots.map((x) => x.values),
    [
      [NaN, 100.5, 103],
      [NaN, 302 / 3, 311 / 3],
      [100, 100.5, 102.75],
      [NaN, 0.5, 2],
      [100, 100, 101],
      [NaN, 1, 4],
      [NaN, 2, 3.5],
      [NaN, NaN, 100],
    ],
  );
});
test("backtesting cannot see future candles, including an unfinished candle", () => {
  const data = candles(104, 100, 99, 102, 105, 109, 103, 95, 92, 99, 101);
  const prefix = completed(data, "1m", (data[8].time + 59) * 1000);
  assert.equal(prefix.length, 8);
  for (const s of [sampleIndicator, sampleStrategy]) {
    const a = compile(s, prefix),
      b = compile(s, data);
    a.plots.forEach((p, i) =>
      assert.deepEqual(p.values, b.plots[i].values.slice(0, 8)),
    );
    a.signals.forEach((sig, i) =>
      assert.deepEqual(sig.when, b.signals[i].when.slice(0, 8)),
    );
  }
});
test("unknown calls, forward offsets, computed names, nonnumeric literals and over-budget programs fail closed", () => {
  for (const text of [
    "fetch('url')",
    "close[-1]",
    "close[close]",
    "this",
    "globalThis",
    "new Date()",
    "ta['sma'](close,1)",
    "request.security('sym',1)",
    "ta.sma(close,501)",
    "Math.random()",
    "import('x')",
    "(()=>0)()",
    "volume",
    "close.constructor",
    "[1,2]",
    "1n",
  ])
    assert.throws(
      () => compile('indicator("Invalid")\nplot(' + text + ")", bars),
      /Line 2/,
    );
  assert.throws(
    () => compile(sampleIndicator + " ".repeat(12000), bars),
    /12,000/,
  );
  assert.throws(
    () =>
      compile(
        'indicator("Limit")\n' + "plot(ta.stdev(close,500))\n".repeat(5),
        candles(...Array(5000).fill(1)),
      ),
    /budget/,
  );
  assert.throws(
    () =>
      compile(
        'strategy("Invalid")\nif close > 0\nstrategy.entry("S",strategy.short)',
        bars,
      ),
    /Indent/,
  );
});
test("builder generates identical strategy conditions and editable short versions", () => {
  const data = candles(100, 104, 96, 91, 101, 114, 115, 90);
  const actual = compile(
    build([defaultRules[0]], [defaultRules[1]], "All", "Any", "long", "Test"),
    data,
  );
  const example = compile(sampleStrategy, data);
  assert.deepEqual(
    actual.signals.map((x) => x.when),
    example.signals.map((x) => x.when),
  );
  assert.deepEqual(actual.signals[0].when, [0, 1, 0, 0, 0, 1, 0, 0]);
  const short = compile(
    build(
      [
        defaultRules[0],
        {
          a: { kind: "Close", value: 1 },
          op: "Greater than",
          b: { kind: "Number", value: 110 },
        },
      ],
      [defaultRules[1]],
      "All",
      "Any",
      "short",
      "Test",
    ),
    data,
  );
  assert.deepEqual(short.signals[0].when, [0, 0, 0, 0, 0, 1, 0, 0]);
  assert.equal(short.signals[0].side, -1);
});
test("orders only fill at the next open, with each cost paid on the correct side", () => {
  const r = simulate(bars, [early, later], {
    ...assumptions,
    spread: 0.2,
    slippage: 0.1,
    commission: 0.1,
  });
  near(r.net, 3.4);
  near(r.equity[2], 10003.4);
  near(r.fees, 0.2);
  assert.equal(r.fills[0].opened, bars[1].time);
  near(r.fills[0].entry, 101.3);
  near(r.fills[0].exit, 104.9);
  near(
    simulate(bars, [{ ...early, side: -1 }, later], {
      ...assumptions,
      spread: 0.2,
    }).net,
    -4.2,
  );
  assert.equal(
    simulate(bars, [{ ...early, when: [0, 0, 1] }], assumptions).open,
    undefined,
  );
});
test("intrabar ties choose stop first and a gap fills at its actual opening price", () => {
  const both = candles(100, 100, 105);
  both[1].low = 94;
  both[1].high = 106;
  const config = { ...assumptions, stop: 5, target: 5 };
  assert.equal(simulate(both, [early], config).net, -5);
  assert.equal(simulate(both, [{ ...early, side: -1 }], config).net, -5);
  assert.equal(simulate(candles(100, 100, 80), [early], config).net, -20);
  const pos = simulate(bars, [early], assumptions);
  near(pos.unrealized, 4);
  assert.equal(pos.net, 0);
});
test("tester respects UTC range and rejects invalid inputs and unordered prices", () => {
  const data = bars.map((b, i) => ({ ...b, time: bars[0].time + i * 86400 }));
  assert.equal(
    simulate(data, [early], { ...assumptions, from: "2024-01-02" }).open,
    undefined,
  );
  assert.equal(
    simulate(data, [early], { ...assumptions, to: "2024-01-02" }).bars,
    2,
  );
  assert.throws(() => simulate([bars[0], bars[0]], [], assumptions), /OHLC/);
  assert.throws(() =>
    simulate(bars, [early], { ...assumptions, commission: -1 }),
  );
  assert.throws(() => simulate(bars, [early], { ...assumptions, stop: 100 }));
});
test("paper accounts close only the requested units, honour bid and ask, and reject invalid orders", () => {
  const a = initialPaper(),
    q = { bid: 100, ask: 101, time: 5 };
  const long = paperOrder(a, q, 1, 3),
    part = paperOrder(long, { ...q, bid: 105, ask: 106 }, 0, 1);
  assert.equal(part.open?.units, 2);
  assert.equal(part.cash, 10004);
  assert.equal(paperOrder(part, q, 0, 2).cash, 10002);
  assert.equal(paperOrder(paperOrder(a, q, -1, 2), q, 0, 2).cash, 9998);
  assert.throws(() => paperOrder(long, q, 0, 4));
  assert.throws(() => paperOrder(long, { ...q, time: 4 }, 0, 1));
  assert.throws(() => paperOrder(a, q, -1, 101));
  assert.throws(() => paperOrder(a, { ...q, ask: 99 }, 1, 1));
  assert.deepEqual(a, initialPaper());
});
test("older workspaces receive an empty private library and zero linked studies", () => {
  const p = upgrade({ schemaVersion: 2 });
  assert.deepEqual(p.programs, []);
  assert.deepEqual(p.links, {});
  assert.deepEqual(p.paper, {});
});
test("three-output studies, extrema shorthand and stochastic respect ordering and warm-up", () => {
  const source =
    'indicator("Study // MACD")\n[m, s, h] = ta.macd(close,1,3,3)\n[_, top, bot] = ta.bb(close,2,2)\nplot(m)\nplot(s)\nplot(h)\nplot(top)\nplot(bot)\nplot(ta.highest(2))\nplot(ta.lowest(2))\nplot(ta.stoch(close,high,low,2))';
  const r = compile(source, bars);
  assert.deepEqual(
    r.plots.slice(0, 7).map((x) => x.values),
    [
      [0, 0.5, 2.25],
      [0, 0.25, 1.25],
      [0, 0.25, 1],
      [NaN, 101.5, 107],
      [NaN, 99.5, 99],
      [NaN, 102, 106],
      [NaN, 99, 100],
    ],
  );
  near(r.plots[7].values[2], 500 / 6);
  assert.throws(() =>
    compile('indicator("Bad")\n[a,b,c]=ta.macd(close,1,2,-1)\nplot(a)', bars),
  );
});
