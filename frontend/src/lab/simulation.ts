import type { Bar } from "../domain";
import type { Signal } from "./script";
export type Side = 1 | -1;
export const assumptions = {
  capital: 10000,
  units: 1,
  spread: 0,
  slippage: 0,
  commission: 0,
  stop: 0,
  target: 0,
  from: "",
  to: "",
};
export type Settings = typeof assumptions;
type Holding = {
  entry: number;
  opened: number;
  side: Side;
  units: number;
  id: string;
};
export type Fill = Holding & {
  exit: number;
  closed: number;
  net: number;
  reason: string;
};
export type Report = {
  net: number;
  unrealized: number;
  fees: number;
  drawdown: number;
  equity: number[];
  fills: Fill[];
  open?: Holding;
  first: number;
  last: number;
  wins: number;
  bars: number;
};
const finite = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1e12;
export function simulate(bars: Bar[], signals: Signal[], s: Settings): Report {
  if (
    ![
      s.capital,
      s.units,
      s.spread,
      s.slippage,
      s.commission,
      s.stop,
      s.target,
    ].every(finite) ||
    !s.capital ||
    !s.units ||
    s.stop >= 100 ||
    s.target >= 100
  )
    throw Error(
      "Use positive capital and units, non-negative costs and exits below 100%.",
    );
  const start = s.from ? Date.parse(s.from + "T00:00Z") / 1000 : -Infinity,
    end = s.to ? Date.parse(s.to + "T00:00Z") / 1000 + 86400 : Infinity;
  if (!(start < end)) throw Error("Check the UTC dates.");
  if (signals.some((x) => x.when.length !== bars.length))
    throw Error("Signal length differs from price history");
  let cash = s.capital,
    peak = cash,
    drawdown = 0,
    fees = 0,
    wins = 0,
    first = -1,
    last = -1,
    open: Holding | undefined;
  const fills: Fill[] = [],
    equity: number[] = [];
  const close = (mark: number, time: number, reason: string) => {
    if (!open) return;
    const exit = mark - s.slippage * open.side;
    if (exit <= 0) throw Error("Slippage exceeds fill price");
    const gross = (exit - open.entry) * open.units * open.side,
      net = gross - 2 * s.commission;
    cash += gross - s.commission;
    fees += s.commission;
    fills.push({ ...open, net, exit, closed: time, reason });
    if (net > 0) wins++;
    open = undefined;
  };
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    if (
      !Number.isFinite(b.time) ||
      (i && b.time <= bars[i - 1].time) ||
      ![b.open, b.high, b.low, b.close].every((v) => finite(v) && v > 0) ||
      b.low > Math.min(b.open, b.close) ||
      b.high < Math.max(b.open, b.close)
    )
      throw Error("Unusable or unordered OHLC history");
    if (b.time < start || b.time >= end) continue;
    if (first === -1) first = i;
    last = i;
    // Bid OHLC. Buy at ask, sell at bid. React to the preceding completed candle.
    if (i > first)
      for (const order of signals) {
        if (!order.when[i - 1]) continue;
        if (!order.side) {
          if (open?.id === order.id)
            close(b.open + (open.side < 0 ? s.spread : 0), b.time, "Signal");
        } else if (open?.side !== order.side) {
          if (open)
            close(b.open + (open.side < 0 ? s.spread : 0), b.time, "Reversal");
          if (cash <= s.commission) continue;
          const entry =
            b.open + (order.side > 0 ? s.spread : 0) + s.slippage * order.side;
          if (entry <= 0) throw Error("Slippage exceeds fill price");
          open = {
            id: order.id,
            side: order.side,
            entry,
            opened: b.time,
            units: s.units,
          };
          cash -= s.commission;
          fees += s.commission;
        }
      }
    if (open) {
      const { entry, side } = open,
        offset = side < 0 ? s.spread : 0,
        mark = b.open + offset;
      const stop = entry * (1 - (side * s.stop) / 100),
        target = entry * (1 + (side * s.target) / 100);
      if (s.stop && (mark - stop) * side <= 0) close(mark, b.time, "Gap stop");
      else if (s.target && (mark - target) * side >= 0)
        close(mark, b.time, "Gap target");
      else if (
        s.stop &&
        (side === 1 ? b.low : b.high + offset) * side <= stop * side
      )
        close(stop, b.time, "Stop");
      else if (
        s.target &&
        (side === 1 ? b.high : b.low + offset) * side >= target * side
      )
        close(target, b.time, "Target");
    }
    const value =
      cash +
      (open
        ? (b.close + (open.side < 0 ? s.spread : 0) - open.entry) *
          open.units *
          open.side
        : 0);
    if (!Number.isFinite(value)) throw Error("Invalid equity");
    peak = Math.max(peak, value);
    drawdown = Math.max(drawdown, ((peak - value) / peak) * 100);
    equity.push(value);
  }
  if (equity.length < 2)
    throw Error(
      "At least two completed candles in the selected period are required.",
    );
  return {
    fills,
    equity,
    net: fills.reduce((sum, f) => sum + f.net, 0),
    drawdown,
    fees,
    wins,
    open,
    unrealized: equity.at(-1)! - cash,
    first: bars[first].time,
    last: bars[last].time,
    bars: equity.length,
  };
}
export type Paper = { cash: number; open?: Holding; fills: Fill[] };
export const initialPaper = (): Paper => ({ cash: 10000, fills: [] });
export type Market = { bid: number; ask: number; time: number };
export function paperOrder(
  account: Paper,
  q: Market,
  side: Side | 0,
  units: number,
): Paper {
  if (
    !finite(q.ask) ||
    !finite(q.bid) ||
    q.ask < q.bid ||
    q.bid <= 0 ||
    !Number.isFinite(q.time) ||
    !finite(units) ||
    units <= 0
  )
    throw Error("Check quotes and quantity.");
  const p = account.open;
  if (side) {
    if (p) throw Error("Close the existing simulated position first.");
    const entry = side === 1 ? q.ask : q.bid;
    if (units * entry > account.cash)
      throw Error("Trade exceeds the available 1× balance.");
    return {
      ...account,
      open: { side, entry, units, opened: q.time, id: "Manual" },
    };
  }
  if (!p || p.units < units || q.time < p.opened)
    throw Error("Select a valid size up to the open quantity.");
  const exit = p.side === 1 ? q.bid : q.ask,
    net = (exit - p.entry) * units * p.side;
  const remaining = Number((p.units - units).toPrecision(12));
  return {
    cash: account.cash + net,
    ...(remaining > 1e-12 ? { open: { ...p, units: remaining } } : {}),
    fills: [
      { ...p, units, closed: q.time, exit, net, reason: "Manual" },
      ...account.fills,
    ].slice(0, 100),
  };
}
