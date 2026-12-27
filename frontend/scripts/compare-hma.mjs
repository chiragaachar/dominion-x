// Optional external fixture. No third-party candles, implementation or
// reference output is bundled in the application or committed to this repo.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { compile } from "../src/lab/script.ts";
const fixture = JSON.parse(readFileSync(process.argv[2], "utf8"));
const bars = fixture.bars.map(([t, open, high, low, close, volume]) => ({
  time: t / 1000,
  open,
  high,
  low,
  close,
  volume,
}));
assert.equal(bars.length, 100);
for (const version of [4, 5, 6])
  for (const n of [8, 21]) {
    const code =
      "//@version=" +
      version +
      "\n" +
      (version === 4 ? "study" : "indicator") +
      '("HMA")\nplot(' +
      (version === 4 ? "" : "ta.") +
      "hma(close," +
      n +
      "))";
    const result = compile(code, bars).plots[0].values;
    const expected = fixture.tv[version]["hma" + n];
    assert.equal(expected.length, bars.length);
    const first = n + Math.floor(Math.sqrt(n)) - 2;
    const errors = expected
      .slice(first)
      .map((x, i) => Math.abs(x - result[first + i]));
    const max = Math.max(...errors);
    console.log({ version, n, first, count: errors.length, max });
    if (!(max < 1e-7)) process.exitCode = 1;
  }
