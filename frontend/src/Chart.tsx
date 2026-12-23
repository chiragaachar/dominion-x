import { useEffect, useRef, useState, useMemo, useCallback } from "react";
import {
  createChart,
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
} from "lucide-react";
import { fillBand, Band } from "./cloudBand";
import { drawing, dist, newDrawing, snap, stretch, XY } from "./drawing";
import { QuoteWindow, applyUpdates, mergeHistory } from "./stream";
import { get, api } from "./cloud";
type Main = ISeriesApi<"Candlestick"> | ISeriesApi<"Line">;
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
  const studyKey = JSON.stringify(cell.studies.filter((x) => x.show)),
    sourceKey = cell.studies
      .filter((x) => x.show && x.frame && x.frame !== frame)
      .map((x) => x.frame)
      .sort()
      .join(",");
  const playing = !!replay;
  const precision = replay?.digits ?? quote?.digits ?? digits;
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
        textColor: "#8c9ba9",
        fontFamily: "IBM Plex Mono",
        fontSize: 11,
        panes: { separatorColor: "#374350", enableResize: true },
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
    const series: Main =
      type === "Line"
        ? ch.addSeries(LineSeries, { color: p.up, lineWidth: 2 })
        : ch.addSeries(CandlestickSeries);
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
      if (visible) {
        for (const band of bands.current) {
          fillBand(
            ctx,
            band,
            visible.from,
            Math.min(visible.to, raw.current.length - 1),
            (i) => ch.timeScale().logicalToCoordinate(i as Logical),
            (price) => series.priceToCoordinate(price),
            v.p.up,
            v.p.down,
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
      ctx.drawImage(overlay, 0, 0);
      ctx.fillStyle = p.up;
      ctx.font = "bold 18px sans-serif";
      ctx.fillText("Dominion X · " + symbol + " · " + frame, 20, 30);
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
  }, [symbol, frame, type, p.zone, index, p.bg, p.up, xy, findDrawing]);
  useEffect(() => {
    const ch = chart.current!,
      series = main.current!;
    const grid = { color: p.gridColor, visible: p.grid };
    ch.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: p.bg },
        textColor: p.theme === "Dark" ? "#8c9aa8" : "#4c5a66",
      },
      grid: { horzLines: grid, vertLines: grid },
      rightPriceScale: {
        mode:
          p.mode === "Percentage"
            ? PriceScaleMode.Percentage
            : p.mode === "Log"
              ? PriceScaleMode.Logarithmic
              : PriceScaleMode.Normal,
      },
      timeScale: {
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
      upColor: p.up,
      downColor: p.down,
      color: p.up,
      borderUpColor: p.customBorder ? p.border : p.up,
      borderDownColor: p.customBorder ? p.border : p.down,
      wickUpColor: p.customWick ? p.wick : p.up,
      wickDownColor: p.customWick ? p.wick : p.down,
      priceFormat: { type: "price", precision, minMove: 10 ** -precision },
      lastValueVisible: !!replay || isLive,
      priceLineVisible: !!replay || isLive,
    });
    repaint.current();
  }, [p, precision, ready, frame, replay, isLive]);
  const lastView = useRef<Bar[]>([]);
  useEffect(() => {
    const series = main.current!,
      scale = chart.current!.timeScale(),
      a = lastView.current;
    const convert = (b: Bar) =>
      type === "Line"
        ? { value: b.close, time: ts(b.time) }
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
      scale.scrollToPosition(5, false);
      first.current = false;
    }
    if (range && prepend.current)
      scale.setVisibleLogicalRange({
        from: range.from + prepend.current,
        to: range.to + prepend.current,
      });
    prepend.current = 0;
    repaint.current();
  }, [view, type, ready, playing]);
  useEffect(() => {
    setHover(undefined);
    chart.current?.timeScale().scrollToPosition(5, false);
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
      const missing: string[] = [];
      bands.current = [];
      results.forEach((rows, i) => {
        const s = studies[i],
          layer = overlays.includes(s.name) ? 0 : ++pane;
        if (
          rows.length &&
          !rows.some((row) => row.values.some(Number.isFinite))
        )
          missing.push(s.name);
        if (s.name === "Ichimoku Cloud" && rows.length >= 4) {
          bands.current.push({ a: rows[2].values, b: rows[3].values });
        }
        rows.forEach((r, j) => {
          let plot = plots.current[idx++];
          if (!plot) {
            const color =
              s.name === "Ichimoku Cloud"
                ? [s.color, "#82aaff", "#39c9a0", "#f2777e"][j]
                : [s.color, "#f4b663", "#a997ff"][j % 3];
            plot = r.hist
              ? ch.addSeries(
                  HistogramSeries,
                  { color, priceLineVisible: false, lastValueVisible: false },
                  layer,
                )
              : ch.addSeries(
                  LineSeries,
                  {
                    color,
                    lineWidth: 1,
                    lineVisible: s.name !== "Parabolic SAR",
                    pointMarkersVisible: s.name === "Parabolic SAR",
                    pointMarkersRadius: 2,
                    priceLineVisible: false,
                    lastValueVisible: false,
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
  }, [ready, studyKey, playing]);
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
  }, [bars, frame, studyKey, sources, ready, studyEnd]);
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
      props.save([...shapes.filter((x) => x.id !== s.id), s]);
      props.select(s.id);
    }
    draft.current = null;
    drag.current = null;
    repaint.current();
  }
  const b = hover && view.includes(hover) ? hover : view.at(-1);
  const previous = b ? view[view.lastIndexOf(b) - 1]?.close : undefined;
  const change = b && previous ? b.close - previous : undefined;
  function resetView() {
    chart.current?.timeScale().resetTimeScale();
    chart.current?.priceScale("right").applyOptions({ autoScale: true });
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
      <div className="legend">
        <button
          className="legendName"
          title="Change symbol"
          onClick={props.searchSymbol}
        >
          <b>{symbol}</b>
        </button>
        <span className="venue">· {frame} · Exness</span>

        <span className={"feedState " + (isLive && !replay ? "positive" : "")}>
          {replay ? "Replay" : state}
        </span>
        {b && (
          <div className="ohlc">
            {(["open", "high", "low", "close"] as const).map((k) => (
              <span key={k}>
                {k[0].toUpperCase()}{" "}
                <strong style={{ color: b.close >= b.open ? p.up : p.down }}>
                  {b[k].toFixed(precision)}
                </strong>
              </span>
            ))}
            {change !== undefined && previous !== undefined && (
              <span
                className="barMove"
                style={{ color: change >= 0 ? p.up : p.down }}
              >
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
              ?.priceScale("right")
              .applyOptions({ autoScale: true });
            chart.current?.timeScale().scrollToPosition(5, false);
          }}
        >
          Auto
        </button>
      </div>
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
        {!!bars.length && tool === "Cursor" && !props.pick && (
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
        {!!bars.length && (
          <small className="plotNote">
            {!collapsed &&
              cell.studies.map((s) => (
                <span
                  key={s.id}
                  className={"studyChip" + (s.show ? "" : " off")}
                >
                  <span>
                    {s.name} {s.n}
                    {s.frame ? " · " + s.frame : ""}
                    {["Volume", "Volume MA", "OBV", "MFI", "VWAP"].includes(
                      s.name,
                    )
                      ? " · Tick volume"
                      : ""}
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
        {!!count && <small className="count">{duration(count)}</small>}
      </div>
    </div>
  );
}
