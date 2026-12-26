import test from "node:test";
import assert from "node:assert/strict";
import { compile, compilePine } from "../src/lab/script";
import { sampleCompiler } from "../src/lab/model";

const bars = [100, 103, 104, 90, 80, 106].map((close, i) => ({
  time: 1704067200 + i * 60,
  close,
  high: close + 1,
  low: close - 1,
  open: close,
}));
function plots(body: string) {
  return compile('indicator("Check")\n' + body, bars).plots.map(
    (p) => p.values,
  );
}

test("compile without candles, then execute the same program on isolated prefixes and rerun it", () => {
  const program = compilePine(sampleCompiler);
  assert.equal(program.info.version, 6);
  assert.deepEqual(program.info.warnings, []);
  assert.deepEqual(
    program.run([]).plots.map((p) => p.values),
    [[], []],
  );
  const full = program.run(bars);
  assert.deepEqual(full.plots[0].values, [0, 1, 2, -1, -2, 1]);
  assert.deepEqual(
    program.run(bars.slice(0, 4)).plots[0].values,
    [0, 1, 2, -1],
  );
  assert.deepEqual(program.run(bars.slice(3)).plots[0].values, [0, -1, 1]);
  assert.deepEqual(program.run(bars), full);
});
test("multiline v5 functions, named arguments, comments and local EMA states are independent", () => {
  const program = compilePine(`//@version=5
indicator("Two // moving averages", "EMA",
  overlay = true) // test
smooth(float src, simple int n) =>
    value = ta.ema(src, n)
    value
fast = input.int(1, minval=1, step=1)
plot(smooth(n=fast, src=close), "Fast",
     color=color.new(color.white,50))
plot(smooth(close, 3), "Slow")`);
  const result = program.run(bars);
  assert.equal(result.title, "Two // moving averages");
  assert.equal(result.overlay, true);
  assert.deepEqual(
    result.plots[0].values,
    bars.map((b) => b.close),
  );
  assert.equal(result.plots[0].color, "#ffffff80");
  assert.deepEqual(
    result.plots[1].values.slice(0, 4),
    [100, 101.5, 102.75, 96.375],
  );
});
test("persistent variables and prior-bar reads use final values, not intermediate updates", () => {
  const values = plots(`var float total = 0
previous = total[1]
total += 1
if close > 100
    total += 2
else
    if bar_index > 0
        total -= 1
plot(previous)
plot(total)
float x = na
x := nz(x[1], 0) + 1
plot(x)`);
  assert.deepEqual(values, [
    [NaN, 1, 4, 7, 7, 7],
    [1, 4, 7, 7, 7, 10],
    [1, 2, 3, 4, 5, 6],
  ]);
});
test("barssince, valuewhen, cumulative, true range and sum are causal", () => {
  const body = `event = close > 100
plot(ta.barssince(event))
plot(ta.valuewhen(event, close, 0))
plot(ta.valuewhen(event, close, 1))
plot(ta.cum(event ? 1 : 0))
plot(ta.tr(true))
plot(math.sum(close, 2))
plot(ta.variance(close, 2))
plot(ta.tr)`;
  assert.deepEqual(plots(body), [
    [NaN, 0, 0, 1, 2, 0],
    [NaN, 103, 104, 104, 104, 106],
    [NaN, NaN, 103, 103, 103, 104],
    [0, 1, 2, 2, 2, 3],
    [2, 4, 2, 15, 11, 27],
    [NaN, 203, 207, 194, 170, 186],
    [NaN, 2.25, 0.25, 49, 25, 169],
    [NaN, 4, 2, 15, 11, 27],
  ]);
});
test("function calls, boolean inputs and branching generate only simulated strategy signals", () => {
  const result = compile(
    `//@version=6
strategy("Conditional")
enabled = input.bool(true, "Enable")
change(float x) => x - x[1]
if enabled and change(close) > 0
    strategy.entry("L", strategy.long)
else if change(close) < 0
    strategy.close("L")
else
    strategy.entry("S", strategy.short)`,
    bars,
  );
  assert.equal(result.kind, "strategy");
  assert.equal(result.info.orders, 3);
  assert.deepEqual(
    result.signals.map((s) => s.when),
    [
      [0, 1, 1, 0, 0, 1],
      [0, 0, 0, 1, 1, 0],
      [1, 0, 0, 0, 0, 0],
    ],
  );
});
test("diagnostics locate invalid code without data and keep external or recursive execution unavailable", () => {
  for (const [source, line] of [
    ["plot(close[-1])", 2],
    ["var int x = 1.25\nplot(x)", 2],
    ["var bool b = false\nb := 1\nplot(close)", 3],
    ["close := 3\nplot(close)", 2],
    ["f(x) => f(x)\nplot(f(close))", 2],
    ["f(x) =>\n    bad = request.security(x)\n    bad\nplot(f(close))", 3],
    ["plot(\n close", 2],
    ["plot(close)\nif true", 3],
    ["x = 1\nif true\n    x := fetch('a')\nplot(x)", 4],
    ["plot((() => globalThis)())", 2],
    ["plot(ta.sma.constructor('x'))", 2],
    ["plot(ta.valuewhen(true,close,-1))", 2],
    ["plot(ta.ema(close,bar_index))", 2],
    ["plot(close)\nelse\n    close := 4", 3],
    ["plot(ta.ema(close, 2))\nplot(ta.ema(close,0))", 3],
  ] as const)
    assert.throws(
      () => compilePine('indicator("Bad")\n' + source),
      new RegExp("Line " + line + " · "),
      source,
    );
});
test("compile-only does not require volume, but execution reports missing data and respects size limits", () => {
  const p = compilePine('indicator("Volume")\nplot(volume)');
  assert.throws(() => p.run(bars), /Line 2 · Tick volume unavailable/);
  assert.equal(p.run([{ ...bars[0], volume: 20 }]).plots[0].values[0], 20);
  assert.throws(() => p.run(Array(5001).fill(bars[0])), /5,000/);
  assert.throws(
    () =>
      compilePine(
        'indicator("Limits")\nplot(' +
          "(".repeat(65) +
          "close" +
          ")".repeat(65) +
          ")",
      ),
    /nesting/,
  );
  assert.throws(
    () =>
      compilePine(
        'indicator("Limits")\nplot(' + "close+".repeat(520) + "close)",
      ),
    /limit/,
  );
});

test("bounded for loops compile to linear instructions with no future reads or counter leaks", () => {
  const body = `n = input.int(3, "Length")
float total = 0
for i = 0 to n - 1
    total += close[i]
plot(total / n, "Mean", color=#b1b2b3)
float pairs = 0
for k = 2 to 0 by 2
    pairs += close[k]
plot(pairs, color=#ffffff88)`;
  const compiled = compile('indicator("Loop")\n' + body, bars);
  assert.deepEqual(compiled.plots[0].values, plots("plot(ta.sma(close,3))")[0]);
  assert.deepEqual(compiled.plots[1].values, [NaN, NaN, 204, 193, 184, 196]);
  assert.deepEqual(
    compiled.plots.map((p) => p.color),
    ["#b1b2b3", "#ffffff88"],
  );
  assert.throws(() => plots(body + "\nplot(i)"), /Unknown series/);
  for (const bounds of [
    "0 to 500",
    "0 to bar_index",
    "0 to 2 by 0",
    "0 to 2 by -1",
    "0 to 1.1",
  ]) {
    assert.throws(
      () => plots("x = 0\nfor i = " + bounds + "\n    x += i\nplot(x)"),
      /Line 3/,
    );
  }
  assert.throws(
    () => plots("x = 0\nfor i = 0 to 1\n    x += close[-i]\nplot(x)"),
    /history offset/,
  );
});
