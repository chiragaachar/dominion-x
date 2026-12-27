// Only chart-owned data crosses this boundary. Scripts never select URLs,
// pass tokens or issue requests themselves.
import { closeAt, frames, period, symbols, type Bar } from "../domain";
export type Market = { symbol: string; frame: string };
export type Need = Market & { intrabar?: boolean; line: number };
export type DataSet = Market & { bars: Bar[] };
export type Snapshot = { stamp: number; time: number };
export type BarMemory = {
  before: number[];
  after: number[];
  stamp: number;
  first: boolean;
};
export type Journal = Map<number, BarMemory>;
export type Evaluation = {
  tick?: Snapshot;
  journal?: Journal;
  secondary?: DataSet[];
};
export type Flags = {
  last: boolean;
  confirmed: boolean;
  realtime: boolean;
  fresh: boolean;
  lastHistory: boolean;
  lastIndex: number;
  prior: number[];
  objects: Map<number, number[] | Map<string, number>>;
  remaining: number;
  windows: Map<
    number,
    { samples: Float64Array; count: number; next: number; last: number }
  >;
};

export function marketFor(
  symbol: string,
  interval: string,
  chart: Market,
): Market {
  const s = symbol === "" ? chart.symbol : symbol.replace(/^EXNESS:/, "");
  if (!symbols.includes(s))
    throw Error("Symbol unavailable. Use a configured Exness symbol");
  let f = chart.frame;
  if (interval) {
    if (/^\d+$/.test(interval)) {
      const mins = Number(interval);
      f = mins >= 60 && mins % 60 === 0 ? mins / 60 + "h" : mins + "m";
    } else {
      const m = interval.match(/^(\d*)([SDWM])$/);
      if (!m) throw Error("Use a supported Pine interval such as 15, 60 or D");
      f = (m[1] || "1") + (m[2] === "M" ? "M" : m[2].toLowerCase());
    }
  }
  if (
    !frames.includes(f) ||
    !frames.includes(chart.frame) ||
    period(f) < period(chart.frame)
  )
    throw Error("Only configured equal or higher intervals are supported");
  return { symbol: s, frame: f };
}
export function same(a: Market, b: Market) {
  return a.symbol === b.symbol && a.frame === b.frame;
}
export function validated(bars: Bar[]) {
  if (!Array.isArray(bars) || !bars.length || bars.length > 5000)
    throw Error("Requested history unavailable or outside the 5,000 bar limit");
  bars.forEach((b, i) => {
    if (
      !Number.isSafeInteger(b.time) ||
      b.time < 0 ||
      (i && b.time <= bars[i - 1].time) ||
      ![b.open, b.high, b.low, b.close].every(Number.isFinite) ||
      b.low > Math.min(b.open, b.close) ||
      b.high < Math.max(b.open, b.close)
    )
      throw Error("Invalid or unordered candles");
  });
  return bars;
}
export type Field =
  "open" | "high" | "low" | "close" | "volume" | "hl2" | "hlc3" | "ohlc4";
export type Query = Need & {
  field: Field;
  offset: number;
  gaps: boolean;
  average?: "ta.sma" | "ta.ema";
  length: number;
};
function point(b: Bar, k: Field) {
  if (k === "hl2") return (b.high + b.low) / 2;
  if (k === "hlc3") return (b.high + b.low + b.close) / 3;
  if (k === "ohlc4") return (b.open + b.high + b.low + b.close) / 4;
  return b[k] ?? NaN;
}
// Linear merge by *close* time, including calendar month boundaries. Ignore
// secondary observations that have not closed by the chart's evaluation time.
export function align(
  q: Query,
  chart: Market,
  bars: Bar[],
  options: Evaluation,
) {
  if (!bars.length) return [];
  const raw = same(q, chart)
    ? bars
    : options.secondary?.find((s) => same(s, q))?.bars;
  if (!raw?.length)
    throw Error("No authorized history for " + q.symbol + " · " + q.frame);
  const cutoff = (b: Bar) =>
    options.tick?.time === b.time
      ? Math.floor(options.tick.stamp / 1000)
      : closeAt(b.time, chart.frame);
  const last = cutoff(bars.at(-1)!);
  const other = validated(raw).filter((b) => closeAt(b.time, q.frame) <= last);
  if (!other.length)
    throw Error(
      "No confirmed " + q.symbol + " · " + q.frame + " candles in range",
    );
  const values = other.map((b) => point(b, q.field));
  if (q.field === "volume" && !values.some(Number.isFinite))
    throw Error("Requested tick volume unavailable");
  if (q.average) {
    const samples = new Float64Array(q.length);
    let total = 0,
      count = 0,
      ema = NaN;
    values.forEach((v, i) => {
      if (Number.isFinite(v)) {
        const k = count++ % q.length;
        total += v - samples[k];
        samples[k] = v;
        ema = Number.isFinite(ema) ? ema + (2 / (q.length + 1)) * (v - ema) : v;
      }
      values[i] =
        q.average === "ta.ema"
          ? ema
          : count >= q.length
            ? total / q.length
            : NaN;
    });
  }
  let j = -1;
  return bars.map((b) => {
    const t = cutoff(b),
      old = j;
    while (j + 1 < other.length && closeAt(other[j + 1].time, q.frame) <= t)
      j++;
    if (
      q.gaps &&
      (j === old || j < 0 || closeAt(other[j].time, q.frame) <= b.time)
    )
      return NaN;
    return values[j - q.offset] ?? NaN;
  });
}
// Notify only for a previously observed developing bar, never on a chart
// load, replay or recomputation of old history.
export function observedAlerts(
  previous: number | undefined,
  bars: Bar[],
  forming: boolean | undefined,
  events: { title: string; message: string; when: number[] }[],
) {
  if (previous === undefined) return [];
  const i = bars.findIndex((b) => b.time === previous);
  if (i < 0 || (forming && i === bars.length - 1)) return [];
  return events
    .filter((e) => !!e.when[i])
    .map((e) =>
      e.message === e.title ? e.title : e.title + " · " + e.message,
    );
}
