// Original script corpus. Each combination is a complete pasteable program.
// Independent numeric oracles below deliberately avoid runtime helpers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { compilePine } from "../src/lab/script";
import { observedAlerts, type Journal } from "../src/lab/context";
import { lex } from "../src/lab/pine";
import { simulate, assumptions } from "../src/lab/simulation";
const base = 1704067200;
const bars = Array.from({ length: 96 }, (_, i) => {
  const close = 85 + i / 12 + Math.sin(i / 2) * 4,
    open = 85 + i / 12 + Math.cos(i / 5) * 3;
  return {
    time: base + 60 * i,
    low: Math.min(open, close) - 1,
    high: Math.max(open, close) + 2,
    open,
    close,
    volume: 5 + (i % 17),
  };
});
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const mean = (xs: number[]) => sum(xs) / xs.length;
const weighted = (xs: number[]) =>
  sum(xs.map((x, i) => x * (i + 1))) / (((xs.length + 1) * xs.length) / 2);
function reference(fn: string, x: number[], n: number, i: number) {
  if (fn === "mom" || fn === "roc")
    return fn === "mom"
      ? x[i] - x[i - n]
      : (100 * (x[i] - x[i - n])) / x[i - n];
  if (fn === "ema")
    return x.slice(0, i + 1).reduce((v, p) => (v * (n - 1) + 2 * p) / (n + 1));
  if (i < n - 1) return NaN;
  const w = x.slice(i + 1 - n, i + 1),
    m = mean(w);
  switch (fn) {
    case "sma":
      return m;
    case "wma":
      return weighted(w);
    case "highest":
      return Math.max(...w);
    case "lowest":
      return Math.min(...w);
    case "range":
      return Math.max(...w) - Math.min(...w);
    case "variance":
      return mean(w.map((v) => (v - m) ** 2));
    case "stdev":
      return Math.sqrt(mean(w.map((v) => (v - m) ** 2)));
    case "dev":
      return mean(w.map((v) => Math.abs(v - m)));
    case "vwma": {
      const vol = bars.slice(i + 1 - n, i + 1).map((b) => b.volume);
      return sum(w.map((v, j) => v * vol[j])) / sum(vol);
    }
    case "rma":
      return x
        .slice(n, i + 1)
        .reduce((a, b) => (a * (n - 1) + b) / n, mean(x.slice(0, n)));
    case "linreg": {
      const t = w.map((_, j) => j),
        slope =
          (n * sum(w.map((v, j) => v * j)) - sum(t) * sum(w)) /
          (n * sum(t.map((j) => j * j)) - sum(t) ** 2);
      return m + slope * (n - 1 - mean(t));
    }
    case "hma": {
      const k = Math.floor(Math.sqrt(n));
      if (i < n + k - 2) return NaN;
      const diff = Array.from({ length: k }, (_, j) => {
        const end = i + 2 - k + j;
        return (
          2 * weighted(x.slice(end - Math.floor(n / 2), end)) -
          weighted(x.slice(end - n, end))
        );
      });
      return weighted(diff);
    }
    default:
      throw Error("Unknown reference");
  }
}
const inputs = ["close", "open", "high", "low", "hlc3"] as const;
const studies =
  "sma ema wma rma hma vwma linreg stdev variance mom roc range dev highest lowest".split(
    " ",
  );
const chart = { symbol: "XAUUSD", frame: "1m" };
for (const fn of studies)
  test(
    "corpus · " +
      fn +
      " · 25 source/length variants against independent formulas",
    () => {
      for (const field of inputs)
        for (const n of [2, 5, 9, 14, 21]) {
          const x = bars.map((b) =>
            field === "hlc3" ? (b.high + b.close + b.low) / 3 : b[field],
          );
          const source = [
            "//@version=" + (n % 2 ? 6 : 5),
            'indicator("' + fn + " " + field + " " + n + '", overlay=false)',
            "period = input.int(" + n + ', "Length", minval=1)',
            "studyValue(float src, int length) => ta." +
              fn +
              "(src, length" +
              (fn === "linreg" ? ", 0" : "") +
              ")",
            "x = studyValue(" + field + ", period)",
            'plot(x, "Result", color=color.silver)',
          ].join("\n");
          const plan = compilePine(source),
            actual = plan.run(bars).plots[0].values;
          assert.equal(actual.length, bars.length);
          for (let i = 0; i < bars.length; i++) {
            const expected = reference(fn, x, n, i);
            assert.ok(
              Number.isNaN(expected)
                ? Number.isNaN(actual[i])
                : Math.abs(actual[i] - expected) < 1e-8,
              source + " @ " + i + " " + actual[i] + " vs " + expected,
            );
          }
          assert.deepEqual(
            plan.run(bars.slice(0, 47)).plots[0].values,
            actual.slice(0, 47),
          );
        }
    },
  );
test("corpus · 60 long and short crossover strategies, chronological signals and fills", () => {
  for (const fast of [2, 3, 4, 5, 6])
    for (const slow of [7, 8, 10, 13, 15, 20])
      for (const side of ["long", "short"]) {
        const entry = side === "long" ? "crossover" : "crossunder",
          exit = side === "long" ? "crossunder" : "crossover";
        const code = [
          "//@version=6",
          'strategy("Cross ' + fast + "/" + slow + " " + side + '")',
          "a = ta.sma(close, " + fast + ")",
          "b = ta.sma(close, " + slow + ")",
          "plot(a)",
          "plot(b)",
          "if ta." + entry + "(a, b)",
          '    strategy.entry("A", strategy.' + side + ")",
          "if ta." + exit + "(a, b)",
          '    strategy.close("A")',
        ].join("\n");
        const plan = compilePine(code),
          r = plan.run(bars),
          x = bars.map((b) => b.close);
        const d = x.map(
          (_, i) =>
            (side === "long" ? 1 : -1) *
            (reference("sma", x, fast, i) - reference("sma", x, slow, i)),
        );
        const entryFlags = d.map((x, i) => +(x > 0 && d[i - 1] <= 0)),
          exitFlags = d.map((x, i) => +(x < 0 && d[i - 1] >= 0));
        assert.deepEqual(
          r.signals.map((o) => o.when),
          [entryFlags, exitFlags],
        );
        const report = simulate(bars, r.signals, assumptions);
        assert.ok(report.fills.length);
        assert.equal(
          report.fills[0].opened,
          bars[entryFlags.indexOf(1) + 1].time,
        );
        assert.deepEqual(
          plan.run(bars.slice(0, 52)).signals.map((s) => s.when),
          [entryFlags.slice(0, 52), exitFlags.slice(0, 52)],
        );
      }
});
test("var rolls back, varip survives distinct snapshots, confirmation adds no invented tick", () => {
  const program = compilePine(`//@version=6
indicator("Snapshots")
var int committed = 0
varip int updates = 0
if barstate.isnew
    updates := 0
updates += 1
committed += 1
plot(committed)
plot(updates)
plot(barstate.isrealtime ? 1 : 0)
plot(barstate.isconfirmed ? 1 : 0)
plot(barstate.islastconfirmedhistory ? 1 : 0)
plot(barstate.ishistory ? 1 : 0)
plot(barstate.islast ? 1 : 0)
alertcondition(barstate.isconfirmed and updates > 1, "Close", "Multiple updates")`);
  const journal: Journal = new Map(),
    data = bars.slice(0, 3),
    time = data[2].time;
  const update = (n: number) =>
    program.run(data, { journal, tick: { time, stamp: time * 1000 + n } });
  const last = (r: ReturnType<typeof update>) =>
    r.plots.map((p) => p.values.at(-1));
  assert.deepEqual(last(update(0)), [3, 1, 1, 0, 0, 0, 1]);
  assert.deepEqual(last(update(1)), [3, 2, 1, 0, 0, 0, 1]);
  assert.deepEqual(last(update(1)), [3, 2, 1, 0, 0, 0, 1]);
  assert.throws(() => update(0), /Out-of-order/);
  const confirmed = program.run(data, { journal });
  assert.deepEqual(last(confirmed), [3, 2, 1, 1, 0, 0, 1]);
  assert.deepEqual(
    observedAlerts(undefined, data, false, confirmed.alerts),
    [],
  );
  assert.deepEqual(observedAlerts(time, data, true, confirmed.alerts), []);
  assert.deepEqual(observedAlerts(time, data, false, confirmed.alerts), [
    "Close · Multiple updates",
  ]);
  const next = program.run(bars.slice(0, 4), {
    journal,
    tick: { time: time + 60, stamp: (time + 60) * 1000 },
  });
  assert.deepEqual(last(next), [4, 1, 1, 0, 0, 0, 1]);
  assert.deepEqual(next.plots[1].values, [1, 1, 2, 1]);
  assert.deepEqual(last(program.run(data)), [3, 1, 0, 1, 1, 1, 1]);
});
test("confirmed security outputs align by close and remain invariant to future secondary bars", () => {
  const source = `//@version=6
indicator("Context")
a = request.security("EXNESS:EURUSD", "5", close)
plot(a)
plot(request.security("EURUSD","5",close[1]))
plot(request.security("EURUSD","5",ta.sma(close, 2),gaps=barmerge.gaps_on))
plot(request.security(syminfo.tickerid, timeframe.period, open))`;
  const plan = compilePine(source, chart),
    data = bars.slice(0, 12);
  const higher = bars.filter((_, i) => i % 5 === 0);
  const run = (other: typeof bars, tick?: { stamp: number; time: number }) =>
    plan
      .run(data, {
        secondary: [{ symbol: "EURUSD", frame: "5m", bars: other }],
        tick,
      })
      .plots.map((p) => p.values);
  const out = run(higher),
    a = higher[0].close,
    b = higher[1].close;
  assert.deepEqual(out[0], [NaN, NaN, NaN, NaN, a, a, a, a, a, b, b, b]);
  assert.deepEqual(out[1], [...Array(9).fill(NaN), a, a, a]);
  assert.deepEqual(out[2], [...Array(9).fill(NaN), (a + b) / 2, NaN, NaN]);
  assert.deepEqual(
    out[3],
    data.map((b) => b.open),
  );
  assert.deepEqual(run(higher.slice(0, 2)), out);
  assert.deepEqual(
    run(higher.map((b, i) => (i < 2 ? b : { ...b, high: 5000, close: 5000 }))),
    out,
  );
  const t = data.at(-1)!.time;
  assert.equal(
    run(higher, { time: t, stamp: t * 1000 })[3].at(-1),
    data.at(-2)!.open,
  );
  assert.throws(() => plan.run(data), /Line 3.*authorized history/);
  assert.throws(() => run(higher.slice().reverse()), /unordered/);
  for (const args of [
    '"AAPL","D",close',
    '"EURUSD","5S",close',
    '"EURUSD","5",close,lookahead=barmerge.lookahead_on',
    '"EURUSD","5",close[-1]',
    '"EURUSD","5",request.security("XAUUSD","5",close)',
    '"https://example.org","5",close',
  ]) {
    assert.throws(
      () =>
        compilePine(
          'indicator("Bad")\nplot(request.security(' + args + "))",
          chart,
        ),
      /Line 2/,
    );
  }
});
test("bounded numeric containers, method syntax, typed records, isolated state and guarded edits", () => {
  const source = `//@version=6
indicator("Containers")
type Stats
    float peak
    int count
var Stats item = Stats.new(high, 0)
item.peak := math.max(high, item.peak)
item.count += 1
var array<float> samples = array.new<float>()
array.push(samples, close)
if samples.size() > 3
    samples.shift()
var m = matrix.new<float>(2, 2, 0)
m.set(1, 0, close)
var book = map.new<string, float>()
book.put("record", item.peak)
plot(samples.avg())
plot(samples.get(-1))
plot(matrix.sum(m))
plot(map.get(book, "record"))
plot(item.count)
plot(m.columns())`;
  const plan = compilePine(source),
    r = plan.run(bars);
  for (const [i, b] of bars.entries()) {
    const expected = [
      mean(bars.slice(Math.max(i - 2, 0), i + 1).map((x) => x.close)),
      b.close,
      b.close,
      Math.max(...bars.slice(0, i + 1).map((x) => x.high)),
      i + 1,
      2,
    ];
    assert.deepEqual(
      r.plots.map((p) => p.values[i]),
      expected,
    );
  }
  assert.deepEqual(plan.run(bars), r);
  for (const body of [
    "a=array.new<float>(513)\nplot(a.size())",
    "a=matrix.new<float>(31,31)\nplot(a.rows())",
    "a=map.new<string,float>()\nplot(a.get(0))",
    "a=array.new_int(3,0)\na.push(close)\nplot(a.size())",
    "a=array.new_float()\nplot(a.get(0))",
    "a=array.new_float()\na.pop()\nplot(close)",
    "a=array.from(1,2)\nplot(a.constructor())",
    'a=map.new<string,float>()\na.put("constructor",close)\nplot(a.get("constructor").value)',
    "a=array.new_float()\nplot(a.push(close))",
  ])
    assert.throws(
      () => compilePine('indicator("Error")\n' + body).run(bars),
      /Line [234]/,
    );
});
test("lexical boundaries, legacy spelling and unsupported versions or side effects are explicit", () => {
  const code = 'study("and #AABBCC // or")\nplot(sma(close, 2))';
  assert.equal(lex('"and #AABBCC // or"')[0].kind, "string");
  for (let v = 1; v <= 4; v++) {
    const r = compilePine("//@version=" + v + "\n" + code).run(bars);
    assert.equal(r.title, "and #AABBCC // or");
    assert.equal(r.info.warnings.length, 1);
    assert.equal(r.plots[0].values[1], mean([bars[0].close, bars[1].close]));
  }
  for (const bad of [
    "//@version=7\n" + code,
    'indicator("X")\nplot(1 /* a */)',
    'indicator("X")\nplot(close,style=plot.style_circles)',
    'indicator("X")\nimport other/private/2 as m\nplot(close)',
    'indicator("X")\nbox.new(bar_index,close,bar_index,high,extend=extend.both)\nplot(close)',
  ])
    assert.throws(() => compilePine(bad));
});

test("script drawings and tables stay bounded, recalculate on replay and preserve plot identities", () => {
  const source = `//@version=6
indicator("Objects", overlay=true)
a = plot(high, "Top")
b = plot(low, "Base")
fill(a,b,color.new(color.silver,80))
var table t = table.new(position.top_right, 1, 1)
if barstate.islast
    line.new(bar_index-2, low[2], bar_index, high, width=2)
    label.new(bar_index, close, "Last", color=color.gray)
    box.new(bar_index-1,high,bar_index,low,bgcolor=#80808022)
    table.cell(t,0,0,str.tostring(close))
plot(ta.change(close), style=plot.style_histogram)`;
  const plan = compilePine(source);
  for (const n of [96, 72, 12, 65]) {
    const r = plan.run(bars.slice(0, n));
    assert.deepEqual(r.visuals.fills, [{ a: 0, b: 1, color: "#c0c0c033" }]);
    assert.equal(r.plots[2].style, "histogram");
    assert.deepEqual(
      r.visuals.marks.map((o) => o.kind),
      ["line", "label", "box", "cell"],
    );
    assert.equal(r.visuals.marks[0].points[2], n - 1);
    assert.equal(r.visuals.marks[1].text, "Last");
    assert.equal(
      r.visuals.marks[3].text,
      String(Number(bars[n - 1].close.toPrecision(9))),
    );
  }
  const many = compilePine(
    'indicator("Cap")\nplot(close)\nlabel.new(bar_index,close,"X")\nlabel.new(bar_index,low,"Y")',
  ).run(bars);
  assert.equal(many.visuals.marks.length, 100);
  assert.throws(
    () =>
      compilePine(
        'indicator("Bad")\nplot(close)\nline.new(bar_index,close,bar_index+1,low)',
      ).run(bars),
    /Only current/,
  );
  assert.throws(
    () =>
      compilePine(
        'indicator("Bad")\nplot(close)\nvar t=table.new(position.top_right,1,1)\ntable.cell(t,0,1,"x")',
      ).run(bars),
    /outside declared/,
  );
});
test("private versioned scalar libraries compile, resolve only in workspace and reject ambient access", () => {
  const source =
    '//@version=6\nlibrary("Tools")\nexport twice(float x) => x * 2';
  assert.equal(compilePine(source).run([]).kind, "library");
  const lib = { title: "local/Tools/1", source };
  const code =
    '//@version=6\nindicator("Tools test")\nimport local/Tools/1 as t\nplot(t.twice(close))';
  assert.deepEqual(
    compilePine(code, chart, [lib]).run(bars).plots[0].values,
    bars.map((b) => 2 * b.close),
  );
  assert.throws(() => compilePine(code, chart, []), /missing/);
  assert.throws(() => compilePine(code, chart, [lib, lib]), /ambiguous/);
  assert.throws(
    () => compilePine(code.replace("/1", "/2"), chart, [lib]),
    /missing/,
  );
  assert.throws(
    () => compilePine(code.replace("local/", "outsider/"), chart, [lib]),
    /Only private/,
  );
  for (const body of [
    "fetch(x)",
    "request.security(x)",
    "close",
    "constructor",
    "x.__proto__",
    "globalThis",
    "Math.random()",
    "array.size(x)",
  ])
    assert.throws(() => compilePine(source.replace("x * 2", body)), /Line 3/);
});
test("v6 short circuiting, ternary selection and guarded reads skip inaccessible elements", () => {
  const src = `//@version=6
indicator("Short circuit")
a = array.new_float()
bool x = a.size() > 0 and a.get(0) > 0
bool y = a.size() == 0 or a.get(0) > 0
float z = 2
if x
    z := a.get(0)
if y
    z += 1
else if a.get(0) > 0
    z := 0
plot(x ? a.get(0) : z)
plot(y[1] ? 1 : 0)`;
  const result = compilePine(src).run(bars.slice(0, 3));
  assert.deepEqual(
    result.plots.map((p) => p.values),
    [
      [3, 3, 3],
      [0, 1, 1],
    ],
  );
  assert.throws(
    () => compilePine(src.replace("version=6", "version=5")).run(bars),
    /out of bounds/,
  );
  for (const line of [
    "plot(1 and true)",
    "plot(1 ? 2 : 3)",
    "plot(false+2)",
    "plot(not 3)",
    "hline(close)",
    'if close\n    label.new(bar_index,close,"bad")',
  ])
    assert.throws(
      () => compilePine('//@version=6\nindicator("Bad")\nplot(close)\n' + line),
      /Line 4/,
    );
  for (const order of [
    'strategy.entry("L",strategy.long,2)',
    'strategy.close("L",2)',
    'strategy.entry("L",strategy.long,when=true)',
  ])
    assert.throws(
      () => compilePine('//@version=6\nstrategy("Order")\n' + order),
      /Line 3/,
    );
});
test("sparse windows retain eligible samples without sharing state between runs or call sites", () => {
  const data = [1, 2, 3, 4, 5, 6, 7, 8].map((close, i) => ({
    ...bars[i],
    close,
    open: close,
    high: close + 1,
    low: close - 1,
  }));
  const plan = compilePine(`//@version=6
indicator("Gaps")
x = bar_index == 2 or bar_index == 3 ? na : close
plot(ta.sma(x, 3))
plot(math.sum(x, 3))
plot(ta.wma(x, 3))
plot(ta.stdev(x, 3))
plot(ta.highest(x, 3))
plot(ta.lowest(x, 3))
plot(ta.sma(close, 3))`);
  const out = plan.run(data).plots.map((p) => p.values);
  assert.deepEqual(out[0], [NaN, NaN, NaN, NaN, 8 / 3, 13 / 3, 6, 7]);
  assert.deepEqual(out[1], [NaN, NaN, NaN, NaN, 8, 13, 18, 21]);
  assert.deepEqual(out[2], [
    NaN,
    NaN,
    NaN,
    NaN,
    21 / 6,
    30 / 6,
    38 / 6,
    44 / 6,
  ]);
  assert.ok(Math.abs(out[3][4] - Math.sqrt(26 / 9)) < 1e-12);
  assert.deepEqual(out[4].slice(4), [5, 6, 7, 8]);
  assert.deepEqual(out[5].slice(4), [1, 2, 5, 6]);
  assert.deepEqual(out[6].slice(2), [2, 3, 4, 5, 6, 7]);
  assert.deepEqual(
    plan.run(data.slice(0, 5)).plots.map((p) => p.values),
    out.map((v) => v.slice(0, 5)),
  );
  const sparse = compilePine(
    `//@version=6
indicator("Sparse volume")
plot(request.security("EURUSD","1",ta.sma(volume,2)))`,
    chart,
  );
  const vol = data.map((b, i) => ({
    ...b,
    volume: [1, 3, undefined, undefined, 5, 7, 9, 11][i],
  }));
  assert.deepEqual(
    sparse.run(data, {
      secondary: [{ symbol: "EURUSD", frame: "1m", bars: vol }],
    }).plots[0].values,
    [NaN, 2, 2, 2, 4, 6, 8, 10],
  );
});
test("both map key types support zero-argument size and clear without reading an absent key", () => {
  const r = compilePine(`//@version=6
indicator("Maps")
var a = map.new<string, float>()
var b = map.new<int, int>()
a.put("current",close)
b.put(bar_index,1)
plot(map.size(a))
plot(b.size())
a.clear()
map.clear(b)
plot(a.size())
plot(map.size(b))`).run(bars);
  assert.deepEqual(
    r.plots.map((p) => p.values),
    [1, 1, 0, 0].map((v) => bars.map(() => v)),
  );
});
test("shape and character calls bind bar extremes and absolute prices, respect bounds and replay", () => {
  const plan = compilePine(`//@version=6
indicator("Marks",overlay=true)
plotshape(bar_index == 1, "Event", shape.triangleup, location.belowbar, color.gray, size=size.small)
plotchar(barstate.islast, char="X", location=location.top)
plotshape(bar_index == 2 ? 0 : na, style=shape.diamond,location=location.absolute)`);
  const r = plan.run(bars);
  assert.equal(r.plots.length, 0);
  assert.deepEqual(
    r.visuals.markers.map((m) => [m.index, m.glyph, m.price]),
    [
      [1, "shape.triangleup", bars[1].low],
      [2, "shape.diamond", 0],
      [95, "char:X", bars[95].low],
    ],
  );
  assert.equal(plan.run(bars.slice(0, 2)).visuals.markers.length, 2);
  const src = 'indicator("Marker options",overlay=true)\n';
  assert.equal(
    compilePine(src + "plotshape(true)").run(
      Array.from({ length: 600 }, (_, i) => ({
        ...bars[0],
        time: base + i * 60,
      })),
    ).visuals.markers.length,
    500,
  );
  for (const call of [
    "plotshape(true, style=shape.unknown)",
    'plotchar(true, char="abc")',
    "plotshape(true, offset=1)",
    "if true\n    plotshape(true)",
  ])
    assert.throws(() => compilePine(src + call));
});
test("v6 grouped defaults, typed constants, per-bar colors, hidden references and chart placeholders", () => {
  const plan = compilePine(
    `//@version=6
indicator("Signal split",overlay=true)
const string section = "Appearance"
const int period = 2
const color ink = #424242
const color wash = color.new(ink, 80)
enabled = input.bool(true, title="Show", group=section)
even = bar_index % period == 0
a = plot(even ? close : na,style=plot.style_linebr,color=even ? ink : color.white)
b = plot(hl2,title="Internal",display=display.none,editable=false)
fill(a,b,title="Signal",color=(enabled and even ? wash : na))
alertcondition(even, "Even", "{{exchange}} / {{ticker}}")`,
    chart,
  );
  const result = plan.run(bars.slice(0, 4));
  assert.deepEqual(result.plots[0].values, [
    bars[0].close,
    NaN,
    bars[2].close,
    NaN,
  ]);
  assert.equal(result.plots[0].style, "linebr");
  assert.deepEqual(result.plots[0].colors, [
    "#424242",
    "#ffffff",
    "#424242",
    "#ffffff",
  ]);
  assert.ok(result.plots[1].hidden);
  assert.deepEqual(result.visuals.fills[0].colors, [
    "#42424233",
    "#00000000",
    "#42424233",
    "#00000000",
  ]);
  assert.equal(result.alerts[0].message, "EXNESS / XAUUSD");
  assert.deepEqual(result.alerts[0].when, [1, 0, 1, 0]);
  assert.ok(result.info.warnings.some((w) => w.includes("Appearance")));
  assert.deepEqual(plan.run(bars.slice(0, 2)).visuals.fills[0].colors, [
    "#42424233",
    "#00000000",
  ]);
  assert.deepEqual(plan.run([]).plots[0].colors, []);
  assert.deepEqual(structuredClone(result), result);
  for (const invalid of [
    "const string a = close",
    'const color a = "url(test)"',
    "const int k = close",
    "const int k = 1\nk := 2",
    "const color a = #ffffff\na = 1",
    "plot(close,display=display.status_line)",
    "plot(close,color=true ? color.white : fetch(1))",
    'alertcondition(true,"Test","{{unavailable}}")',
    "plot(input.float(3,group=12))",
  ])
    assert.throws(
      () =>
        compilePine(
          '//@version=6\nindicator("Bad")\n' + invalid + "\nplot(close)",
          chart,
        ),
      /Line/,
    );
});
