import { lineStyle, sourceValue } from "./appearance";
import { useEffect, useRef, useState, useMemo, useCallback } from "react";
import {
  createChart,
  BarSeries,
  AreaSeries,
  BaselineSeries,
  LineSeries,
  CandlestickSeries,
  HistogramSeries,
  ColorType,
  PriceScaleMode,
  type IChartApi,
  type ISeriesApi,
  type Time,
  type UTCTimestamp,
  type Logical,
} from "lightweight-charts";
import {
  Bar,
  Cell,
  Pref,
  Point,
  Quote,
  Series,
  Shape,
  bucket,
  closeAt,
  duration,
  ha,
  overlays,
  volumeStudies,
  period,
  stamp,
} from "./domain";
import {
  RadioTower,
  RefreshCw,
  Eye,
  EyeOff,
  X,
  Settings,
  ChevronUp,
  ChevronDown,
  RotateCcw,
  Minus,
  Camera,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { fillBand, Band } from "./cloudBand";
import { drawing, dist, newDrawing, snap, stretch, XY } from "./drawing";
import { QuoteWindow, applyUpdates, mergeHistory } from "./stream";
import { get, api } from "./cloud";
type Main =
  | ISeriesApi<"Candlestick">
  | ISeriesApi<"Line">
  | ISeriesApi<"Bar">
  | ISeriesApi<"Area">
  | ISeriesApi<"Baseline">;
export type Replay = {
  digits?: number;
  bars: Bar[];
  start: number;
  end: number;
  run: boolean;
  speed: number;
};
type Props = {
  index: number;
  active: boolean;
  cell: Cell;
  onStudies: (studies: Cell["studies"]) => void;
  editStudy: (id: string) => void;
  settings: () => void;
  searchSymbol: () => void;
  p: Pref;
  activate: () => void;
  quote?: QuoteWindow;
  previous?: number;
  inspect: boolean;
  dismissInspector: () => void;
  maximize?: () => void;
  focusedPane: boolean;
  notify: (message: string) => void;
  state: string;
  now: number;
  tool: string;
  magnet: boolean;
  hidden: boolean;
  locked: boolean;
  selected: string;
  select: (id: string) => void;
  save: (s: Shape[]) => void;
  replay: Replay | null;
  pick: boolean;
  onReplay: (r: Replay) => void;
  bindRange: (fn: (days: number) => boolean) => void;
  register: (fn: () => void) => void;
};
const ts = (t: number) => t as UTCTimestamp;
const bus = typeof window !== "undefined" ? new EventTarget() : null;
export default function Chart(props: Props) {
  const { cell, p, active, quote, index, replay, now, tool, state } = props,
    { frame, symbol, type } = cell;
  const host = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    chart = useRef<IChartApi | null>(null),
    main = useRef<Main | null>(null);
  const [history, setHistory] = useState<Bar[]>([]),
    [sources, setSources] = useState<Record<string, Bar[]>>({}),
    [message, setMessage] = useState("Loading history…"),
    [hover, setHover] = useState<Bar>(),
    [ready, setReady] = useState(0),
    [issue, setIssue] = useState("");
  const [collapsed, collapse] = useState(false);
  const [context, menu] = useState<{
    x: number;
    y: number;
    point: Point;
  } | null>(null);
  useEffect(() => {
    if (!context) return;
    const dismiss = () => menu(null);
    const outside = (e: PointerEvent) => {
      if (!(e.target as Element).closest(".chartMenu")) dismiss();
    };
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", dismiss);
    window.addEventListener("resize", dismiss);
    window.addEventListener("wheel", dismiss);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", dismiss);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("wheel", dismiss);
    };
  }, [context]);
  const screenshot = useRef(() => {});
  const [digits, setDigits] = useState(5);
  const bars = useMemo(
    () => (replay ? replay.bars.slice(0, replay.end) : history),
    [replay, history],
  );
  const view = useMemo(
    () => (type === "Heikin Ashi" ? ha(bars) : bars),
    [bars, type],
  );
  const live = useRef(props);
  live.current = props;
  const raw = useRef(bars),
    shown = useRef(view);
  raw.current = bars;
  shown.current = view;
  const draft = useRef<Shape | null>(null),
    drag = useRef<{
      s: Shape;
      from: Point;
      handle: number;
      create: boolean;
    } | null>(null);
  const repaint = useRef(() => {}),
    older = useRef(() => {}),
    first = useRef(true),
    prepend = useRef(0);
  const shapes = p.draw[symbol] || [];
  const [readings, setReadings] = useState<{
    key: string;
    results: Series[][];
    bars: Bar[];
  } | null>(null);
  const studyKey = JSON.stringify(
      cell.studies.filter(
        (x) => x.show && (!x.visibleFrame || x.visibleFrame === frame),
      ),
    ),
    sourceKey = cell.studies
      .filter((x) => x.show && x.frame && x.frame !== frame)
      .map((x) => x.frame)
      .sort()
      .join(",");
  const playing = !!replay;
  const precision =
    p.pricePrecision < 0
      ? (replay?.digits ?? quote?.digits ?? digits)
      : p.pricePrecision;
  const precisionRef = useRef(precision);
  precisionRef.current = precision;
  const bands = useRef<Band[]>([]);
  const isLive = state === "Live";
  const lastUpdate = useRef<Quote | undefined>(undefined),
    refresh = useRef(() => {}),
    duringLoad = useRef<number>(Infinity);
  const [retry, retryLoad] = useState(0);
  useEffect(() => {
    if (playing) return;
    let stop = false,
      busy = false,
      done = false,
      again = false;
    const load = async (more = false) => {
      if (stop || (more && done)) return;
      if (busy) {
        if (!more) again = true;
        return;
      }
      if (!api) {
        setMessage("Market data unavailable");
        return;
      }
      busy = true;
      if (!more) {
        duringLoad.current = lastUpdate.current
          ? bucket(lastUpdate.current.stamp / 1000, frame)
          : Infinity;
        if (!raw.current.length) setMessage("Loading history…");
      }
      try {
        const before = more ? raw.current[0]?.time : undefined;
        const res = await get(
          "/history?symbol=" +
            symbol +
            "&interval=" +
            frame +
            (before ? "&before=" + before : ""),
        );
        if (stop) return;
        const a: Bar[] = res.bars.filter(
          (b: Bar) => !before || b.time < before,
        );
        if (res.digits != null) setDigits(res.digits);
        if (more) {
          if (!a.length) done = true;
          prepend.current = a.length;
          setHistory((v) => [...a, ...v]);
        } else {
          const liveFrom = duringLoad.current;
          setHistory((v) => mergeHistory(v, a, liveFrom));
          setMessage(a.length ? "" : "No history for this interval");
          if (!live.current.quote && res.digits == null && a.length)
            setDigits(
              Math.min(
                10,
                Math.max(
                  ...a.flatMap((b) =>
                    [b.open, b.high, b.low, b.close].map(
                      (v) => String(v).split(".")[1]?.length || 0,
                    ),
                  ),
                ),
              ),
            );
        }
      } catch (e) {
        if (!stop)
          setMessage(
            e instanceof Error && e.message === "Request limit reached"
              ? e.message
              : "Market data unavailable",
          );
      } finally {
        busy = false;
        if (again && !stop) {
          again = false;
          void load();
        }
      }
    };
    older.current = () => {
      if (raw.current.length) void load(true);
    };
    refresh.current = () => void load();
    void load();
    return () => {
      stop = true;
    };
  }, [symbol, frame, playing, retry]);
  const hadLive = useRef(isLive);
  useEffect(() => {
    if (isLive && !hadLive.current && !playing) refresh.current();
    hadLive.current = isLive;
  }, [isLive, playing]);
  useEffect(() => {
    if (
      !quote ||
      !isLive ||
      playing ||
      quote.symbol !== symbol ||
      Date.now() - quote.stamp > 20000
    )
      return;
    const prev = lastUpdate.current;
    const updates = quote.seconds.filter(
      (q) =>
        !prev ||
        q.stamp > prev.stamp ||
        (q.stamp === prev.stamp && q.price !== prev.price),
    );
    if (!updates.length) return;
    lastUpdate.current = updates.at(-1);
    duringLoad.current = Math.min(
      duringLoad.current,
      bucket(updates[0].stamp / 1000, frame),
    );
    setHistory((a) => applyUpdates(a, updates, frame));
    setMessage("");
  }, [quote, frame, symbol, playing, isLive]);
  const lastTime = bars.at(-1)?.time,
    firstTime = bars[0]?.time;
  // Fetch a replay window once. The worker can only project completed
  // source bars through the current cursor, including after a restart.
  const windowEnd = replay?.bars.at(-1)?.time ?? lastTime;
  const cutoff = playing && lastTime ? closeAt(lastTime, frame) : now / 1000;
  const sourcePlan = JSON.stringify(
    !sourceKey || !windowEnd
      ? []
      : [...new Set(sourceKey.split(","))].map((f) => {
          const end = closeAt(windowEnd, frame);
          return [f, bucket(playing ? end : Math.min(end, cutoff), f)];
        }),
  );
  const loaded = useRef<Record<string, Bar[]>>({});
  useEffect(() => {
    let stop = false;
    const plan = JSON.parse(sourcePlan) as [string, number][];
    for (const f of Object.keys(loaded.current))
      if (!plan.some(([k]) => k === f)) delete loaded.current[f];
    if (!plan.length) {
      setSources({});
      return;
    }
    for (const [f, end] of plan) {
      void (async () => {
        let before = end,
          a: Bar[] = [];
        const existing = loaded.current[f] || [];
        for (let i = 0; i < 12; i++) {
          const { bars: part } = await get(
            "/history?symbol=" +
              symbol +
              "&interval=" +
              f +
              "&before=" +
              before,
          );
          if (stop || !part.length) break;
          const page = part.filter((b: Bar) => closeAt(b.time, f) <= before);
          if (!page.length || page[0].time >= before) break;
          a = [...page, ...a];
          before = a[0].time;
          if (
            existing.length &&
            before <= existing.at(-1)!.time &&
            existing[0].time <= (firstTime ?? before) - 60 * period(f)
          ) {
            a = mergeHistory(existing, a);
            break;
          }
          if (firstTime && before <= firstTime - 60 * period(f)) break;
        }
        if (!stop) {
          loaded.current[f] = a;
          setSources({ ...loaded.current });
        }
      })().catch(() => {
        if (!stop) {
          delete loaded.current[f];
          setSources({ ...loaded.current });
          setIssue("Indicator history unavailable");
        }
      });
    }
    return () => {
      stop = true;
    };
  }, [sourcePlan, firstTime, symbol]);
  const xy = useCallback((q: Point): XY => {
    const a = raw.current,
      tscale = chart.current!.timeScale();
    let lo = 0,
      hi = a.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (a[m].time < q.t) lo = m + 1;
      else hi = m;
    }
    let u = lo;
    if (a.length && q.t !== a[lo]?.time) {
      const b = a[lo - 1] || a[0];
      u =
        (lo ? lo - 1 : 0) +
        (q.t - b.time) /
          (lo && a[lo] ? a[lo].time - b.time : period(live.current.cell.frame));
    }
    return {
      x: tscale.logicalToCoordinate(u as Logical) ?? NaN,
      y: main.current!.priceToCoordinate(q.p) ?? NaN,
    };
  }, []);
  const findDrawing = useCallback(
    (at: XY) => {
      const v = live.current,
        end = raw.current.at(-1);
      if (v.locked || v.hidden || !end || !v.p.draw[v.cell.symbol]?.length)
        return;
      const ctx = canvas.current!.getContext("2d")!,
        { width, height } = chart.current!.paneSize();
      const hit = [...v.p.draw[v.cell.symbol]]
        .reverse()
        .find(
          (d) =>
            !d.hidden &&
            (!d.frame || d.frame === v.cell.frame) &&
            (!v.replay || d.points.every((pt) => pt.t <= end.time)) &&
            drawing(ctx, d, xy, width, height, false, at),
        );
      repaint.current();
      return hit;
    },
    [xy],
  );
  function point(a: XY, magnet = false) {
    const u = chart.current!.timeScale().coordinateToLogical(a.x) ?? 0,
      i = Math.round(u),
      b = raw.current,
      bar = b[i],
      price = main.current!.coordinateToPrice(a.y) ?? 0;
    return {
      t:
        bar?.time ??
        ((i < 0 ? b[0]?.time : b.at(-1)?.time) || 0) +
          (i < 0 ? i : i - b.length + 1) * period(frame),
      p: bar && magnet ? snap(price, bar) : Number(price),
    };
  }
  useEffect(() => {
    const node = host.current!,
      overlay = canvas.current!;
    const ch = createChart(node, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: p.bg },
        textColor: "#a0a0a0",
        fontFamily: "IBM Plex Mono",
        fontSize: 11,
        panes: { separatorColor: "#737373", enableResize: true },
      },
      rightPriceScale: { borderVisible: false },
      timeScale: {
        timeVisible: true,
        secondsVisible: frame.endsWith("s"),
        rightOffset: 6,
        borderVisible: false,
        barSpacing: 8,
      },
      crosshair: { mode: 0 },
      localization: {
        timeFormatter: (t: Time) => stamp(Number(t), p.zone, true),
      },
    });
    chart.current = ch;
    const side = p.scaleSide.toLowerCase(),
      config = { priceScaleId: side };
    const series: Main =
      type === "OHLC bars" || type === "HLC bars"
        ? ch.addSeries(BarSeries, {
            ...config,
            openVisible: type === "OHLC bars",
          })
        : type === "Area"
          ? ch.addSeries(AreaSeries, config)
          : type === "Baseline"
            ? ch.addSeries(BaselineSeries, config)
            : ["Line", "Line with markers", "Step line"].includes(type)
              ? ch.addSeries(LineSeries, {
                  ...config,
                  pointMarkersVisible: type === "Line with markers",
                  pointMarkersRadius: 2,
                  lineType: type === "Step line" ? 1 : 0,
                })
              : ch.addSeries(CandlestickSeries, config);
    main.current = series;
    first.current = true;
    setReady((v) => v + 1);
    let raf = 0,
      ignore = false;
    function paint() {
      if (chart.current !== ch) return;
      const ctx = overlay.getContext("2d")!,
        { width: w, height: h } = ch.paneSize(),
        ratio = window.devicePixelRatio;
      if (!w || !h) return;
      const left = ch.priceScale("left").width();
      overlay.style.left = left + "px";
      node.parentElement?.style.setProperty("--scaleInset", left + "px");
      if (
        overlay.width !== Math.round(w * ratio) ||
        overlay.height !== Math.round(h * ratio)
      ) {
        overlay.style.width = w + "px";
        overlay.style.height = h + "px";
        overlay.width = Math.round(w * ratio);
        overlay.height = Math.round(h * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const v = live.current;
      const visible = ch.timeScale().getVisibleLogicalRange();
      if (v.p.watermark) {
        ctx.save();
        ctx.fillStyle = v.p.axisColor;
        ctx.globalAlpha = v.p.watermarkOpacity / 100;
        ctx.font = "bold " + Math.min(w / 7, h / 4) + "px Arial";
        ctx.textAlign = "center";
        ctx.fillText(symbol, w / 2, h * 0.53);
        ctx.restore();
      }
      if (visible) {
        if (v.p.showExtremes && shown.current.length) {
          let hi = -Infinity,
            lo = Infinity;
          for (
            let i = Math.max(0, Math.ceil(visible.from));
            i <= Math.min(shown.current.length - 1, visible.to);
            i++
          ) {
            const bar = shown.current[i];
            hi = Math.max(hi, bar.high);
            lo = Math.min(lo, bar.low);
          }
          ctx.save();
          ctx.font = "11px Arial";
          ctx.textAlign = "right";
          for (const [label, value] of [
            ["H", hi],
            ["L", lo],
          ] as const) {
            if (!Number.isFinite(value)) continue;
            const y = series.priceToCoordinate(value);
            if (y === null || y < 0 || y > h) continue;
            ctx.fillStyle = v.p.axisColor;
            ctx.fillText(
              label + " " + value.toFixed(precisionRef.current),
              w - 6,
              Math.max(11, Math.min(h - 3, y + (label === "H" ? -5 : 12))),
            );
          }
          ctx.restore();
        }
        for (const band of bands.current) {
          fillBand(
            ctx,
            band,
            visible.from,
            Math.min(visible.to, raw.current.length - 1),
            (i) => ch.timeScale().logicalToCoordinate(i as Logical),
            (price) => series.priceToCoordinate(price),
            v.p.lineColor,
            "#737373",
          );
        }
      }
      if (v.p.separators) {
        ctx.strokeStyle = v.p.gridColor;
        ctx.setLineDash([4, 6]);
        const a = raw.current,
          r = ch.timeScale().getVisibleLogicalRange();
        if (r)
          for (
            let i = Math.max(1, Math.floor(r.from));
            i <= Math.min(a.length - 1, Math.ceil(r.to));
            i++
          ) {
            if (
              Math.floor(a[i].time / 86400) !==
              Math.floor(a[i - 1].time / 86400)
            ) {
              const x = ch.timeScale().logicalToCoordinate(i as Logical) ?? 0;
              ctx.beginPath();
              ctx.moveTo(x, 0);
              ctx.lineTo(x, h);
              ctx.stroke();
            }
          }
        ctx.setLineDash([]);
      }
      if (!v.hidden && raw.current.length) {
        for (const d of v.p.draw[v.cell.symbol] || [])
          if (
            !d.hidden &&
            (!d.frame || d.frame === v.cell.frame) &&
            d.id !== draft.current?.id &&
            (!v.replay ||
              d.points.every((pt) => pt.t <= raw.current.at(-1)!.time))
          )
            drawing(ctx, d, xy, w, h, v.active && d.id === v.selected);
        if (draft.current) drawing(ctx, draft.current, xy, w, h, true);
      }
    }
    function redraw() {
      if (chart.current !== ch) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(paint);
    }
    repaint.current = redraw;
    const observer = new ResizeObserver(redraw);
    observer.observe(node);
    const scale = ch.timeScale();
    scale.subscribeVisibleLogicalRangeChange((r) => {
      redraw();
      if (r && r.from < 12 && !live.current.replay) older.current();
      if (
        !ignore &&
        live.current.active &&
        live.current.p.syncTime &&
        scale.getVisibleRange()
      )
        bus?.dispatchEvent(
          new CustomEvent("range", {
            detail: { index, range: scale.getVisibleRange() },
          }),
        );
    });
    const sync = (e: Event) => {
      const { index: i, time, range } = (e as CustomEvent).detail;
      if (index === i || !raw.current.length) return;
      ignore = true;
      try {
        if (range && live.current.p.syncTime) scale.setVisibleRange(range);
        if (!range && live.current.p.syncCross) {
          const idx = time && scale.timeToIndex(time, true),
            b = typeof idx === "number" ? shown.current[idx] : null;
          if (b) ch.setCrosshairPosition(b.close, ts(b.time), series);
          else ch.clearCrosshairPosition();
          setHover(b ?? undefined);
        }
      } finally {
        ignore = false;
      }
    };
    bus?.addEventListener("range", sync);
    bus?.addEventListener("cross", sync);
    ch.subscribeCrosshairMove((e) => {
      if (ignore) return;
      setHover(
        e.logical != null ? shown.current[Math.round(e.logical)] : undefined,
      );
      if (live.current.active && live.current.p.syncCross)
        bus?.dispatchEvent(
          new CustomEvent("cross", { detail: { index, time: e.time } }),
        );
    });
    ch.subscribeClick((e) => {
      const v = live.current;
      if (!v.pick) {
        if (v.tool === "Cursor" && e.point && !e.paneIndex) {
          const hit = findDrawing(e.point);
          if (hit) v.select(hit.id);
        }
        return;
      }
      if (e.logical == null) return;
      const a = raw.current.filter(
          (b) => closeAt(b.time, frame) <= Date.now() / 1000,
        ),
        i = Math.round(e.logical);
      if (a[i])
        live.current.onReplay({
          bars: a,
          digits: precisionRef.current,
          start: i + 1,
          end: i + 1,
          speed: 1,
          run: false,
        });
    });
    const track = () => redraw();
    node.addEventListener("pointermove", track);
    node.addEventListener("wheel", track);
    live.current.bindRange((days) => {
      const a = raw.current;
      if (!a.length) return false;
      const start = a[a.length - 1].time - days * 86400;
      if (!days || start < a[0].time) {
        scale.fitContent();
        return !days;
      }
      const from = a.findIndex((b) => b.time >= start);
      scale.setVisibleLogicalRange({
        from: Math.max(0, from - 0.5),
        to: a.length + 2,
      });
      return true;
    });
    screenshot.current = () => {
      paint();
      const shot = ch.takeScreenshot();
      const ctx = shot.getContext("2d")!;
      ctx.drawImage(
        overlay,
        Math.round(ch.priceScale("left").width() * window.devicePixelRatio),
        0,
      );
      if (live.current.p.brandSnapshot) {
        ctx.fillStyle = live.current.p.axisColor;
        ctx.font = "bold 18px sans-serif";
        ctx.fillText("Dominion X · " + symbol + " · " + frame, 20, 30);
      }
      const link = document.createElement("a");
      link.download = symbol + "-" + frame + ".png";
      link.href = shot.toDataURL();
      link.click();
    };
    live.current.register(screenshot.current);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      node.removeEventListener("pointermove", track);
      node.removeEventListener("wheel", track);
      bus?.removeEventListener("range", sync);
      bus?.removeEventListener("cross", sync);
      chart.current = null;
      main.current = null;
      ch.remove();
    };
  }, [
    symbol,
    frame,
    type,
    p.zone,
    index,
    p.bg,
    p.scaleSide,
    p.source,
    p.lineColor,
    xy,
    findDrawing,
  ]);
  useEffect(() => {
    const ch = chart.current!,
      series = main.current!;
    const grid = { color: p.gridColor };
    const axis = { borderVisible: p.scaleBorder, borderColor: p.axisBorder };
    const mode =
      p.mode === "Percentage"
        ? PriceScaleMode.Percentage
        : p.mode === "Log"
          ? PriceScaleMode.Logarithmic
          : p.mode === "Indexed to 100"
            ? PriceScaleMode.IndexedTo100
            : PriceScaleMode.Normal;
    const price = {
      ...axis,
      mode,
      invertScale: p.invert,
      scaleMargins: { top: p.marginTop / 100, bottom: p.marginBottom / 100 },
    };
    const cross = {
      color: p.crossColor,
      style: lineStyle(p.crossStyle),
      width: p.crossWidth as 1 | 2 | 3 | 4,
      labelVisible: p.crossLabels,
      labelBackgroundColor: p.theme === "Light" ? "#525252" : "#555555",
    };
    ch.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: p.bg },
        textColor: p.axisColor,
        fontSize: p.axisSize,
        panes: {
          separatorColor: p.axisBorder,
          separatorHoverColor: p.crossColor,
        },
      },
      grid: {
        horzLines: { ...grid, visible: p.grid && p.gridHorizontal },
        vertLines: { ...grid, visible: p.grid && p.gridVertical },
      },
      crosshair: {
        mode: p.crosshair === "Magnet" ? 1 : p.crosshair === "Hidden" ? 2 : 0,
        horzLine: cross,
        vertLine: cross,
      },
      handleScale: {
        axisPressedMouseMove: { time: true, price: !p.scaleLock },
      },
      rightPriceScale: {
        ...price,
        visible: p.scaleVisible && p.scaleSide === "Right",
      },
      leftPriceScale: {
        ...price,
        visible: p.scaleVisible && p.scaleSide === "Left",
      },
      timeScale: {
        ...axis,
        visible: p.showTime,
        secondsVisible: p.showSeconds && frame.endsWith("s"),
        tickMarkFormatter: (t: Time) =>
          period(frame) >= 86400
            ? new Date(Number(t) * 1000).toLocaleDateString("en-GB", {
                timeZone: p.zone,
                month: "short",
                day: "numeric",
              })
            : stamp(Number(t), p.zone).slice(0, frame.endsWith("s") ? 8 : 5),
      },
    });
    series.applyOptions({
      upColor: type.endsWith("bars")
        ? p.lineColor
        : !p.bodies || type === "Hollow candles"
          ? "transparent"
          : p.up,
      downColor: type.endsWith("bars")
        ? p.axisColor
        : !p.bodies
          ? "transparent"
          : p.down,
      color: p.lineColor,
      lineColor: p.lineColor,
      lineWidth: p.lineWidth as 1 | 2 | 3 | 4,
      lineStyle: lineStyle(p.lineStyle),
      topColor: p.lineColor + "45",
      bottomColor: p.lineColor + "04",
      topLineColor: p.lineColor,
      bottomLineColor: p.axisColor,
      topFillColor1: p.lineColor + "34",
      topFillColor2: p.lineColor + "05",
      bottomFillColor1: p.axisColor + "05",
      bottomFillColor2: p.axisColor + "40",
      borderVisible: p.borders,
      wickVisible: p.wicks,
      borderUpColor: p.customBorder ? p.border : p.up,
      borderDownColor: p.customBorder ? p.downBorder : p.down,
      wickUpColor: p.customWick ? p.wick : p.up,
      wickDownColor: p.customWick ? p.downWick : p.down,
      priceFormat: { type: "price", precision, minMove: 10 ** -precision },
      lastValueVisible: p.priceLabels && (!!replay || isLive),
      priceLineVisible: p.lastPrice && (!!replay || isLive),
      priceLineColor: p.lineColor,
      priceLineWidth: p.priceWidth as 1 | 2 | 3 | 4,
      priceLineStyle: lineStyle(p.priceStyle),
    });
    repaint.current();
  }, [p, precision, ready, frame, replay, isLive, type]);
  useEffect(() => {
    const s = main.current!,
      active = !replay && isLive && p.showQuotes;
    const items = [
      ["Bid", active ? quote?.price : undefined],
      ["Ask", active ? quote?.ask : undefined],
      ["Prev", !replay && p.previousClose ? props.previous : undefined],
    ] as const;
    const levels = items.flatMap(([title, value]) =>
      typeof value === "number" && Number.isFinite(value)
        ? [
            s.createPriceLine({
              price: value,
              title,
              color: p.axisColor,
              lineStyle: title === "Ask" ? 2 : 1,
              lineWidth: 1,
              axisLabelVisible: true,
            }),
          ]
        : [],
    );
    return () => {
      if (main.current === s)
        for (const line of levels) s.removePriceLine(line);
    };
  }, [
    ready,
    replay,
    isLive,
    quote?.price,
    quote?.ask,
    p.showQuotes,
    p.previousClose,
    props.previous,
    p.axisColor,
  ]);
  useEffect(() => {
    chart.current?.timeScale().applyOptions({ rightOffset: p.rightSpace });
  }, [ready, p.rightSpace]);
  const lastView = useRef<Bar[]>([]);
  useEffect(() => {
    const series = main.current!,
      scale = chart.current!.timeScale(),
      a = lastView.current;
    if (type === "Baseline" && view.length)
      series.applyOptions({
        baseValue: { type: "price", price: sourceValue(view[0], p.source) },
      });
    const convert = (b: Bar) =>
      ["Line", "Line with markers", "Step line", "Area", "Baseline"].includes(
        type,
      )
        ? { time: ts(b.time), value: sourceValue(b, p.source) }
        : type === "High-low"
          ? {
              time: ts(b.time),
              low: b.low,
              high: b.high,
              open: b.low,
              close: b.high,
              color: p.lineColor,
              borderColor: p.lineColor,
              wickColor: p.lineColor,
            }
          : { ...b, time: ts(b.time) };
    if (playing && view.length < a.length) {
      for (const plot of plots.current) plot.setData([]);
      bands.current = [];
      draft.current = drag.current = null;
      setHover(undefined);
      first.current = true;
    }
    const range = scale.getVisibleLogicalRange();
    if (
      !first.current &&
      view.length > 1 &&
      view[0] === a[0] &&
      view.length >= a.length &&
      view.length <= a.length + 1 &&
      view.at(-2) === a[view.length - 2]
    )
      series.update(convert(view.at(-1)!) as never);
    else series.setData(view.map(convert) as never);
    lastView.current = view;
    if (view.length && first.current) {
      scale.scrollToPosition(p.rightSpace, false);
      first.current = false;
    }
    if (range && prepend.current)
      scale.setVisibleLogicalRange({
        from: range.from + prepend.current,
        to: range.to + prepend.current,
      });
    prepend.current = 0;
    repaint.current();
  }, [view, type, ready, playing, p.source, p.lineColor, p.rightSpace]);
  useEffect(() => {
    setHover(undefined);
    chart.current
      ?.timeScale()
      .scrollToPosition(live.current.p.rightSpace, false);
  }, [playing]);
  const submit = useRef<
    | ((data: {
        bars: Bar[];
        frame: string;
        sources: Record<string, Bar[]>;
        end: number;
      }) => void)
    | null
  >(null);
  const plots = useRef<ISeriesApi<"Line" | "Histogram">[]>([]);
  useEffect(() => {
    if (studyKey === "[]") return;
    const ch = chart.current!,
      w = new Worker(new URL("./studies.worker.ts", import.meta.url));
    // Keep one in-flight calculation and one replaceable pending request.
    // Fast replay and busy markets cannot build a backlog of stale work.
    type Job = Parameters<NonNullable<typeof submit.current>>[0];
    let running: Job | undefined,
      pending: Job | undefined,
      sequence = 0;
    const send = (data: Job) => {
      if (running) {
        pending = data;
        return;
      }
      running = data;
      w.postMessage({ ...data, studies, id: ++sequence });
    };
    submit.current = send;
    plots.current = [];
    const studies = JSON.parse(studyKey) as Cell["studies"];
    w.onmessage = (e) => {
      if (chart.current !== ch || !running || e.data.id !== sequence) return;
      const calculated = running.bars;
      running = undefined;
      if (pending) {
        const next = pending;
        pending = undefined;
        send(next);
      }
      if (
        calculated.length > raw.current.length ||
        calculated.some((b, i) => b.time !== raw.current[i].time)
      )
        return;
      let pane = 0,
        idx = 0;
      const results = e.data.results as Series[][];
      setReadings({ key: studyKey, results, bars: calculated });
      const missing: string[] = [];
      bands.current = [];
      results.forEach((rows, i) => {
        const s = studies[i],
          layer =
            s.pane === "On price" ||
            (s.pane !== "Separate" && overlays.includes(s.name))
              ? 0
              : ++pane;
        if (
          rows.length &&
          !rows.some((row) => row.values.some(Number.isFinite))
        )
          missing.push(s.name);
        if (layer === 0 && s.name === "Ichimoku Cloud" && rows.length >= 4) {
          bands.current.push({ a: rows[2].values, b: rows[3].values });
        }
        rows.forEach((r, j) => {
          let plot = plots.current[idx++];
          if (!plot) {
            const color = [s.color, p.axisColor, "#737373", p.lineColor][j % 4];
            const base = {
              color,
              priceScaleId: p.scaleSide.toLowerCase(),
              lastValueVisible: p.studyLabels,
              priceLineVisible: false,
            };
            plot = r.hist
              ? ch.addSeries(HistogramSeries, base, layer)
              : ch.addSeries(
                  LineSeries,
                  {
                    ...base,
                    lineWidth: (s.width ?? 1) as 1 | 2 | 3 | 4,
                    lineStyle: lineStyle(s.dash ?? "Solid"),
                    lineVisible: s.name !== "Parabolic SAR",
                    pointMarkersVisible: s.name === "Parabolic SAR",
                    pointMarkersRadius: 2,

                    title: layer && j === 0 ? s.name : "",
                    crosshairMarkerVisible: false,
                  },
                  layer,
                );
            plots.current.push(plot);
            if (layer) ch.panes()[layer]?.setStretchFactor(0.27);
          }
          plot.setData(
            r.values.flatMap((v, i) =>
              Number.isFinite(v) && raw.current[i]
                ? [{ time: ts(raw.current[i].time), value: v }]
                : [],
            ),
          );
        });
      });
      setIssue(
        missing.length ? "Insufficient history · " + missing.join(", ") : "",
      );
      repaint.current();
    };
    return () => {
      bands.current = [];
      repaint.current();
      submit.current = null;
      w.onmessage = null;
      w.terminate();
      if (chart.current === ch)
        for (const plot of plots.current) ch.removeSeries(plot);
      plots.current = [];
    };
  }, [
    ready,
    studyKey,
    playing,
    p.axisColor,
    p.lineColor,
    p.scaleSide,
    p.studyLabels,
  ]);
  const studyEnd = playing
    ? cutoff
    : Math.max(
        0,
        ...(JSON.parse(sourcePlan) as [string, number][]).map(([, end]) => end),
      );
  useEffect(() => {
    if (studyKey === "[]") {
      setIssue("");
      return;
    }
    submit.current?.({
      bars,
      frame,
      sources,
      end: studyEnd,
    });
  }, [
    bars,
    frame,
    studyKey,
    sources,
    ready,
    studyEnd,
    p.axisColor,
    p.lineColor,
    p.scaleSide,
    p.studyLabels,
  ]);
  useEffect(() => {
    repaint.current();
  }, [props.selected, props.hidden, active]);
  function pos(e: React.PointerEvent) {
    const b = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  }
  function down(e: React.PointerEvent) {
    props.activate();
    if (e.button !== 0) return;
    if (!bars.length || props.locked || props.hidden || props.pick) return;
    const v = pos(e),
      q = point(v, props.magnet);
    let s: Shape | undefined;
    if (tool === "Select") {
      s = findDrawing(v);
      props.select(s?.id || "");
      if (!s || s.locked) return;
    } else {
      s = newDrawing(tool, q, p.style);
      if (tool === "Text" && !s.label) {
        s.label = prompt("Annotation")?.trim() || "";
        if (!s.label) return;
      }
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      s,
      from: q,
      create: tool !== "Select",
      handle: s.points.findIndex((pt) => dist(xy(pt), v) < 10),
    };
    draft.current = s;
    repaint.current();
  }
  function move(e: React.PointerEvent) {
    const d = drag.current;
    if (!d || !draft.current) return;
    const v = pos(e),
      q = point(v, props.magnet);
    if (d.create)
      draft.current = stretch(
        draft.current,
        q,
        point({ x: v.x, y: xy(d.from).y - 40 }),
      );
    else {
      const a = d.s.points[0],
        dir = d.s.tool === "Long position" ? 1 : -1;
      if (
        d.s.tool.endsWith("position") &&
        d.handle > 0 &&
        (q.p - a.p) * dir * (d.handle === 1 ? -1 : 1) <= 0
      )
        return;
      draft.current = {
        ...d.s,
        points: d.s.points.map((pt, i) =>
          d.handle < 0 || (d.s.tool.endsWith("position") && d.handle === 0)
            ? { t: pt.t + q.t - d.from.t, p: pt.p + q.p - d.from.p }
            : i === d.handle
              ? q
              : pt,
        ),
      };
    }
    repaint.current();
  }
  function end() {
    const s = draft.current;
    if (
      s &&
      (!s.tool.endsWith("position") || s.points[0].p !== s.points[1].p)
    ) {
      props.save(
        shapes.some((x) => x.id === s.id)
          ? shapes.map((x) => (x.id === s.id ? s : x))
          : [...shapes, s],
      );
      props.select(s.id);
    }
    draft.current = null;
    drag.current = null;
    repaint.current();
  }
  const b = hover && view.includes(hover) ? hover : view.at(-1);
  const selectedBar = b ? view.lastIndexOf(b) : -1;
  const at = bars[selectedBar];
  const seriesAt = (id: string) => {
    if (
      !readings ||
      readings.key !== studyKey ||
      readings.bars.length > bars.length ||
      readings.bars[selectedBar]?.time !== at?.time
    )
      return [];
    const index = cell.studies
      .filter((x) => x.show && (!x.visibleFrame || x.visibleFrame === frame))
      .findIndex((x) => x.id === id);
    return (readings.results[index] || []).map((row) => ({
      name: row.name,
      value: row.values[selectedBar],
    }));
  };
  const format = (value: number) =>
    Number.isFinite(value)
      ? Number(value.toFixed(Math.max(2, precision))).toString()
      : "—";
  const previous = b ? view[view.lastIndexOf(b) - 1]?.close : undefined;
  const change = b && previous ? b.close - previous : undefined;
  function resetView() {
    chart.current?.timeScale().resetTimeScale();
    chart.current
      ?.priceScale(p.scaleSide.toLowerCase())
      .applyOptions({ autoScale: true });
  }
  function horizontal(at: Point) {
    const line = newDrawing("Horizontal line", at, p.style);
    props.save([...shapes, line]);
    props.select(line.id);
  }
  const count =
    b && !replay && isLive
      ? Math.max(0, closeAt(view.at(-1)!.time, frame) - now / 1000)
      : 0;
  return (
    <div
      onPointerDownCapture={props.activate}
      className={"chart " + (active ? "focused" : "")}
    >
      {active && props.inspect && (
        <div className="dataWindow">
          <div className="between">
            <b>Data window</b>
            <button title="Close data window" onClick={props.dismissInspector}>
              <X />
            </button>
          </div>
          <b>
            {symbol} · {frame} {replay ? "· Replay" : ""}
          </b>
          {at ? (
            <>
              <p>
                {stamp(at.time, p.zone, true)} · {p.zone}
              </p>
              <small>Exness · Bid candles</small>
              {(["open", "high", "low", "close"] as const).map((k) => (
                <div className="between" key={k}>
                  {k}
                  <strong>{at[k].toFixed(precision)}</strong>
                </div>
              ))}
              {selectedBar > 0 && (
                <div className="between">
                  Change{" "}
                  <strong>
                    {(at.close - bars[selectedBar - 1].close).toFixed(
                      precision,
                    )}{" "}
                    (
                    {(
                      (at.close / bars[selectedBar - 1].close - 1) *
                      100
                    ).toFixed(2)}
                    %)
                  </strong>
                </div>
              )}
              <div className="between">
                Tick volume <strong>{at.volume ?? "—"}</strong>
              </div>
              {cell.studies
                .filter((s) => s.show)
                .map((s) => (
                  <section key={s.id}>
                    <b>
                      {s.name} · {s.n}
                    </b>
                    {seriesAt(s.id).map((r, i) => (
                      <div className="between" key={i}>
                        {r.name}
                        <strong>{format(r.value)}</strong>
                      </div>
                    ))}
                  </section>
                ))}
            </>
          ) : (
            <p>No candle selected</p>
          )}
        </div>
      )}
      {(p.statusLine || playing || type === "Heikin Ashi") && (
        <div className="legend">
          {p.showSymbol && (
            <button
              className="legendName"
              title="Change symbol"
              onClick={props.searchSymbol}
            >
              <b>{symbol}</b>
            </button>
          )}
          {p.showVenue && <span className="venue">· {frame} · Exness</span>}
          {type === "Heikin Ashi" && (
            <span className="synthetic">Synthetic · HA</span>
          )}

          <span
            className={"feedState " + (isLive && !replay ? "positive" : "")}
          >
            {replay ? "Replay" : state}
          </span>
          {b && p.showOHLC && (
            <div className="ohlc">
              {(["open", "high", "low", "close"] as const).map((k) => (
                <span key={k}>
                  {k[0].toUpperCase()}{" "}
                  <strong>{b[k].toFixed(precision)}</strong>
                </span>
              ))}
              {p.showVolume && <span>Ticks {at?.volume ?? "—"}</span>}
              {p.showMove && change !== undefined && previous !== undefined && (
                <span className="barMove">
                  {change > 0 ? "+" : ""}
                  {change.toFixed(precision)} ({change > 0 ? "+" : ""}
                  {((100 * change) / previous).toFixed(2)}%)
                </span>
              )}
            </div>
          )}
          <button
            onClick={() => {
              chart.current
                ?.priceScale(p.scaleSide.toLowerCase())
                .applyOptions({ autoScale: true });
              chart.current?.timeScale().scrollToPosition(p.rightSpace, false);
            }}
          >
            Auto
          </button>
          {props.maximize && (
            <button
              title={props.focusedPane ? "Restore grid" : "Maximize chart"}
              onClick={props.maximize}
            >
              {props.focusedPane ? <Minimize2 /> : <Maximize2 />}
            </button>
          )}
        </div>
      )}
      <div
        className="plot"
        onContextMenu={(e) => {
          if (!bars.length || props.pick || !canvas.current || !chart.current)
            return;
          const rect = canvas.current.getBoundingClientRect(),
            x = e.clientX - rect.left,
            y = e.clientY - rect.top;
          if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) return;
          e.preventDefault();
          props.activate();
          const p = point({ x, y });
          menu({
            x: Math.max(0, Math.min(x, rect.width - 230)),
            y: Math.max(0, Math.min(y, rect.height - 181)),
            point: p,
          });
        }}
      >
        {context && (
          <div className="chartMenu" role="menu" onClick={() => menu(null)}>
            <div style={{ left: context.x, top: context.y }}>
              <button onClick={resetView}>
                <RotateCcw />
                Reset chart view
              </button>
              {!props.locked &&
                !props.hidden &&
                Number.isFinite(context.point.p) &&
                (!replay || context.point.t <= bars.at(-1)!.time) && (
                  <button onClick={() => horizontal(context.point)}>
                    <Minus />
                    Horizontal line at {context.point.p.toFixed(precision)}
                  </button>
                )}
              <button onClick={() => screenshot.current()}>
                <Camera />
                Take a snapshot
              </button>
              <button onClick={props.settings}>
                <Settings />
                Chart settings
              </button>
            </div>
          </div>
        )}
        <div className="surface" ref={host} />
        {p.navigation && !!bars.length && tool === "Cursor" && !props.pick && (
          <div className="zoomBar">
            {["−", "+", "‹", "›", "↺"].map((label, k) => (
              <button
                key={k}
                title={
                  [
                    "Zoom out",
                    "Zoom in",
                    "Pan left",
                    "Pan right",
                    "Reset view",
                  ][k]
                }
                onClick={() => {
                  const scale = chart.current?.timeScale(),
                    r = scale?.getVisibleLogicalRange();
                  if (!scale || !r) return;
                  if (k === 4) {
                    resetView();
                    return;
                  }
                  const width = r.to - r.from,
                    shift = k === 2 ? -width / 4 : k === 3 ? width / 4 : 0;
                  scale.setVisibleLogicalRange({
                    from:
                      r.from +
                      shift +
                      (k === 0 ? -width / 3 : k === 1 ? width / 4 : 0),
                    to: r.to + shift,
                  });
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <canvas
          ref={canvas}
          className="ink"
          style={{
            pointerEvents:
              active &&
              tool !== "Cursor" &&
              !props.locked &&
              !props.hidden &&
              !props.pick
                ? "auto"
                : "none",
          }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={() => {
            drag.current = null;
            draft.current = null;
            repaint.current();
          }}
        />
        {!bars.length && (
          <div className="empty" style={{ backgroundColor: p.bg }}>
            <RadioTower aria-hidden="true" />
            <strong role="status">
              {message || "Market data unavailable"}
            </strong>
            {message !== "Loading history…" && (
              <>
                <span>
                  {message === "No history for this interval"
                    ? "Choose another interval or try again later."
                    : message === "Request limit reached"
                      ? "Wait a minute before trying again."
                      : "Waiting for a price feed for " + symbol + "."}
                </span>
                <button onClick={() => retryLoad((n) => n + 1)}>
                  <RefreshCw /> Retry history
                </button>
              </>
            )}
          </div>
        )}
        {p.studyNames && !!bars.length && (
          <small className="plotNote">
            {!collapsed &&
              cell.studies.map((s) => (
                <span
                  key={s.id}
                  className={"studyChip" + (s.show ? "" : " off")}
                >
                  <span>
                    {s.name} {p.studyArgs ? s.n : ""}{" "}
                    {p.studyValues &&
                      seriesAt(s.id)
                        .map((r) => format(r.value))
                        .join(" ")}
                    {p.studyArgs && s.frame ? " · " + s.frame : ""}
                    {volumeStudies.includes(s.name) ? " · Tick volume" : ""}
                  </span>
                  <span className="chipActions">
                    <button
                      title={(s.show ? "Hide " : "Show ") + s.name}
                      onClick={() =>
                        props.onStudies(
                          cell.studies.map((v) =>
                            v.id === s.id ? { ...v, show: !v.show } : v,
                          ),
                        )
                      }
                    >
                      {s.show ? <Eye /> : <EyeOff />}
                    </button>
                    <button
                      title={s.name + " settings"}
                      onClick={() => props.editStudy(s.id)}
                    >
                      <Settings />
                    </button>
                    <button
                      title={"Remove " + s.name}
                      onClick={() =>
                        props.onStudies(
                          cell.studies.filter((v) => v.id !== s.id),
                        )
                      }
                    >
                      <X />
                    </button>
                  </span>
                </span>
              ))}
            {!collapsed && issue && <span>{issue}</span>}
            {cell.studies.length > 0 && (
              <button
                className="foldStudies"
                title={collapsed ? "Expand studies" : "Collapse studies"}
                onClick={() => collapse(!collapsed)}
              >
                {collapsed ? (
                  <>
                    <ChevronDown />
                    {cell.studies.length}
                  </>
                ) : (
                  <ChevronUp />
                )}
              </button>
            )}
          </small>
        )}
        {p.countdown && !!count && (
          <small className="count">{duration(count)}</small>
        )}
      </div>
    </div>
  );
}
