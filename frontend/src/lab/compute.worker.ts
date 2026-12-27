import { compilePine } from "./script";
import { simulate } from "./simulation";
import type { Request } from "./jobs";
import { same, type DataSet, type Journal } from "./context";

let compiled: ReturnType<typeof compilePine> | undefined;
const journal: Journal = new Map();
let current: Request | undefined;
function evaluate(secondary: DataSet[]) {
  if (!current || !compiled) throw Error("No program loaded");
  const { bars, tick, settings } = current;
  const strategy = compiled.kind === "strategy";
  const input = strategy && tick ? bars.slice(0, -1) : bars;
  const { signals, ...program } = compiled.run(input, {
    secondary,
    tick: strategy ? undefined : tick,
    journal: strategy ? undefined : journal,
  });
  const report =
    settings && strategy ? simulate(input, signals, settings) : undefined;
  self.postMessage({
    ...program,
    report,
    evaluatedBars: input.length,
    forming: !!tick && !strategy,
  });
  current = undefined;
}
self.onmessage = ({ data }: { data: Request | { secondary: DataSet[] } }) => {
  try {
    if ("secondary" in data) {
      evaluate(data.secondary);
      return;
    }
    current = data;
    compiled ??= compilePine(data.source, data.chart, data.libraries);
    const needs = compiled.needs.filter(
      (q, i, a) => a.findIndex((x) => same(x, q)) === i,
    );
    if (data.bars.length && needs.length) self.postMessage({ needs });
    else evaluate([]);
  } catch (e) {
    current = undefined;
    self.postMessage({
      error: e instanceof Error ? e.message : "Script failed",
    });
  }
};
self.postMessage({ ready: true });
