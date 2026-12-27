// Read local reference data only. No downloads, embedded data or execution
// of scripts from a fixture. See docs/PINE_COMPATIBILITY.md for provenance.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { compilePine } from "../src/lab/script.ts";
const load = (name) =>
  JSON.parse(
    readFileSync(join(process.argv[2], name + "-btcusdt.json"), "utf8"),
  );
let checked = 0,
  mismatches = 0;
function compare(dataset, key, reference, body) {
  const bars = dataset.candles.map(
    ({ openTime, open, high, low, close, volume }) => ({
      time: openTime / 1000,
      open,
      high,
      low,
      close,
      volume,
    }),
  );
  const output = compilePine(
    '//@version=6\nindicator("Reference check")\n' + body,
  ).run(bars);
  const start =
    dataset.checkFrom ?? dataset.checkFromBarIndex - dataset.firstBarIndex;
  const values = output.plots[0].values.slice(start);
  const expected = reference[key];
  assert.equal(values.length, expected.length);
  let maxError = 0,
    failed = 0;
  for (const [i, x] of values.entries()) {
    const y = expected[i];
    checked++;
    if (y === null) {
      if (!Number.isNaN(x)) failed++;
      continue;
    }
    assert.equal(typeof y, "number");
    if (!Number.isFinite(x)) {
      failed++;
      continue;
    }
    const error = Math.abs(x - y);
    maxError = Math.max(error, maxError);
    // Variance has greater sensitivity to accumulated rounding
    // than the other observed series. Report its absolute errors separately.
    if (error > (key.startsWith("variance ") ? 0.0001 : 0.000001)) failed++;
  }
  console.log(key, { points: values.length, failed, maxError });
  mismatches += failed;
}
const continuous = load("ta-coverage"),
  top = continuous.probes.covTop.tv;
for (const [key, formula] of Object.entries({
  atr: "ta.atr(14)",
  tr: "ta.tr",
  trT: "ta.tr(true)",
  bs: "ta.barssince(close > open)",
  vw: "ta.valuewhen(close > open,close,1)",
  rma: "ta.rma(close,14)",
  macd: "a",
  macdS: "b",
  macdH: "c",
  cumA: "ta.cum(time >= " + Date.UTC(2026, 9, 3) + " ? close - open : na)",
}))
  compare(
    continuous,
    key,
    top,
    (key.startsWith("macd") ? "[a,b,c] = ta.macd(close,12,26,9)\n" : "") +
      "plot(" +
      formula +
      ")",
  );
const sparse = load("na-window");
assert.ok(Number.isSafeInteger(sparse.firstBarIndex));
for (const [key, pattern] of Object.entries({
  g: "7 == 0",
  h: "3 == 0",
  r: "11 < 3",
})) {
  const header =
    "s = (bar_index + " +
    sparse.firstBarIndex +
    ") % " +
    pattern +
    " ? na : close\n";
  for (const op of [
    "sma",
    "sum",
    "wma",
    "variance",
    "dev",
    ...(key === "r" ? [] : ["vwma", "stdev"]),
  ]) {
    compare(
      sparse,
      op + " " + key,
      sparse.tv,
      header + "plot(" + (op === "sum" ? "math." : "ta.") + op + "(s,5))",
    );
  }
}
assert.equal(checked, 828);
console.log({ checked, mismatches });
if (mismatches) process.exitCode = 1;
