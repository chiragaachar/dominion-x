import { useEffect, useRef, useState, useMemo } from "react";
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
  applyTick,
  closeAt,
  duration,
  ha,
  overlays,
  period,
  stamp,
} from "./domain";
import { drawing, dist, newDrawing, snap, stretch, XY } from "./drawing";
import { get, api } from "./cloud";
type Main = ISeriesApi<"Candlestick"> | ISeriesApi<"Line">;
export type Replay = {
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
  p: Pref;
  activate: () => void;
  quote?: Quote;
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
  register: (fn: () => void) => void;
  reset: number;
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
  const precision = quote?.digits ?? digits;
  const avail = !!api && state !== "Market data unavailable",
    isLive = state === "Live";
  useEffect(() => {
    let stop = false,
      busy = false,
      done = false;
    first.current = true;
    setHistory([]);
    setHover(undefined);
    const load = async (more = false) => {
      if (busy || stop || done || live.current.replay) return;
      if (!api) {
        setMessage("Market data unavailable");
        return;
      }
      busy = true;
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
          setHistory(a);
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
      } catch {
        if (!stop) setMessage("Market data unavailable");
      } finally {
        busy = false;
      }
    };
    older.current = () => {
      if (raw.current.length) void load(true);
    };
    void load();
    return () => {
      stop = true;
    };
  }, [symbol, frame, avail, isLive, props.reset]);
  useEffect(() => {
    if (
      !quote ||
      !isLive ||
      replay ||
      quote.symbol !== symbol ||
      Date.now() - quote.stamp > 20000
    )
      return;
    setHistory((a) => applyTick(a, quote, frame));
    setMessage("");
  }, [quote, frame, symbol, replay, isLive]);
  const cutoff = replay ? closeAt(bars.at(-1)?.time || 0, frame) : now / 1000;
  const lastTime = bars.at(-1)?.time,
    firstTime = bars[0]?.time;
  useEffect(() => {
    let stop = false;
    setSources({});
    if (!sourceKey || !lastTime) return;
    for (const f of new Set(sourceKey.split(","))) {
      void (async () => {
        let before = closeAt(lastTime, frame),
          a: Bar[] = [];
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
          a = [...part.filter((b: Bar) => b.time < before), ...a];
          if (a.length === 0 || a[0].time >= before) break;
          before = a[0].time;
          if (firstTime && before <= firstTime - 60 * period(f)) break;
        }
        if (!stop) setSources((x) => ({ ...x, [f]: a }));
      })().catch(() => {
        if (!stop) setIssue("Indicator history unavailable");
      });
    }
    return () => {
      stop = true;
    };
  }, [sourceKey, lastTime, firstTime, symbol, frame]);
  function xy(q: Point): XY {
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
  }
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
      if (!live.current.pick || e.logical == null) return;
      const a = raw.current.filter(
          (b) => closeAt(b.time, frame) <= Date.now() / 1000,
        ),
        i = Math.round(e.logical);
      if (a[i])
        live.current.onReplay({
          bars: a,
          start: i + 1,
          end: i + 1,
          speed: 1,
          run: false,
        });
    });
    const track = () => redraw();
    node.addEventListener("pointermove", track);
    node.addEventListener("wheel", track);
    live.current.register(() => {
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
    });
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
  }, [symbol, frame, type, p.zone, index, p.bg, p.up]);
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
  }, [view, type, ready]);
  useEffect(() => {
    setHover(undefined);
    chart.current?.timeScale().scrollToPosition(5, false);
  }, [playing]);
  const worker = useRef<Worker | null>(null),
    job = useRef(0);
  const plots = useRef<ISeriesApi<"Line" | "Histogram">[]>([]);
  useEffect(() => {
    const ch = chart.current!,
      w = new Worker(new URL("./studies.worker.ts", import.meta.url));
    worker.current = w;
    plots.current = [];
    const studies = JSON.parse(studyKey) as Cell["studies"];
    w.onmessage = (e) => {
      if (
        e.data.id !== job.current ||
        chart.current !== ch ||
        worker.current !== w
      )
        return;
      let pane = 0,
        idx = 0;
      const results = e.data.results as Series[][];
      const missing: string[] = [];
      results.forEach((rows, i) => {
        const s = studies[i],
          layer = overlays.includes(s.name) ? 0 : ++pane;
        if (
          rows.length &&
          !rows.some((row) => row.values.some(Number.isFinite))
        )
          missing.push(s.name);
        rows.forEach((r, j) => {
          let plot = plots.current[idx++];
          if (!plot) {
            const color = [s.color, "#f4b663", "#a997ff"][j % 3];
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
      w.onmessage = null;
      w.terminate();
      if (chart.current === ch)
        for (const plot of plots.current) ch.removeSeries(plot);
      plots.current = [];
    };
  }, [ready, studyKey, playing]);
  useEffect(() => {
    const id = ++job.current;
    if (studyKey === "[]") {
      setIssue("");
      return;
    }
    worker.current?.postMessage({
      id,
      bars,
      frame,
      studies: JSON.parse(studyKey),
      sources,
      end: cutoff,
    });
  }, [bars, frame, studyKey, sources, ready, cutoff]);
  useEffect(() => {
    repaint.current();
  }, [props.selected, props.hidden, active]);
  function pos(e: React.PointerEvent) {
    const b = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  }
  function down(e: React.PointerEvent) {
    props.activate();
    if (!bars.length || props.locked || props.hidden || props.pick) return;
    const v = pos(e),
      q = point(v, props.magnet),
      ctx = canvas.current!.getContext("2d")!,
      { width, height } = chart.current!.paneSize();
    let s: Shape | undefined;
    if (tool === "Select") {
      s = [...shapes]
        .reverse()
        .find((d) => drawing(ctx, d, xy, width, height, false, v));
      repaint.current();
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
        <b>{symbol}</b>
        <span>{frame}</span>
        <span className={isLive && !replay ? "positive" : ""}>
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
      <div className="plot">
        <div className="surface" ref={host} />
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
          <div className="empty">{message || "Market data unavailable"}</div>
        )}
        <small className="plotNote">
          {issue ||
            cell.studies
              .filter((s) => s.show)
              .map((s) => s.name + " " + s.n + (s.frame ? " · " + s.frame : ""))
              .join("   ")}
          {cell.studies.some((s) =>
            ["Volume", "Volume MA", "OBV", "MFI", "VWAP"].includes(s.name),
          )
            ? " · Tick volume"
            : ""}
        </small>
        {!!count && <small className="count">{duration(count)}</small>}
      </div>
    </div>
  );
}
