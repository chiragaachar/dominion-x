import type { Bar } from "../domain";
import { closeAt } from "../domain";
export type Plan = {
  rules: Rule[][];
  logic: string[];
  side: string;
  title: string;
};
export type Program = {
  id: string;
  title: string;
  source: string;
  plan?: Plan;
};
export function generate(plan: Plan) {
  const { rules, logic, side, title } = plan;
  return build(rules[0], rules[1], logic[0], logic[1], side, title);
}
export function reproducible(program: Program) {
  if (!program.plan) return false;
  try {
    return generate(program.plan) === program.source;
  } catch {
    return false;
  }
}
export type Feed = { key: string; bars: Bar[] };
export function completed(bars: Bar[], frame: string, now: number) {
  let end = bars.length;
  while (end && closeAt(bars[end - 1].time, frame) > now / 1000) end--;
  return bars.slice(Math.max(0, end - 5000), end);
}
export const sampleIndicator = `//@version=6
indicator("Moving average envelope", overlay=true)
length = input.int(20, "Length", minval=1)
basis = ta.sma(close, length)
distance = 2 * ta.stdev(close, length)
plot(basis, "Basis", linewidth=2)
plot(basis + distance, "Upper", linewidth=1)
plot(basis - distance, "Lower", linewidth=1)`;
export const sampleCompiler = `//@version=6
indicator("Momentum streak", overlay=false)
momentum(float src, int n) =>
    basis = ta.ema(src, n)
    src - basis
length = input.int(14, "Length", minval=1, maxval=500)
delta = momentum(input.source(close, "Source"), length)
var int streak = 0
if delta > 0
    streak := math.max(0, streak) + 1
else if delta < 0
    streak := math.min(0, streak) - 1
else
    streak := 0
plot(streak, "Streak", linewidth=2)
hline(0, "Zero", color=color.new(color.gray, 30))`;
export const sampleStrategy = `//@version=6
strategy("EMA crossover", overlay=true)
fast = ta.ema(close, 9)
slow = ta.ema(close, 21)
plot(fast, "Fast")
plot(slow, "Slow", linewidth=1)
if ta.crossover(fast, slow)
    strategy.entry("L", strategy.long)
if ta.crossunder(fast, slow)
    strategy.close("L")`;
export const sources = [
  "Close",
  "Open",
  "High",
  "Low",
  "HL2",
  "HLC3",
  "SMA",
  "EMA",
  "WMA",
  "RSI",
  "ATR",
  "ROC",
  "Highest high",
  "Lowest low",
  "Number",
];
export type Operand = { kind: string; value: number };
export type Rule = { a: Operand; op: string; b: Operand };
export const ops = [
  "Crosses above",
  "Crosses below",
  "Greater than",
  "Less than",
  "At least",
  "At most",
];
export const defaultRules: Rule[] = ops.slice(0, 2).map((op) => ({
  a: { kind: "EMA", value: 9 },
  op,
  b: { kind: "EMA", value: 21 },
}));
export function build(
  entry: Rule[],
  exit: Rule[],
  join: string,
  leave: string,
  side: string,
  title: string,
) {
  if (
    !["long", "short"].includes(side) ||
    ![join, leave].every((v) => ["All", "Any"].includes(v)) ||
    ![entry, exit].every((r) => r.length >= 1 && r.length <= 5)
  )
    throw Error("Invalid rule selection");
  const series = new Map<string, string>();
  function term({ kind, value }: Operand) {
    const index = sources.indexOf(kind);
    if (index < 0 || !Number.isFinite(value)) throw Error("Invalid series");
    if (index < 6) return kind.toLowerCase();
    if (kind === "Number") return String(value);
    if (!Number.isInteger(value) || value < 1 || value > 500)
      throw Error("Set lengths between 1 and 500");
    const fn =
      kind === "ATR"
        ? "ta.atr(" + value + ")"
        : kind === "Highest high"
          ? "ta.highest(high, " + value + ")"
          : kind === "Lowest low"
            ? "ta.lowest(low, " + value + ")"
            : "ta." + kind.toLowerCase() + "(close, " + value + ")";
    if (!series.has(fn)) series.set(fn, "series" + (series.size + 1));
    return series.get(fn)!;
  }
  function condition(rules: Rule[], logic: string) {
    return rules
      .map(({ a, op, b }) => {
        const l = term(a),
          r = term(b),
          i = ops.indexOf(op);
        if (i < 0) throw Error("Choose a supported condition");
        return i < 2
          ? "ta." + (i ? "crossunder" : "crossover") + "(" + l + ", " + r + ")"
          : "(" + l + " " + [">", "<", ">=", "<="][i - 2] + " " + r + ")";
      })
      .join(logic === "All" ? " and " : " or ");
  }
  const enter = condition(entry, join),
    close = condition(exit, leave);
  const plots = [...series]
    .filter(([fn]) => !/^ta\.(atr|rsi|roc)/.test(fn))
    .slice(0, 8);
  return [
    "//@version=6",
    "strategy(" +
      JSON.stringify(title.trim().slice(0, 60) || "My strategy") +
      ", overlay=true)",
    ...[...series].map(([fn, k]) => k + " = " + fn),
    ...plots.map(([fn, k]) => "plot(" + k + ', "' + fn.slice(3) + '")'),
    "if " + enter,
    '    strategy.entry("Position", strategy.' + side + ")",
    "if " + close,
    '    strategy.close("Position")',
  ].join("\n");
}
