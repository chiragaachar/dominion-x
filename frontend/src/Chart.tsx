import {
  interpolateX,
  straighten,
  inMarquee,
  positionLabels,
} from "./chartTools";
import { snapshot } from "./snapshot";
import { priceDigits } from "./prices";
import { zoomPriceAxis } from "./priceWheel";
import { anchorCount, freePaths, notes, strokes } from "./toolkit";
import { useProgram } from "./lab/useProgram";
import type { Feed } from "./lab/model";
import { AlertLine, BarTable, type Book } from "./ChartLayers";
import { Coin } from "./ChartControls";
import { axisPrice, lineStyle, sourceValue } from "./appearance";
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
  names,
  symbols,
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
  Bell,
  Copy,
  Plus,
  Trash2,
  Layers3,
  Table2,
  PanelTop,
  Lock,
  Clipboard,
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
import {
  handles,
  resizeBox,
  positionGrip,
  positionHit,
  positionHandle,
  positionMetrics,
  positionStyle,
  drawing,
  dist,
  newDrawing,
  styleForTool,
  snap,
  stretch,
  XY,
} from "./drawing";
import { QuoteWindow, advancesBar, applyUpdates, mergeHistory } from "./stream";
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
  phone: boolean;
  book?: Book;
  openTree: () => void;
  openTemplates: () => void;
  editObject: (id: string) => void;
  paste?: () => void;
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
  straight: boolean;
  bindStraight: (fn: (s: Shape) => Point[]) => void;
  group: string[];
  selectGroup: (ids: string[]) => void;
  folded?: boolean;
  collapse: (folded: boolean) => void;
  scriptSettings: () => void;
  setScriptVisible: (visible: boolean) => void;
  detach: () => void;
  hidden: boolean;
  locked: boolean;
  selected: string;
  select: (id: string) => void;
  save: (s: Shape[]) => void;
  replay: Replay | null;
  pick: boolean;
  onReplay: (r: Replay) => void;
  publish?: (data: Feed) => void;
  openLab: () => void;
  bindRange: (fn: (days: number) => boolean) => void;
  register: (fn: (action?: "copy" | "share") => void) => void;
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
  const futureGrid = useRef<ISeriesApi<"Line"> | null>(null);
  const futureKey = useRef("");
  const [history, setHistory] = useState<Bar[]>([]),
    [sources, setSources] = useState<Record<string, Bar[]>>({}),
    [message, setMessage] = useState("Loading history…"),
    [hover, setHover] = useState<Bar>(),
    [ready, setReady] = useState(0),
    [issue, setIssue] = useState("");
  const { folded, collapse } = props;
  const marquee = useRef<{ id: number; start: XY; end: XY } | null>(null);
  const lastPointer = useRef<{ v: XY; id: number } | null>(null);
  const [alertId, selectAlert] = useState("");
  const labelList = useRef<HTMLDivElement>(null);
  const [context, menu] = useState<{
    x: number;
    y: number;
    point: Point;
    quick?: boolean;
    object?: Shape;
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
  const [table, showTable] = useState(false);
  const [measuring, measure] = useState(false);
  useEffect(() => {
    if (!active || tool !== "Cursor") return;
    const key = (e: KeyboardEvent) => {
      if (
        e.key !== "Shift" ||
        e.target instanceof HTMLInputElement ||
        document.querySelector("dialog[open]")
      )
        return;
      if (e.type === "keydown") measure(true);
      else if (!drag.current) measure(false);
    };
    const clear = () => measure(false);
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", clear);
      clear();
    };
  }, [active, tool]);
  const plus = useRef<HTMLButtonElement>(null),
    cursor = useRef<XY | null>(null),
    overPosition = useRef(""),
    priceTags = useRef<HTMLDivElement>(null),
    pinned = useRef<Point | null>(null),
    levels = useRef<HTMLDivElement>(null),
    timerLabel = useRef<HTMLElement>(null);
  const ruler = useRef<Shape | null>(null);
  const screenshot = useRef<(action?: "copy" | "share") => void>(() => {});

  const bars = useMemo(
    () => (replay ? replay.bars.slice(0, replay.end) : history),
    [replay, history],
  );
  const publish = props.publish;
  const scope = [index, symbol, frame, replay ? "replay" : "current"].join(":");
  useEffect(() => {
    if (active && publish) publish({ bars, key: scope });
  }, [publish, active, bars, scope]);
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
  const [step, markStep] = useState(0);
  const aiming =
    props.phone &&
    navigator.maxTouchPoints > 0 &&
    active &&
    !!bars.length &&
    !props.hidden &&
    !props.locked &&
    !props.pick &&
    !["Cursor", "Select", "Eraser", ...strokes].includes(tool);
  const aimLayer = useRef<HTMLDivElement>(null);
  const aimAt = useRef<XY | null>(null);
  const aimingFinger = useRef<{
    id: number;
    start: XY;
    origin: XY;
    moved: boolean;
  } | null>(null);
  const [armed, arm] = useState(false);
  const draft = useRef<Shape | null>(null),
    drag = useRef<{
      s: Shape;
      from: Point;
      handle: number;
      pointerId: number;
      create: boolean;
      start: XY;
      awaiting?: boolean;
      anchor: number;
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
  const precision = priceDigits(symbol);
  const precisionRef = useRef(precision);
  precisionRef.current = precision;
  const candleInk = useMemo(() => {
    const ink = (c: string, n: number) =>
      n >= 100
        ? c
        : c +
          Math.round((255 * n) / 100)
            .toString(16)
            .padStart(2, "0");
    return {
      up: ink(p.up, p.upAlpha),
      down: ink(p.down, p.downAlpha),
      border: ink(p.border, p.borderAlpha),
      downBorder: ink(p.downBorder, p.downBorderAlpha),
      wick: ink(p.wick, p.wickAlpha),
      downWick: ink(p.downWick, p.downWickAlpha),
    };
  }, [
    p.up,
    p.upAlpha,
    p.down,
    p.downAlpha,
    p.border,
    p.borderAlpha,
    p.downBorder,
    p.downBorderAlpha,
    p.wick,
    p.wickAlpha,
    p.downWick,
    p.downWickAlpha,
  ]);
  const bands = useRef<Band[]>([]);
  const isLive = state === "Live";
  const lastBar = view.at(-1);
  const count =
    lastBar && !replay && isLive
      ? Math.max(0, Math.ceil(closeAt(lastBar.time, frame) - now / 1000))
      : 0;
  const showCountdown =
    p.countdown && p.priceLabels && p.scaleVisible && count > 0;
  const countdownText =
    count < 3600 ? duration(count).slice(3) : duration(count);
  const priceLabelWidth =
    showCountdown && lastBar
      ? Math.ceil(
          Math.max(
            axisPrice(lastBar.close, precision).length,
            countdownText.length,
          ) *
            p.axisSize *
            0.65 +
            12,
        )
      : 0;
  const [appliedStamp, markApplied] = useState<number>();
  const lastUpdate = useRef<Quote | undefined>(undefined),
    refresh = useRef(() => {}),
    retryLoad = useRef(() => {}),
    duringLoad = useRef<number>(Infinity);
  useEffect(() => {
    if (playing) return;
    let stop = false,
      busy = false,
      done = false,
      retryOlder = false,
      again = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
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
      clearTimeout(timer);
      timer = undefined;
      if (!more) {
        // A reconnect can skip the final ticks of the preceding candle.
        // Protect only the current quote and updates received during this read.
        const current = live.current.quote;
        duringLoad.current =
          current && live.current.state === "Live" && current.symbol === symbol
            ? bucket(current.stamp / 1000, frame)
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

        failures = 0;
        if (more) {
          retryOlder = false;
          setMessage("");
          if (!a.length) {
            done = true;
            return;
          }
          prepend.current = a.length;
          setHistory((v) => [...a, ...v]);
        } else {
          const liveFrom = duringLoad.current;
          setHistory((v) => mergeHistory(v, a, liveFrom));
          setMessage(a.length ? "" : "No history for this interval");
          if (retryOlder) timer = setTimeout(() => void load(true), 0);
        }
      } catch (e) {
        if (stop) return;
        retryOlder = more;
        if (failures < 4) {
          const delay =
            e instanceof Error && e.message === "Request limit reached"
              ? 61000
              : 5000 * 2 ** failures;
          failures++;
          timer = setTimeout(() => void load(more), delay);
        }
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
      if (raw.current.length && !timer && !retryOlder) void load(true);
    };
    retryLoad.current = () => {
      if (busy) return;
      failures = 0;
      void load(retryOlder);
    };
    refresh.current = () => void load();
    void load();
    return () => {
      clearTimeout(timer);
      stop = true;
    };
  }, [symbol, frame, playing]);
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
    const updates = quote.seconds.filter((q) => advancesBar(prev, q));
    if (!updates.length) return;
    lastUpdate.current = updates.at(-1);
    markApplied(lastUpdate.current?.stamp);
    duringLoad.current = Math.min(
      duringLoad.current,
      bucket(updates[0].stamp / 1000, frame),
    );
    setHistory((a) => applyUpdates(a, updates, frame));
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
      x: interpolateX(u, (i) => tscale.logicalToCoordinate(i as Logical)),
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
            drawing(
              ctx,
              d,
              xy,
              width,
              height,
              false,
              at,
              precisionRef.current,
              raw.current,
            ),
        );
      repaint.current();
      return hit;
    },
    [xy],
  );
  const point = useCallback(
    (a: XY, magnet = false) => {
      const u = chart.current!.timeScale().coordinateToLogical(a.x) ?? 0,
        i = Math.round(u),
        b = raw.current,
        bar = b[i],
        price = main.current!.coordinateToPrice(a.y) ?? 0;
      const closest = bar && magnet ? snap(price, bar) : Number(price);
      const weak = live.current.p.magnetMode === "Weak";
      return {
        t:
          bar?.time ??
          ((i < 0 ? b[0]?.time : b.at(-1)?.time) || 0) +
            (i < 0 ? i : i - b.length + 1) * period(frame),
        p:
          weak &&
          Math.abs(
            (main.current!.priceToCoordinate(closest) ?? Infinity) - a.y,
          ) > 10
            ? Number(price)
            : closest,
      };
    },
    [frame],
  );
  useEffect(() => {
    live.current.bindStraight((s) => [
      s.points[0],
      straighten(s.points[0], s.points[1], xy, point),
    ]);
    const node = host.current!,
      overlay = canvas.current!;
    const ch = createChart(node, {
      autoSize: true,
      layout: {
        attributionLogo: false,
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
    // Whitespace-only timestamps extend the native grid without synthetic prices.
    const future = ch.addSeries(LineSeries, {
      priceScaleId: side,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
      lineVisible: false,
    });
    futureGrid.current = future;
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
      const reticle = aimLayer.current;
      if (reticle && raw.current.length) {
        const at = aimAt.current ?? { x: w / 2, y: h / 2 };
        aimAt.current = {
          x: Math.max(0, Math.min(w - 1, at.x)),
          y: Math.max(0, Math.min(h - 1, at.y)),
        };
        const target = point(aimAt.current, v.magnet);
        const { x, y } = xy(target);
        if (Number.isFinite(x + y)) {
          reticle.style.left = left + "px";
          reticle.style.width = w + "px";
          reticle.style.height = h + "px";
          reticle.style.setProperty(
            "--aim-x",
            Math.max(0, Math.min(w - 1, x)) + "px",
          );
          reticle.style.setProperty(
            "--aim-y",
            Math.max(0, Math.min(h - 1, y)) + "px",
          );
          reticle.querySelector("output")!.textContent = target.p.toFixed(
            precisionRef.current,
          );
          reticle.querySelector("time")!.textContent = stamp(
            target.t,
            v.p.zone,
            true,
          );
        }
      }
      const visible = ch.timeScale().getVisibleLogicalRange();
      node.parentElement?.style.setProperty("--paneWidth", w + "px");
      if (levels.current) {
        levels.current.style.height = h + "px";
        for (const item of levels.current.querySelectorAll<HTMLElement>(
          ".priceAlert",
        )) {
          if (item.hasAttribute("data-dragging")) continue;
          const y = series.priceToCoordinate(Number(item.dataset.level));
          item.hidden = y === null || y < 0 || y > h;
          if (!item.hidden) item.style.top = y + "px";
        }
      }
      if (timerLabel.current && shown.current.length) {
        const y = series.priceToCoordinate(shown.current.at(-1)!.close);
        timerLabel.current.hidden = y === null || y < 0 || y > h;
        const side = v.p.scaleSide.toLowerCase();
        const width = ch.priceScale(side).width();
        const label = timerLabel.current;
        label.style.width = width + "px";
        const firstRow =
          label.firstElementChild?.getBoundingClientRect().height ??
          v.p.axisSize + 2;
        label.style.top =
          Math.max(
            0,
            Math.min(h - label.offsetHeight, (y ?? 0) - 2 - firstRow / 2),
          ) + "px";
      }
      if (pinned.current) {
        const x = xy(pinned.current).x;
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = v.p.crossColor;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
        ctx.restore();
      }
      if (v.p.watermark) {
        ctx.save();
        ctx.fillStyle = v.p.axisColor;
        ctx.globalAlpha = v.p.watermarkOpacity / 100;
        ctx.font =
          "500 " +
          (Math.min(w / 17, h / 5) *
            (v.phone ? v.p.watermarkMobileSize : v.p.watermarkSize)) /
            100 +
          "px Arial";
        ctx.textAlign = "center";
        ctx.fillText(
          symbol + (v.p.watermarkFrame ? ", " + frame.replace(/m$/, "") : ""),
          w / 2,
          h * 0.53,
        );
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
              label + " " + axisPrice(value, precisionRef.current),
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
      const tags = priceTags.current;
      if (tags) tags.hidden = true;
      if (!v.hidden && raw.current.length) {
        const plans = (v.p.draw[v.cell.symbol] || []).filter(
          (d) =>
            d.tool.endsWith("position") &&
            d.id !== draft.current?.id &&
            !d.hidden &&
            (!d.frame || d.frame === frame) &&
            (!v.replay ||
              d.points.every((pt) => pt.t <= raw.current.at(-1)!.time)),
        );
        if (draft.current?.tool.endsWith("position")) plans.push(draft.current);
        const count =
          tags && labelList.current && v.p.scaleVisible
            ? positionLabels(
                labelList.current,
                plans,
                xy,
                h,
                precisionRef.current,
                timerLabel.current,
              )
            : 0;
        if (tags) {
          tags.hidden = !count;
          tags.querySelectorAll("time").forEach((t) => (t.hidden = true));
        }
        const current =
          draft.current ??
          v.p.draw[v.cell.symbol]?.find(
            (item) => item.id === (v.selected || overPosition.current),
          );
        if (
          tags &&
          v.active &&
          v.p.scaleVisible &&
          current?.tool.endsWith("position") &&
          !current.hidden &&
          (!current.frame || current.frame === v.cell.frame) &&
          (!v.replay ||
            current.points.every((pt) => pt.t <= raw.current.at(-1)!.time)) &&
          positionStyle(current).showPrices &&
          positionMetrics(current)
        ) {
          const dates = tags.querySelectorAll("time");
          const start = xy(current.points[0]).x,
            end = xy(current.points[1]).x;
          const narrow = w < 560,
            overlap = Math.abs(end - start) < (narrow ? 70 : 123);
          dates.forEach((tag, i) => {
            const x = i === 0 ? start : end;
            tag.hidden = !v.p.showTime || x < 0 || x > w;
            if (tag.hidden) return;
            const offset = narrow ? 30 : 60;
            const shift = overlap ? (i ? offset : -offset) : 0;
            tag.style.left =
              left + Math.min(w - offset, Math.max(offset, x + shift)) + "px";
            tag.textContent = stamp(
              current.points[i].t,
              v.p.zone,
              !narrow,
            ).slice(0, -3);
          });
        }
        for (const d of v.p.draw[v.cell.symbol] || [])
          if (
            !d.hidden &&
            (!d.frame || d.frame === v.cell.frame) &&
            d.id !== draft.current?.id &&
            (!v.replay ||
              d.points.every((pt) => pt.t <= raw.current.at(-1)!.time))
          )
            drawing(
              ctx,
              d,
              xy,
              w,
              h,
              v.active && (d.id === v.selected || v.group.includes(d.id)),
              undefined,
              precisionRef.current,
              raw.current,
              v.active && overPosition.current === d.id && !v.selected,
            );
        if (marquee.current) {
          const { start: a, end: b } = marquee.current;
          ctx.save();
          ctx.fillStyle = ctx.strokeStyle = v.p.axisColor;
          ctx.globalAlpha = 0.14;
          ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
          ctx.globalAlpha = 1;
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
          ctx.restore();
        }
        const measure =
          draft.current?.tool === "Measure" ? draft.current : ruler.current;
        if (draft.current && draft.current.tool !== "Measure")
          drawing(
            ctx,
            draft.current,
            xy,
            w,
            h,
            true,
            undefined,
            precisionRef.current,
            raw.current,
          );
        if (measure) {
          const [a, b] = measure.points,
            l = xy(a),
            r = xy(b),
            delta = b.p - a.p;
          const i = Math.round(ch.timeScale().coordinateToLogical(l.x) ?? 0),
            j = Math.round(ch.timeScale().coordinateToLogical(r.x) ?? 0);
          const data = raw.current,
            start = Math.min(i, j),
            end = Math.max(i, j);
          const ticks =
            start >= 0 && end < data.length
              ? data
                  .slice(start, end + 1)
                  .reduce((sum, bar) => sum + (bar.volume ?? NaN), 0)
              : NaN;
          const sign = delta > 0 ? "+" : "",
            rows = [
              sign +
                delta.toFixed(precisionRef.current) +
                " (" +
                sign +
                ((delta / a.p) * 100).toFixed(2) +
                "%)",
              j - i + " bars · " + duration(Math.abs(b.t - a.t)),
              ...(Number.isFinite(ticks) ? ["Ticks " + ticks] : []),
            ];
          ctx.save();
          ctx.fillStyle = v.p.axisColor;
          ctx.globalAlpha = 0.19;
          ctx.fillRect(l.x, l.y, r.x - l.x, r.y - l.y);
          ctx.globalAlpha = 1;
          ctx.strokeStyle = v.p.axisColor;
          ctx.strokeRect(l.x, l.y, r.x - l.x, r.y - l.y);
          const mx = (l.x + r.x) / 2,
            my = (l.y + r.y) / 2;
          ctx.beginPath();
          ctx.moveTo(l.x, my);
          ctx.lineTo(r.x, my);
          ctx.moveTo(mx, l.y);
          ctx.lineTo(mx, r.y);
          ctx.stroke();
          ctx.font = "12px Arial";
          const width =
              Math.max(...rows.map((x) => ctx.measureText(x).width)) + 24,
            height = rows.length * 17 + 12,
            x = Math.max(0, Math.min(w - width, mx - width / 2)),
            y = Math.max(
              0,
              Math.min(h - height, r.y + (r.y > l.y ? 7 : -height - 7)),
            );
          ctx.fillStyle = "#111";
          ctx.fillRect(x, y, width, height);
          ctx.textAlign = "center";
          ctx.fillStyle = "#fff";
          rows.forEach((row, k) =>
            ctx.fillText(row, x + width / 2, y + 17 + 17 * k),
          );
          ctx.restore();
        }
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
      if (
        index === i ||
        chart.current !== ch ||
        !raw.current.length ||
        first.current
      )
        return;
      ignore = true;
      try {
        // A sibling pane may still be mounting or replacing its series.
        if (range && live.current.p.syncTime) {
          const from = scale.timeToIndex(range.from, true),
            to = scale.timeToIndex(range.to, true);
          if (from !== null && to !== null && to > from)
            scale.setVisibleLogicalRange({ from, to });
        }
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
    let hidePlus: number | undefined;
    ch.subscribeCrosshairMove((e) => {
      if (ignore) return;
      if (e.point && !e.paneIndex) cursor.current = e.point;
      else if (
        plus.current &&
        (live.current.phone || !plus.current.matches(":hover"))
      )
        plus.current.style.visibility = "hidden";
      if (
        plus.current &&
        e.point &&
        !e.paneIndex &&
        (!live.current.phone || e.sourceEvent)
      ) {
        plus.current.style.top =
          Math.max(
            0,
            Math.min(
              ch.paneSize().height - plus.current.offsetHeight,
              e.point.y - plus.current.offsetHeight / 2,
            ),
          ) + "px";
        plus.current.style.visibility = "visible";
        window.clearTimeout(hidePlus);
        if (live.current.phone)
          hidePlus = window.setTimeout(() => {
            if (plus.current) plus.current.style.visibility = "hidden";
          }, 3500);
      }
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
          ruler.current = null;
          redraw();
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
    // Pointer capture alone does not retarget TouchEvents. In particular,
    // a touch that began on the chart surface still sends touchstart there.
    const claimTouch = (e: TouchEvent) => {
      if (!drag.current || drag.current.awaiting) return;
      e.stopPropagation();
      if (e.cancelable) e.preventDefault();
    };
    node.addEventListener("touchstart", claimTouch, {
      capture: true,
      passive: false,
    });
    node.addEventListener("pointermove", track);
    const plot = node.parentElement!;
    const wheel = (event: WheelEvent) => {
      if (zoomPriceAxis(ch, node, event, live.current.p.scaleLock)) redraw();
    };
    plot.addEventListener("wheel", wheel, { capture: true, passive: false });
    node.addEventListener("wheel", track);
    live.current.bindRange((days) => {
      const a = raw.current;
      if (!a.length) return false;
      const last = a[a.length - 1].time;
      if (days < -1) {
        const when = -days;
        if (when < a[0].time || when > last) return false;
        const i = a.findIndex((b) => b.time >= when),
          r = scale.getVisibleLogicalRange();
        const span = r ? (r.to - r.from) / 2 : 40;
        scale.setVisibleLogicalRange({ from: i - span, to: i + span });
        return true;
      }
      const start =
        days === -1
          ? Date.UTC(new Date(last * 1000).getUTCFullYear(), 0, 1) / 1000
          : last - days * 86400;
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
    screenshot.current = (action) => {
      paint();
      const v = live.current;
      const shot = snapshot(
        ch.takeScreenshot(),
        overlay,
        plot,
        v.p,
        symbol,
        frame,
        shown.current.at(-1)?.close.toFixed(precisionRef.current) ?? "",
        v.now,
      );
      const filename = symbol + "-" + frame + ".png";
      if (action) {
        const report = live.current.notify;
        shot.toBlob(async (blob) => {
          if (!blob) return report("Could not create chart image");
          try {
            if (action === "copy") {
              await navigator.clipboard.write([
                new ClipboardItem({ "image/png": blob }),
              ]);
              report("Chart image copied");
            } else {
              const files = [new File([blob], filename, { type: "image/png" })];
              if (!navigator.canShare?.({ files }))
                return report(
                  "File sharing unavailable · save the image instead",
                );
              await navigator.share({ files });
            }
          } catch (error) {
            if (!(error instanceof DOMException && error.name === "AbortError"))
              report("Image access denied · save the image instead");
          }
        }, "image/png");
        return;
      }
      const link = document.createElement("a");
      link.download = filename;
      link.href = shot.toDataURL();
      link.click();
    };
    live.current.register(screenshot.current);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(hidePlus);
      observer.disconnect();
      node.removeEventListener("touchstart", claimTouch, true);
      node.removeEventListener("pointermove", track);
      plot.removeEventListener("wheel", wheel, true);
      node.removeEventListener("wheel", track);
      bus?.removeEventListener("range", sync);
      bus?.removeEventListener("cross", sync);
      chart.current = null;
      main.current = null;
      futureGrid.current = null;
      futureKey.current = "";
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
    point,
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
      // Applying even an unchanged mode invalidates manual ranges.
      ...(ch.priceScale(p.scaleSide.toLowerCase()).options().mode !== mode
        ? { mode }
        : {}),
      minimumWidth: priceLabelWidth,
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
          : candleInk.up,
      downColor: type.endsWith("bars")
        ? p.axisColor
        : !p.bodies
          ? "transparent"
          : candleInk.down,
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
      borderUpColor: p.customBorder ? candleInk.border : candleInk.up,
      borderDownColor: p.customBorder ? candleInk.downBorder : candleInk.down,
      wickUpColor: p.customWick ? candleInk.wick : candleInk.up,
      wickDownColor: p.customWick ? candleInk.downWick : candleInk.down,
      priceFormat: {
        type: "custom",
        minMove: 10 ** -precision,
        formatter: (n: number) => axisPrice(n, precision),
      },
      lastValueVisible: p.priceLabels && (playing || isLive) && !showCountdown,
      priceLineVisible: p.lastPrice && (playing || isLive),
      priceLineColor: p.lineColor,
      priceLineWidth: p.priceWidth as 1 | 2 | 3 | 4,
      priceLineStyle: lineStyle(p.priceStyle),
    });
    repaint.current();
  }, [
    precision,
    ready,
    frame,
    playing,
    isLive,
    type,
    candleInk,
    p.axisBorder,
    p.axisColor,
    p.axisSize,
    p.bg,
    p.bodies,
    p.borders,
    p.crossColor,
    p.crossLabels,
    p.crossStyle,
    p.crossWidth,
    p.crosshair,
    p.customBorder,
    p.customWick,
    p.grid,
    p.gridColor,
    p.gridHorizontal,
    p.gridVertical,
    p.invert,
    p.lastPrice,
    p.lineColor,
    p.lineStyle,
    p.lineWidth,
    p.marginBottom,
    p.marginTop,
    p.mode,
    p.priceLabels,
    showCountdown,
    priceLabelWidth,
    p.priceStyle,
    p.priceWidth,
    p.scaleBorder,
    p.scaleLock,
    p.scaleSide,
    p.scaleVisible,
    p.showSeconds,
    p.showTime,
    p.theme,
    p.wicks,
    p.zone,
  ]);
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
  const previousStyle = useRef("");
  const perBarStyle = JSON.stringify([
    p.previousColor,
    candleInk.up,
    candleInk.down,
    candleInk.border,
    candleInk.downBorder,
    candleInk.wick,
    candleInk.downWick,
    p.bodies,
    p.customWick,
    p.customBorder,
  ]);
  useEffect(() => {
    const series = main.current!,
      scale = chart.current!.timeScale(),
      a = lastView.current;
    if (type === "Baseline" && view.length)
      series.applyOptions({
        baseValue: { type: "price", price: sourceValue(view[0], p.source) },
      });
    const convert = (b: Bar, i: number) =>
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
          : {
              ...b,
              time: ts(b.time),
              ...(p.previousColor &&
              i > 0 &&
              ["Candles", "Heikin Ashi", "Hollow candles"].includes(type)
                ? b.close >= view[i - 1].close
                  ? {
                      color:
                        !p.bodies || type === "Hollow candles"
                          ? "transparent"
                          : candleInk.up,
                      borderColor: p.customBorder
                        ? candleInk.border
                        : candleInk.up,
                      wickColor: p.customWick ? candleInk.wick : candleInk.up,
                    }
                  : {
                      color: p.bodies ? candleInk.down : "transparent",
                      borderColor: p.customBorder
                        ? candleInk.downBorder
                        : candleInk.down,
                      wickColor: p.customWick
                        ? candleInk.downWick
                        : candleInk.down,
                    }
                : {}),
            };
    if (playing && view.length < a.length) {
      for (const plot of plots.current) plot.setData([]);
      bands.current = [];
      draft.current = drag.current = null;
      setHover(undefined);
      first.current = true;
    }
    const range = scale.getVisibleLogicalRange();
    if (
      previousStyle.current === perBarStyle &&
      !first.current &&
      view.length > 1 &&
      view[0] === a[0] &&
      view.length >= a.length &&
      view.length <= a.length + 1 &&
      view.at(-2) === a[view.length - 2]
    )
      series.update(convert(view.at(-1)!, view.length - 1) as never);
    else series.setData(view.map(convert) as never);
    const last = view.at(-1)?.time;
    const step = period(frame);
    const key = `${last}:${step}:${playing}`;
    if (futureKey.current !== key) {
      futureGrid.current?.setData(
        last != null && step > 0 && !playing
          ? Array.from({ length: 512 }, (_, i) => ({
              time: ts(last + (i + 1) * step),
            }))
          : [],
      );
      futureKey.current = key;
    }
    previousStyle.current = perBarStyle;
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
  }, [
    view,
    type,
    frame,
    ready,
    playing,
    p.source,
    p.lineColor,
    p.rightSpace,
    perBarStyle,
    p.bodies,
    candleInk.border,
    p.customBorder,
    p.customWick,
    candleInk.down,
    candleInk.downBorder,
    candleInk.downWick,
    p.previousColor,
    candleInk.up,
    candleInk.wick,
  ]);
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
      let idx = 0;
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
              : (plots.current[idx]?.getPane().paneIndex() ??
                ch.panes().length);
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
              priceFormat: {
                type: "price" as const,
                precision,
                minMove: 10 ** -precision,
              },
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
    precision,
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
  }, [
    p.draw,
    props.selected,
    props.group,
    props.hidden,
    active,
    props.book?.rules,
    p.alertLines,
    p.activeAlerts,
    isLive,
  ]);
  useEffect(() => {
    if (
      tool === "Select" &&
      drag.current &&
      !drag.current.create &&
      !props.hidden &&
      !props.locked &&
      active &&
      !props.pick
    )
      return;
    marquee.current = null;
    lastPointer.current = null;
    draft.current = null;
    drag.current = null;
    markStep(0);
    aimAt.current = null;
    aimingFinger.current = null;
    arm(false);
    if (aiming) chart.current?.clearCrosshairPosition();
    overPosition.current = "";
    if (canvas.current) canvas.current.style.cursor = "";
    if (tool !== "Cursor") ruler.current = null;
    repaint.current();
  }, [tool, props.locked, props.hidden, active, props.pick, aiming]);
  function pos(e: React.PointerEvent) {
    const b = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  }
  function hoveredPlan(v: XY) {
    return shapes.findLast(
      (d) =>
        d.tool.endsWith("position") &&
        d.points.length === 3 &&
        !d.hidden &&
        (!d.frame || d.frame === frame) &&
        (!replay || d.points.every((pt) => pt.t <= bars.at(-1)!.time)) &&
        positionHit(d.points.map(xy), v),
    );
  }
  function trackPosition(e: React.PointerEvent) {
    if (
      !active ||
      drag.current ||
      !bars.length ||
      props.hidden ||
      props.pick ||
      measuring ||
      !["Cursor", "Select"].includes(tool)
    )
      return;
    const pt = pos(e),
      hit = hoveredPlan(pt);
    const next = hit?.id ?? "";
    const n = hit ? positionHandle(hit.points.map(xy), pt) : -1;
    canvas.current!.style.cursor =
      hit && !hit.locked && !props.locked
        ? n === 3
          ? "ew-resize"
          : n === 1 || n === 2
            ? "ns-resize"
            : "move"
        : "";
    if (overPosition.current !== next) {
      overPosition.current = next;
      repaint.current();
    }
  }
  function advance() {
    const action = drag.current,
      item = draft.current;
    if (!item || !action) return;
    const repeat = freePaths.includes(item.tool);
    if (repeat && item.points.length < 256)
      item.points = [...item.points, item.points.at(-1)!];
    if (++action.anchor >= item.points.length) return finish();
    action.awaiting = true;
    markStep(action.anchor);
    repaint.current();
  }
  function finishPath() {
    if (
      !draft.current ||
      !drag.current ||
      !freePaths.includes(draft.current.tool)
    )
      return;
    draft.current = {
      ...draft.current,
      points: draft.current.points.slice(0, drag.current.anchor),
    };
    if (draft.current.points.length < 2) draft.current = null;
    finish();
  }
  // On touch, the finger acts as a trackpad. A separate tap confirms
  // the crosshair position; neither touch-down nor lifting a drag saves a point.
  function startAim(e: React.PointerEvent) {
    if (!aiming || e.pointerType !== "touch") return down(e);
    if (!e.isPrimary || aimingFinger.current) return;
    e.preventDefault();
    const { width, height } = chart.current!.paneSize();
    aimingFinger.current = {
      id: e.pointerId,
      start: pos(e),
      origin: aimAt.current ?? { x: width / 2, y: height / 2 },
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function positionAim(e: React.PointerEvent, at: XY) {
    const { width, height } = chart.current!.paneSize();
    aimAt.current = {
      x: Math.max(0, Math.min(width - 1, at.x)),
      y: Math.max(0, Math.min(height - 1, at.y)),
    };
    arm(true);
    if (drag.current?.awaiting) move(e, aimAt.current);
    repaint.current();
  }
  function moveAim(e: React.PointerEvent) {
    if (!aiming || e.pointerType !== "touch") return move(e);
    const a = aimingFinger.current;
    if (!a || a.id !== e.pointerId) return;
    const v = pos(e);
    if (!a.moved && dist(v, a.start) < 5) return;
    a.moved = true;
    positionAim(e, {
      x: a.origin.x + v.x - a.start.x,
      y: a.origin.y + v.y - a.start.y,
    });
  }
  function releaseAim(e: React.PointerEvent) {
    if (!aiming || e.pointerType !== "touch") return end(e);
    const a = aimingFinger.current;
    if (!a || a.id !== e.pointerId) return;
    moveAim(e);
    aimingFinger.current = null;
    if (a.moved) return;
    if (!armed || !aimAt.current) return positionAim(e, pos(e));
    const target = aimAt.current;
    arm(false);
    down(e, undefined, target);
    end(e, target);
  }
  function down(e: React.PointerEvent, hit?: Shape, at?: XY) {
    props.activate();
    if (e.button !== 0) return;
    if (!bars.length || props.locked || props.hidden || props.pick) return;
    const v = at ?? pos(e),
      q = point(v, props.magnet || e.ctrlKey || e.metaKey);
    if (!e.isPrimary || (drag.current && !drag.current.awaiting)) return;
    if (
      (e.ctrlKey || e.metaKey) &&
      !drag.current &&
      !measuring &&
      ["Cursor", "Select"].includes(tool) &&
      !hit &&
      !findDrawing(v)
    ) {
      e.preventDefault();
      canvas.current!.setPointerCapture(e.pointerId);
      marquee.current = { id: e.pointerId, start: v, end: v };
      return;
    }
    if (drag.current?.awaiting) {
      if (
        freePaths.includes(tool) &&
        draft.current &&
        drag.current.anchor >= 2 &&
        dist(v, xy(draft.current.points[drag.current.anchor - 1])) < 5
      ) {
        finishPath();
        return;
      }
      move(e, at);
      advance();
      return;
    }
    ruler.current = null;
    if (tool === "Eraser") {
      const hit = findDrawing(v);
      if (hit && !hit.locked) props.save(shapes.filter((d) => d.id !== hit.id));
      return;
    }
    if (
      tool === "Anchored VWAP" &&
      !bars.some((bar) => bar.time >= q.t && (bar.volume ?? 0) > 0)
    ) {
      props.notify("Tick volume unavailable at this anchor");
      return;
    }
    let s: Shape | undefined;
    if (tool === "Select" || (tool === "Cursor" && !measuring)) {
      s = hit ?? findDrawing(v);
      props.select(s?.id || "");
      if (!s || s.locked) return;
    } else {
      s = newDrawing(
        measuring ? "Measure" : tool,
        q,
        styleForTool(p, measuring ? "Measure" : tool),
      );
      if (notes.includes(tool) && !s.label) {
        s.label =
          prompt(
            tool === "Table"
              ? "Table · separate cells with | and rows with ;"
              : tool + " text",
          )
            ?.trim()
            .slice(0, 1024) || "";
        if (!s.label) return;
      }
    }
    if (!at) canvas.current!.setPointerCapture(e.pointerId);
    lastPointer.current = null;
    drag.current = {
      pointerId: e.pointerId,
      s,
      from: q,
      anchor: 1,
      create: tool !== "Select" && (tool !== "Cursor" || measuring),
      start: v,
      handle: strokes.includes(s.tool)
        ? -1
        : s.tool.endsWith("position")
          ? positionHandle(s.points.map(xy), v)
          : (s.tool === "Rectangle"
              ? handles(xy(s.points[0]), xy(s.points[1]))
              : s.points.map(xy)
            ).findIndex((pt) => dist(pt, v) < 10),
    };
    draft.current = s;
    repaint.current();
  }
  function move(e: React.PointerEvent, at?: XY) {
    const v = at ?? pos(e);
    if (marquee.current?.id === e.pointerId) {
      marquee.current.end = v;
      repaint.current();
      return;
    }
    updateDrag(v, e.pointerId, e.ctrlKey || e.metaKey, e.shiftKey);
  }
  function updateDrag(v: XY, id: number, ctrl: boolean, shift: boolean) {
    const d = drag.current;
    if (!d || !draft.current || (!d.awaiting && d.pointerId !== id)) return;
    lastPointer.current = { v, id };
    let q = point(v, props.magnet || ctrl);
    if (
      d.s.tool === "Trend line" &&
      (props.straight || shift) &&
      (d.create || d.handle >= 0)
    ) {
      q = straighten(d.s.points[d.create ? 0 : 1 - d.handle], q, xy, point);
    }
    if (
      d.create &&
      !strokes.includes(tool) &&
      !tool.endsWith("position") &&
      draft.current.points.length > 1
    ) {
      const item = draft.current;
      draft.current = {
        ...item,
        points: item.points.map((pt, i) => (i < d.anchor ? pt : q)),
      };
    } else if (d.create)
      draft.current = stretch(
        draft.current,
        q,
        point({ x: v.x, y: xy(d.from).y - 40 }),
      );
    else {
      // Body drag translates the entire plan. Edge drags never change the other prices.
      if (
        d.s.tool.endsWith("position") &&
        d.handle < 0 &&
        d.s.points.some((pt) => pt.p + q.p - d.from.p <= 0)
      )
        return;
      draft.current = {
        ...d.s,
        points:
          d.s.tool === "Rectangle" && d.handle >= 0
            ? resizeBox(d.s.points, d.handle, q)
            : d.s.tool.endsWith("position") && d.handle >= 0
              ? positionGrip(
                  d.s.points,
                  d.handle,
                  d.handle === 0
                    ? { ...q, t: d.s.points[0].t + q.t - d.from.t }
                    : q,
                )
              : d.s.points.map((pt, i) =>
                  d.handle < 0
                    ? { t: pt.t + q.t - d.from.t, p: pt.p + q.p - d.from.p }
                    : i === d.handle
                      ? q
                      : pt,
                ),
      };
    }
    repaint.current();
  }
  function end(e: React.PointerEvent, at?: XY) {
    if (marquee.current?.id === e.pointerId) {
      const { start } = marquee.current;
      marquee.current = null;
      const { width, height } = chart.current!.paneSize();
      const ids = inMarquee(
        start,
        pos(e),
        shapes.filter(
          (d) =>
            (!d.frame || d.frame === frame) &&
            (!replay || d.points.every((pt) => pt.t <= bars.at(-1)!.time)),
        ),
        xy,
        width,
        height,
        precision,
        bars,
      );
      props.selectGroup(ids);
      repaint.current();
      return;
    }
    const session = drag.current;
    if (!session || session.awaiting || session.pointerId !== e.pointerId)
      return;
    if (lastPointer.current && !strokes.includes(session.s.tool)) move(e, at);
    if (
      session.create &&
      (session.s.points.length > 2 || freePaths.includes(tool)) &&
      !tool.endsWith("position") &&
      dist(session.start, at ?? pos(e)) >= 4
    ) {
      move(e, at);
      advance();
      return;
    }
    if (
      session.create &&
      session.s.points.length > 1 &&
      dist(session.start, at ?? pos(e)) < 4
    ) {
      if (session.s.tool.endsWith("position")) {
        const { x, y } = session.start,
          a = session.from,
          dir = session.s.tool === "Long position" ? 1 : -1;
        const { width, height } = chart.current!.paneSize();
        const offset = Math.max(
          16,
          Math.min(180, height * 0.21, y * 0.82, (height - y) * 0.82),
        );
        const size = Math.min(
          Math.abs(point({ x, y: y + offset }).p - a.p) || a.p * 0.002,
          a.p * 0.99,
        );
        const end = point({ x: x + Math.min(175, width * 0.32), y }).t;
        const t = Math.max(a.t + period(frame), end);
        draft.current = {
          ...session.s,
          points: [a, { t, p: a.p - dir * size }, { t, p: a.p + dir * size }],
        };
        finish();
        return;
      }
      session.awaiting = true;
      markStep(1);
      return;
    }
    finish();
  }
  function finish() {
    markStep(0);
    const s = draft.current;
    draft.current = null;
    drag.current = null;
    repaint.current();
    if (s?.tool === "Measure") {
      ruler.current = s;
      measure(false);
      props.select("");
      return;
    }
    if (s && replay && s.points.some((pt) => pt.t > bars.at(-1)!.time)) {
      props.notify("Draw within replay history");
      return;
    }
    if (s && shapes.find((d) => d.id === s.id) === s) return;
    if (
      s &&
      (!s.tool.endsWith("position") ||
        (positionMetrics(s) && s.points[0].t !== s.points[1].t))
    ) {
      props.save(
        shapes.some((x) => x.id === s.id)
          ? shapes.map((x) => (x.id === s.id ? s : x))
          : [...shapes, s],
      );
      props.select(s.id);
    }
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
    Number.isFinite(value) ? value.toFixed(precision) : "—";
  const previous = b ? view[view.lastIndexOf(b) - 1]?.close : undefined;
  const change = b && previous ? b.close - previous : undefined;
  const custom = useProgram(
    chart,
    ready,
    p,
    index,
    bars,
    frame,
    now,
    !playing && isLive ? appliedStamp : undefined,
    props.notify,
  );
  // Keep the attached script and its diagnostics visible after returning
  // from the phone editor. Manual expand/collapse always takes precedence.
  const collapsed = folded ?? (props.phone && !custom.program && !issue);
  function resetView() {
    chart.current?.timeScale().resetTimeScale();
    chart.current
      ?.priceScale(p.scaleSide.toLowerCase())
      .applyOptions({ autoScale: true });
  }
  function horizontal(at: Point) {
    const line = newDrawing(
      "Horizontal line",
      at,
      styleForTool(p, "Horizontal line"),
    );
    props.save([...shapes, line]);
    props.select(line.id);
  }
  async function quickAlert(at: Point) {
    if (!props.book || !Number.isFinite(at.p) || at.p <= 0) return;
    const level = +at.p.toFixed(precision);
    if (
      level > 0 &&
      (await props.book.change({
        symbol,
        frame,
        source: "Price",
        period: 14,
        direction: "touch",
        level,
        enabled: true,
        recurring: false,
      }))
    )
      props.notify("Alert saved · " + props.book.statusFor(symbol));
  }
  function showMenu(v: XY, quick = false) {
    const canvasEl = canvas.current;
    if (!canvasEl || !bars.length || props.pick) return;
    const r = canvasEl.getBoundingClientRect();
    if (v.x < 0 || v.y < 0 || v.x >= r.width || v.y >= r.height) return;
    props.activate();
    const height = quick ? 124 : 424,
      width = 310;
    menu({
      x: canvasEl.offsetLeft + Math.max(0, Math.min(v.x, r.width - width)),
      y: Math.max(0, Math.min(v.y, r.height - height)),
      point: point(v),
      quick,
      object: quick ? undefined : findDrawing(v),
    });
  }
  useEffect(() => {
    if (!active || props.pick) return;
    const key = (e: KeyboardEvent) => {
      if (
        document.querySelector("dialog[open],aside.panel") ||
        (e.target as Element)?.closest(
          "input,textarea,select,[contenteditable=true]",
        )
      )
        return;
      if (e.key === "Enter" && drag.current?.awaiting) {
        finishPath();
        return;
      }
      if (e.key === "Escape") {
        marquee.current = null;
        selectAlert("");
        markStep(0);
        ruler.current = null;
        measure(false);
        drag.current = null;
        draft.current = null;
        repaint.current();
      }
      if (!e.altKey || e.shiftKey || e.metaKey || e.ctrlKey) return;
      if (e.code === "KeyR") {
        e.preventDefault();
        resetView();
        return;
      }
      if (!bars.length || !cursor.current) return;
      if (e.code === "KeyA" && props.book) {
        e.preventDefault();
        void quickAlert(point(cursor.current));
      }
      if (e.code === "KeyH" && !props.locked && !props.hidden) {
        e.preventDefault();
        const q = point(cursor.current);
        if (!replay || q.t <= bars.at(-1)!.time) horizontal(q);
      }
    };
    const modifiers = (e: KeyboardEvent) => {
      const last = lastPointer.current;
      if (last && drag.current && ["Shift", "Control", "Meta"].includes(e.key))
        updateDrag(last.v, last.id, e.ctrlKey || e.metaKey, e.shiftKey);
    };
    const reset = () => {
      marquee.current = null;
      repaint.current();
    };
    window.addEventListener("blur", reset);
    window.addEventListener("keydown", modifiers);
    window.addEventListener("keyup", modifiers);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("blur", reset);
      window.removeEventListener("keydown", modifiers);
      window.removeEventListener("keyup", modifiers);
      window.removeEventListener("keydown", key);
    };
  });
  const priceText = context?.point.p.toFixed(precision);
  const removable = shapes.filter(
    (d) =>
      !d.locked &&
      (!replay || d.points.every((pt) => pt.t <= bars.at(-1)!.time)),
  );
  return (
    <div
      onPointerDownCapture={(e) => {
        props.activate();
        if (!(e.target as Element).closest(".priceAlert,dialog"))
          selectAlert("");
      }}
      className={
        "chart " +
        (active ? "focused" : "") +
        (p.bidCards && !replay && isLive && quote && p.statusLine
          ? " withQuotes"
          : "")
      }
      style={
        {
          "--chart-bg": p.bg,
          "--chart-fg": p.axisColor,
          "--chip-bg":
            p.bg +
            Math.round((255 * p.indicatorOpacity) / 100)
              .toString(16)
              .padStart(2, "0"),
        } as React.CSSProperties
      }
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
              {custom.program && (
                <section>
                  <b>{custom.program.title}</b>
                  {custom.at(at.time).map((item, i) => (
                    <div className="between" key={i}>
                      {item.name}
                      <strong>{format(item.value)}</strong>
                    </div>
                  ))}
                </section>
              )}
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
              {p.symbolIcon && <Coin symbol={symbol} />}
              <b className={p.longTitle ? "compactSymbol" : ""}>{symbol}</b>
              {p.longTitle && (
                <span className="fullTitle">
                  {names[symbols.indexOf(symbol)]}
                </span>
              )}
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
      {aiming && (
        <div className="aimHint" role="status">
          <span>
            {freePaths.includes(tool)
              ? step + " points"
              : step +
                1 +
                " / " +
                (tool.endsWith("position") ? 1 : anchorCount(tool))}
          </span>
          {armed
            ? step === 0
              ? "Tap to set first point"
              : step + 1 === anchorCount(tool) && !freePaths.includes(tool)
                ? "Tap to finish"
                : "Tap to set next point"
            : step
              ? "Move to next point"
              : "Move cursor to start point"}
          {freePaths.includes(tool) && step > 1 && (
            <button onClick={finishPath}>Finish</button>
          )}
          <button aria-label="Cancel drawing" onClick={() => props.select("")}>
            <X />
          </button>
        </div>
      )}
      <div
        className="plot"
        onPointerMoveCapture={trackPosition}
        onPointerDownCapture={(e) => {
          if (
            tool !== "Cursor" ||
            !active ||
            measuring ||
            props.pick ||
            props.hidden ||
            props.locked ||
            e.button !== 0 ||
            !bars.length ||
            !(e.target as Element).closest(".surface")
          )
            return;
          // Claim the gesture before the chart's native listeners start a pan.
          const point = pos(e);
          const pane = chart.current!.paneSize();
          if (
            point.x < 0 ||
            point.y < 0 ||
            point.x >= pane.width ||
            point.y >= pane.height
          )
            return;
          const hit = findDrawing(point);
          if ((!hit && !e.ctrlKey && !e.metaKey) || hit?.locked) return;
          e.stopPropagation();
          e.preventDefault();
          down(e, hit);
        }}
        onPointerLeave={(e) => {
          // Touch pointers leave on finger lift, before the next tap on +.
          if (e.pointerType === "touch") return;
          if (plus.current) plus.current.style.visibility = "hidden";
          cursor.current = null;
          overPosition.current = "";
          repaint.current();
        }}
        onDoubleClick={(e) => {
          if (aiming || drag.current || freePaths.includes(tool)) return;
          if (
            !canvas.current ||
            !bars.length ||
            props.pick ||
            !(e.target as Element).closest(".surface,.ink")
          )
            return;
          const r = canvas.current.getBoundingClientRect(),
            x = e.clientX - r.x,
            y = e.clientY - r.y;
          if (x < 0 || x >= r.width || y < 0 || y >= r.height) return;
          const hit = findDrawing({ x, y });
          if (hit && !hit.locked) props.editObject(hit.id);
        }}
        onContextMenu={(e) => {
          if (!canvas.current || !bars.length || props.pick) return;
          e.preventDefault();
          const r = canvas.current.getBoundingClientRect();
          if (!aiming) showMenu({ x: e.clientX - r.x, y: e.clientY - r.y });
        }}
      >
        {table && (
          <BarTable
            bars={bars}
            symbol={symbol}
            digits={precision}
            zone={p.zone}
            close={() => showTable(false)}
          />
        )}
        {context && (
          <div
            className={"chartMenu" + (context.quick ? " quickMenu" : "")}
            role="menu"
            onClick={() => menu(null)}
          >
            <div
              style={{
                left: context.x,
                top: context.y,
                maxHeight: "calc(100% - " + context.y + "px)",
              }}
            >
              {!context.quick && (
                <>
                  {context.object && !context.object.locked && (
                    <button
                      onClick={() => props.editObject(context.object!.id)}
                    >
                      <Settings />
                      {context.object.tool} settings
                    </button>
                  )}
                  <button onClick={resetView}>
                    <RotateCcw />
                    Reset chart view<kbd>Alt R</kbd>
                  </button>
                  <button
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(priceText!);
                        props.notify("Price copied");
                      } catch {
                        props.notify("Clipboard access unavailable");
                      }
                    }}
                  >
                    <Copy />
                    Copy price {priceText}
                  </button>
                  {props.paste && !props.locked && !props.hidden && (
                    <button onClick={props.paste}>
                      <Clipboard />
                      Paste drawing<kbd>Ctrl V</kbd>
                    </button>
                  )}
                  <hr />
                </>
              )}
              {props.book && context.point.p > 0 && (
                <button onClick={() => void quickAlert(context.point)}>
                  <Bell />
                  Add alert on {symbol} at {priceText}
                  <kbd>Alt A</kbd>
                </button>
              )}
              {!props.locked &&
                !props.hidden &&
                Number.isFinite(context.point.p) &&
                (!replay || context.point.t <= bars.at(-1)!.time) && (
                  <button onClick={() => horizontal(context.point)}>
                    <Minus />
                    Horizontal line at {priceText}
                    <kbd>Alt H</kbd>
                  </button>
                )}
              {!context.quick && (
                <>
                  <hr />
                  <button
                    onClick={() => {
                      pinned.current = pinned.current ? null : context.point;
                      repaint.current();
                    }}
                  >
                    <Lock />
                    {pinned.current
                      ? "Unlock vertical cursor"
                      : "Lock vertical cursor by time"}
                  </button>
                  <button onClick={() => showTable(true)}>
                    <Table2 />
                    Table view
                  </button>
                  <button onClick={props.openTree}>
                    <Layers3 />
                    Object tree
                  </button>
                  {!replay && (
                    <button onClick={props.openTemplates}>
                      <PanelTop />
                      Chart templates
                    </button>
                  )}
                  <button onClick={() => screenshot.current()}>
                    <Camera />
                    Take a snapshot
                  </button>
                  {!props.locked && !!removable.length && (
                    <button
                      onClick={() => {
                        if (
                          confirm(
                            "Remove unlocked drawings for " + symbol + "?",
                          )
                        ) {
                          props.save(
                            shapes.filter((d) => !removable.includes(d)),
                          );
                          props.select("");
                        }
                      }}
                    >
                      <Trash2 />
                      Remove {removable.length} drawing
                      {removable.length > 1 ? "s" : ""}
                    </button>
                  )}
                  {!!cell.studies.length && (
                    <button
                      onClick={() => {
                        if (confirm("Remove all indicators on this chart?"))
                          props.onStudies([]);
                      }}
                    >
                      <Trash2 />
                      Remove {cell.studies.length} indicator
                      {cell.studies.length > 1 ? "s" : ""}
                    </button>
                  )}
                  <hr />
                  <button onClick={props.settings}>
                    <Settings />
                    Chart settings
                  </button>
                </>
              )}
            </div>
          </div>
        )}
        {!!bars.length &&
          !props.pick &&
          tool === "Cursor" &&
          p.pricePlus &&
          p.scaleVisible &&
          p.crosshair !== "Hidden" &&
          (props.book || (!props.locked && !props.hidden)) && (
            <button
              ref={plus}
              style={{ borderRadius: 0, visibility: "hidden" }}
              className={"pricePlus " + p.scaleSide}
              title="Price actions"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => {
                if (props.phone && plus.current)
                  plus.current.style.visibility = "hidden";
                if (cursor.current)
                  showMenu(
                    {
                      ...cursor.current,
                      x: Math.max(
                        0,
                        Math.min(
                          cursor.current.x,
                          canvas.current!.clientWidth - 1,
                        ),
                      ),
                    },
                    true,
                  );
              }}
            >
              <Plus />
            </button>
          )}
        {p.alertLines && props.book && !!bars.length && (
          <div className={"alertLayer " + p.scaleSide} ref={levels}>
            {props.book.rules
              .filter(
                (r) =>
                  r.symbol === symbol &&
                  r.source === "Price" &&
                  (!p.activeAlerts || r.enabled),
              )
              .map((rule) => (
                <AlertLine
                  key={rule.id}
                  rule={rule}
                  selected={active && alertId === rule.id}
                  select={() => selectAlert(rule.id ?? "")}
                  digits={precision}
                  notice={props.notify}
                  book={props.book!}
                  repaint={() => repaint.current()}
                  price={(y) =>
                    y < 0 || y > (canvas.current?.clientHeight ?? 0)
                      ? null
                      : (main.current?.coordinateToPrice(y) ?? null)
                  }
                />
              ))}
          </div>
        )}
        {p.statusLine && p.bidCards && isLive && !replay && quote && (
          <div className="bidCards">
            <span>
              {quote.price.toFixed(precision)}
              <small>BID</small>
            </span>
            {quote.ask != null && (
              <>
                <small title="Spread">
                  {(quote.ask - quote.price).toFixed(precision)}
                </small>
                <span>
                  {quote.ask.toFixed(precision)}
                  <small>ASK</small>
                </span>
              </>
            )}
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
        {aiming && (
          <>
            <div
              ref={aimLayer}
              className={"drawingAim " + p.scaleSide}
              aria-label="Drawing crosshair"
            >
              <i />
              <output />
              <time />
            </div>
          </>
        )}
        {!aiming && step > 0 && (
          <div className="anchorHint" role="status">
            {tool} ·{" "}
            {freePaths.includes(tool)
              ? step + " points"
              : "Point " +
                (step + 1) +
                " of " +
                (draft.current?.points.length ?? 2)}
            {freePaths.includes(tool) && step > 1 && (
              <button onClick={finishPath}>Finish</button>
            )}
            <button
              onClick={() => {
                draft.current = null;
                drag.current = null;
                markStep(0);
                repaint.current();
              }}
            >
              Cancel
            </button>
          </div>
        )}
        <div
          className={"planTags " + p.scaleSide}
          ref={priceTags}
          hidden
          aria-label="Position price levels"
        >
          <div ref={labelList} />
          <time title="Start" />
          <time title="End" />
        </div>
        <canvas
          ref={canvas}
          className="ink"
          style={{
            pointerEvents:
              active &&
              (measuring || tool !== "Cursor") &&
              !props.locked &&
              !props.hidden &&
              !props.pick
                ? "auto"
                : "none",
          }}
          onPointerDown={startAim}
          onPointerMove={moveAim}
          onPointerUp={releaseAim}
          onPointerCancel={(e) => {
            if (marquee.current) {
              marquee.current = null;
              repaint.current();
              return;
            }
            if (aiming && e.pointerType === "touch") {
              if (aimingFinger.current?.id === e.pointerId)
                aimingFinger.current = null;
              return;
            }
            if (drag.current && drag.current.pointerId !== e.pointerId) return;
            markStep(0);
            drag.current = null;
            measure(false);
            draft.current = null;
            repaint.current();
          }}
        />
        {!!bars.length && message && message !== "Loading history…" && (
          <button
            style={{
              position: "absolute",
              bottom: 42,
              left: 12,
              zIndex: 5,
              background: "var(--bg, #111)",
              color: "var(--text, #fff)",
              padding: "4px 8px",
            }}
            onClick={() => retryLoad.current()}
          >
            History unavailable · Retry
          </button>
        )}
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
                <button onClick={() => retryLoad.current()}>
                  <RefreshCw /> Retry history
                </button>
              </>
            )}
          </div>
        )}
        {p.studyNames && !!bars.length && (
          <small className="plotNote">
            {!collapsed && custom.program && (
              <span className="studyChip customPlot">
                <button title="Open script editor" onClick={props.openLab}>
                  {custom.program.title} {custom.summary} ·{" "}
                  {custom.forming ? "Developing" : "Script"}{" "}
                  {custom.error ||
                    (p.studyValues && at
                      ? custom
                          .at(at.time)
                          .map((a) => format(a.value))
                          .join(" ")
                      : "")}
                </button>
                <span className="chipActions">
                  <button
                    title={custom.hidden ? "Show script" : "Hide script"}
                    onClick={() => props.setScriptVisible(custom.hidden)}
                  >
                    {custom.hidden ? <EyeOff /> : <Eye />}
                  </button>
                  <button
                    title={custom.program.title + " settings"}
                    onClick={props.scriptSettings}
                  >
                    <Settings />
                  </button>
                  <button
                    title="Remove script from chart"
                    onClick={props.detach}
                  >
                    <X />
                  </button>
                </span>
              </span>
            )}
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
            {(cell.studies.length > 0 || !!custom.program) && (
              <button
                className="foldStudies"
                title={collapsed ? "Expand studies" : "Collapse studies"}
                onClick={() => collapse(!collapsed)}
              >
                {collapsed ? (
                  <>
                    <ChevronDown />
                    {cell.studies.length + Number(!!custom.program)}
                  </>
                ) : (
                  <ChevronUp />
                )}
              </button>
            )}
          </small>
        )}
        {showCountdown && lastBar && (
          <small
            ref={timerLabel}
            className={"count " + p.scaleSide}
            aria-label="Current price and candle close countdown"
            style={{
              position: "absolute",
              left: p.scaleSide === "Left" ? 0 : "auto",
              right: p.scaleSide === "Right" ? 0 : "auto",
              transform: "none",
              boxSizing: "border-box",
              background: p.theme === "Light" ? "#111111" : "#eeeeee",
              color: p.theme === "Light" ? "#ffffff" : "#111111",
              borderRadius: 2,
              padding: "2px 5px",
              fontFamily: "IBM Plex Mono",
              fontSize: p.axisSize,
              lineHeight: `${p.axisSize + 3}px`,
              textAlign: p.scaleSide === "Right" ? "left" : "right",
              whiteSpace: "nowrap",
              pointerEvents: "none",
              zIndex: 6,
            }}
          >
            <span style={{ display: "block" }}>
              {axisPrice(lastBar.close, precision)}
            </span>
            <span style={{ display: "block", opacity: 0.8 }}>
              {countdownText}
            </span>
          </small>
        )}
      </div>
    </div>
  );
}
