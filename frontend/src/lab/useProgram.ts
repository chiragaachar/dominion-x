import { priceDigits } from "../prices";
import { configuredSource, inputFields } from "./inputs";
import { useMemo, useRef, useEffect, useState, type RefObject } from "react";
import {
  LineSeries,
  HistogramSeries,
  LineType,
  type IChartApi,
  type UTCTimestamp,
  type ISeriesApi,
} from "lightweight-charts";
import type { Bar, Pref } from "../domain";
import { closeAt } from "../domain";
import { versioned } from "./libraries";
import { ScriptLayer } from "./scriptLayer";
import { observedAlerts } from "./context";
import { completed } from "./model";
import { openProgram, type Result } from "./jobs";

// Reuse one bounded worker across chart updates. A source or chart change resets the live journal.
export function useProgram(
  chart: RefObject<IChartApi | null>,
  ready: number,
  p: Pref,
  index: number,
  bars: Bar[],
  frame: string,
  now: number,
  stamp?: number,
  notify?: (message: string) => void,
) {
  const program = p.programs.find((x) => x.id === p.links[index]),
    latest = useRef({ bars, now, notify });
  latest.current = { bars, now, notify };
  const last = bars.at(-1),
    end =
      last && closeAt(last.time, frame) <= now / 1000
        ? last.time
        : bars.at(-2)?.time;
  const start = bars[0]?.time;
  const liveStamp =
    last &&
    stamp &&
    stamp >= last.time * 1000 &&
    stamp < closeAt(last.time, frame) * 1000 &&
    now < closeAt(last.time, frame) * 1000 &&
    now - stamp <= 20000
      ? stamp
      : undefined;
  const symbol = p.cells[index].symbol;
  const session = useRef<ReturnType<typeof openProgram> | null>(null);
  const [values, set] = useState<{ result: Result; times: number[] } | null>(
    null,
  );
  const [error, warn] = useState("");
  const prefs = p.scriptOptions[index + ":" + p.links[index]];
  const hidden = !!prefs?.hidden;
  const visible = !hidden && (!prefs?.frame || prefs.frame === frame);
  const source = useMemo(
    () =>
      visible && program
        ? configuredSource(program.source, prefs?.inputs)
        : undefined,
    [visible, program, prefs?.inputs],
  );
  const summary = useMemo(
    () =>
      source && prefs?.status
        ? inputFields(source)
            .map((f) => f.value)
            .join(" · ")
        : "",
    [source, prefs?.status],
  );
  const showBoxes = prefs?.boxes !== false,
    showLines = prefs?.lines !== false;
  const imports = source?.includes("import ")
    ? JSON.stringify(
        p.programs
          .filter((x) => versioned.test(x.title))
          .map(({ title, source }) => ({ title, source })),
      )
    : "";
  const lines = useRef<(ISeriesApi<"Line"> | ISeriesApi<"Histogram">)[]>([]);
  useEffect(() => {
    const currentChart = () => chart.current;
    const ch = currentChart();
    if (!ch || !ready || !source) return;
    return () => {
      if (currentChart() === ch)
        for (const s of lines.current) ch.removeSeries(s);
      lines.current = [];
    };
  }, [
    chart,
    ready,
    source,
    showBoxes,
    showLines,
    imports,
    p.scaleSide,
    p.lineColor,
    p.axisColor,
  ]);
  useEffect(() => {
    const currentChart = () => chart.current;
    const ch = currentChart();
    warn("");
    set(null);
    if (!ch || !ready || !source) return;
    let prior: number | undefined;
    const layer = new ScriptLayer();
    const task = openProgram(
      source,
      { symbol, frame },
      (r, data) => {
        if (chart.current !== ch) return;
        warn("");
        const markerOnly =
          !r.plots.length &&
          r.overlay &&
          (r.visuals.markerCalls > 0 || !!r.visuals.drawingFrame);
        const count = r.evaluatedBars ?? data.length;
        if (count !== data.length) data = data.slice(0, count);
        const notices = observedAlerts(prior, data, r.forming, r.alerts);
        if (notices.length)
          latest.current.notify?.(symbol + " · " + notices.join(" / "));
        prior = r.forming ? data.at(-1)?.time : undefined;
        const pane = r.overlay
          ? 0
          : (lines.current[0]?.getPane().paneIndex() ?? ch.panes().length);
        r.plots.forEach(
          ({ name, color, width, values, style, colors, hidden }, i) => {
            let line = lines.current[i];
            if (!line) {
              const options = {
                priceFormat: {
                  type: "price" as const,
                  precision: priceDigits(symbol),
                  minMove: 10 ** -priceDigits(symbol),
                },
                title: pane && !hidden ? name : "",
                ...(hidden ? { autoscaleInfoProvider: () => null } : {}),
                color: hidden
                  ? "transparent"
                  : (color ?? [p.lineColor, p.axisColor, "#737373"][i % 3]),
                priceScaleId: p.scaleSide.toLowerCase(),
                priceLineVisible: false,
                lastValueVisible: false,
              };
              line =
                style === "histogram" || style === "columns"
                  ? ch.addSeries(HistogramSeries, options, pane)
                  : ch.addSeries(
                      LineSeries,
                      {
                        ...options,
                        lineVisible: !hidden && style !== "linebr",
                        crosshairMarkerVisible: !hidden,
                        lineType:
                          style === "stepline"
                            ? LineType.WithSteps
                            : LineType.Simple,
                        lineWidth: width as 1 | 2 | 3 | 4,
                        lineStyle: !color && i % 3 === 2 ? 2 : 0,
                      },
                      pane,
                    );
              lines.current.push(line);
              if (i === 0) line.attachPrimitive(layer);
              if (pane) ch.panes()[pane]?.setStretchFactor(0.3);
            }
            line.setData(
              data.map((b, j) =>
                Number.isFinite(values[j])
                  ? {
                      time: b.time as UTCTimestamp,
                      value: values[j],
                      ...(!hidden && colors ? { color: colors[j] } : {}),
                    }
                  : { time: b.time as UTCTimestamp },
              ),
            );
          },
        );
        // The transparent host puts a marker-only study on the real price
        // scale. It never appears in plot values, the legend or the inspector.
        if (markerOnly) {
          if (!lines.current[0]) {
            const anchor = ch.addSeries(
              LineSeries,
              {
                color: "transparent",
                lineVisible: false,
                priceScaleId: p.scaleSide.toLowerCase(),
                priceLineVisible: false,
                lastValueVisible: false,
                crosshairMarkerVisible: false,
                autoscaleInfoProvider: () => null,
              },
              0,
            );
            anchor.attachPrimitive(layer);
            lines.current.push(anchor);
          }
          lines.current[0].setData(
            data.map((b) => ({ time: b.time as UTCTimestamp, value: b.close })),
          );
        }
        const times = data.map((b) => b.time);
        layer.update(
          {
            ...r,
            visuals: {
              ...r.visuals,
              marks: r.visuals.marks.filter(
                (m) =>
                  (showBoxes || m.kind !== "box") &&
                  (showLines || m.kind !== "line"),
              ),
            },
          },
          times,
          p.axisColor,
        );
        set({ result: r, times });
        if (
          !markerOnly &&
          (!r.plots.length ||
            !r.plots.some((plot) => plot.values.some(Number.isFinite)))
        )
          warn("No plot values · check history and inputs");
      },
      (err) => {
        for (const line of lines.current) line.setData([]);
        set(null);
        layer.update();
        warn(err);
      },
    );
    session.current = task;
    return () => {
      task.stop();
      session.current = null;
    };
  }, [
    source,
    showBoxes,
    showLines,
    imports,
    ready,
    chart,
    frame,
    symbol,
    p.scaleSide,
    p.lineColor,
    p.axisColor,
  ]);
  useEffect(() => {
    const task = session.current;
    if (!task) return;
    const current = latest.current;
    const data = liveStamp
      ? current.bars.slice(-5000)
      : completed(current.bars, frame, current.now);
    if (!data.length) {
      set(null);
      for (const line of lines.current) line.setData([]);
      return;
    }
    const tail = data.at(-1)!;
    for (const line of lines.current) {
      if (Number(line.data().at(-1)?.time) > tail.time) line.setData([]);
    }
    task.submit({
      libraries: imports ? JSON.parse(imports) : undefined,
      bars: data,
      tick: liveStamp ? { stamp: liveStamp, time: tail.time } : undefined,
    });
  }, [
    source,
    showBoxes,
    showLines,
    imports,
    ready,
    chart,
    frame,
    symbol,
    start,
    end,
    liveStamp,
    p.scaleSide,
    p.lineColor,
    p.axisColor,
  ]);
  return {
    program,
    hidden,
    summary,
    forming: values?.result.forming,
    error,
    at: (t: number) => {
      const i = values?.times.indexOf(t) ?? -1;
      return (
        values?.result.plots
          .filter((p) => !p.hidden)
          .map((plot) => ({
            name: plot.name,
            value: plot.values[i],
          })) ?? []
      );
    },
  };
}
