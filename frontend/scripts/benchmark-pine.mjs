// Run from frontend with node --import tsx scripts/benchmark-pine.mjs.
// Isolated synthetic inputs for CPU timing only. No chart or network access.
import { performance } from "node:perf_hooks";
import { compilePine } from "../src/lab/script.ts";
import {
  sampleCompiler,
  sampleIndicator,
  sampleStrategy,
} from "../src/lab/model.ts";

const bars = Array.from({ length: 5000 }, (_, i) => {
  const close = 50 + Math.sin(i / 17) * 6 + i / 500;
  return {
    time: 1704067200 + i * 60,
    open: close + 0.5,
    high: close + 1.5,
    low: close - 1,
    close,
  };
});
function measure(f) {
  for (let i = 0; i < 3; i++) f();
  const times = Array.from({ length: 11 }, () => {
    const start = performance.now();
    f();
    return performance.now() - start;
  });
  return Number(times.sort((a, b) => a - b)[5].toFixed(2));
}
console.log(process.version, bars.length, "bars, median of 11 warm runs");
for (const source of [sampleCompiler, sampleStrategy, sampleIndicator]) {
  const program = compilePine(source);
  console.log({
    title: program.run([]).title,
    compileMs: measure(() => compilePine(source)),
    executeMs: measure(() => program.run(bars)),
  });
}
