import {
  PriceScaleMode,
  type IChartApi,
  type IPaneApi,
  type Time,
} from "lightweight-charts";

// In Lightweight Charts 5.4 getVisibleRange returns rounded prices for log
// scales, while setVisibleRange consumes logical units. Calibrate from public
// series coordinates so even small FX ranges keep the current log precision.
function logRange(
  pane: IPaneApi<Time>,
  side: string,
  top: number,
  bottom: number,
) {
  const series = pane
    .getSeries()
    .find(
      (s) =>
        s.options().priceScaleId === side && s.priceToCoordinate(1) != null,
    );
  if (!series) return null;
  const zero = series.priceToCoordinate(0),
    one = series.priceToCoordinate(1),
    ten = series.priceToCoordinate(10);
  if (zero == null || one == null || ten == null || ten === one || one === zero)
    return null;
  const decades = Math.round((one - zero) / (ten - one));
  const perPixel = Math.log10(1 + 10 ** decades) / (one - zero);
  const a = (top - zero) * perPixel,
    b = (bottom - zero) * perPixel;
  return { from: Math.min(a, b), to: Math.max(a, b) };
}

export function zoomPriceAxis(
  chart: IChartApi,
  host: HTMLElement,
  event: WheelEvent,
  locked: boolean,
) {
  const rect = host.getBoundingClientRect();
  const x = event.clientX - rect.left;
  if (x < 0 || x >= rect.width) return false;
  const side =
    x < chart.priceScale("left").width()
      ? "left"
      : x >= rect.width - chart.priceScale("right").width()
        ? "right"
        : null;
  if (!side) return false;
  for (const pane of chart.panes()) {
    const bounds = pane.getHTMLElement()?.getBoundingClientRect();
    if (!bounds || event.clientY < bounds.top || event.clientY >= bounds.bottom)
      continue;
    // Consume axis gestures even when locked. They must never reach time zoom.
    event.preventDefault();
    event.stopPropagation();
    if (locked || !event.deltaY) return true;
    const scale = pane.priceScale(side);
    const { invertScale, scaleMargins, mode } = scale.options();
    const height = pane.getHeight();
    const top = height * scaleMargins.top,
      bottom = height - 1 - height * scaleMargins.bottom;
    if (bottom <= top) return true;
    const range =
      mode === PriceScaleMode.Logarithmic
        ? logRange(pane, side, top, bottom)
        : scale.getVisibleRange();
    if (!range) return true;
    const { from, to } = range;
    const ratio = (event.clientY - bounds.top - top) / (bottom - top);
    const anchor = from + (to - from) * (invertScale ? ratio : 1 - ratio);
    const delta =
      event.deltaY *
      (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1);
    const factor = Math.exp(Math.max(-0.6, Math.min(0.6, delta * 0.0015)));
    const low = anchor + (from - anchor) * factor,
      high = anchor + (to - anchor) * factor;
    const maximum = mode === PriceScaleMode.Logarithmic ? 35 : 1e18;
    if (
      Number.isFinite(low + high) &&
      high - low > Math.max(1e-12, Math.abs(anchor) * 1e-12) &&
      Math.max(Math.abs(low), Math.abs(high)) < maximum
    )
      scale.setVisibleRange({ from: low, to: high });
    return true;
  }
  return false;
}
