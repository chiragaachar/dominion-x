import { applyTick, Bar, Quote } from "./domain";

// Keep one complete OHLC snapshot per event second until the chart consumes
// the batch. The short window also covers React merging adjacent renders.
export type QuoteWindow = Quote & { seconds: Quote[] };

// A second snapshot can widen the range without changing its last trade.
export function advancesBar(prev: Quote | undefined, q: Quote) {
  if (!prev || q.stamp > prev.stamp) return true;
  if (q.stamp < prev.stamp) return false;
  return (
    q.price !== prev.price ||
    !!(
      q.bar &&
      (q.bar.high > (prev.bar?.high ?? prev.price) ||
        q.bar.low < (prev.bar?.low ?? prev.price))
    )
  );
}

export function appendQuote(
  prev: QuoteWindow | undefined,
  q: Quote,
): QuoteWindow {
  if (
    prev &&
    !advancesBar(prev, q) &&
    (q.stamp < prev.stamp || q.ask === prev.ask)
  )
    return prev;
  const time = Math.floor(q.stamp / 1000);
  const seconds = prev
    ? prev.seconds.filter(
        (v) =>
          v.stamp >= q.stamp - 20000 && Math.floor(v.stamp / 1000) !== time,
      )
    : [];
  const same = !!prev && Math.floor(prev.stamp / 1000) === time;
  const last = same ? prev.bar : undefined;
  const bar = {
    time,
    open: q.bar?.open ?? last?.open ?? q.price,
    high: Math.max(q.price, q.bar?.high ?? q.price, last?.high ?? q.price),
    low: Math.min(q.price, q.bar?.low ?? q.price, last?.low ?? q.price),
    close: q.price,
  };
  const next = { ...q, bar };
  return { ...next, seconds: [...seconds, next] };
}

export function applyUpdates(bars: Bar[], updates: Quote[], frame: string) {
  return updates.reduce((a, q) => applyTick(a, q, frame), bars);
}

// History supplies the opening price and any confirmed volume. If a live
// tick arrived during the request, keep the stream close and both extrema.
export function mergeHistory(current: Bar[], page: Bar[], liveFrom = Infinity) {
  if (!page.length) return current;
  if (!current.length) return page;
  // Once the page includes a later candle the earlier close is confirmed.
  // A pre-disconnect tick may have missed the last trade of that candle.
  const developing = page[page.length - 1].time;
  const byTime = new Map(current.map((b) => [b.time, b]));
  for (const bar of page) {
    const recent = byTime.get(bar.time);
    byTime.set(
      bar.time,
      recent && bar.time === developing && bar.time >= liveFrom
        ? {
            ...bar,
            high: Math.max(bar.high, recent.high),
            low: Math.min(bar.low, recent.low),
            close: recent.close,
          }
        : bar,
    );
  }
  return [...byTime.values()].sort((a, b) => a.time - b.time);
}
