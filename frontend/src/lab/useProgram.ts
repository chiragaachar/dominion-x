import { useRef, useEffect, useState, type RefObject } from "react";
import {
  LineSeries,
  type IChartApi,
  type UTCTimestamp,
  type ISeriesApi,
} from "lightweight-charts";
import type { Bar, Pref } from "../domain";
import { closeAt } from "../domain";
import { completed } from "./model";
import { run, type Result } from "./jobs";

// One explicitly attached private program per slot. Only close a bar after its boundary.
// Streaming changes within a candle do not respawn a worker.
export function useProgram(
  chart: RefObject<IChartApi | null>,
  ready: number,
  p: Pref,
  index: number,
  bars: Bar[],
  frame: string,
  now: number,
) {
  const program = p.programs.find((x) => x.id === p.links[index]),
    latest = useRef({ bars, now });
  latest.current = { bars, now };
  const last = bars.at(-1),
    end =
      last && closeAt(last.time, frame) <= now / 1000
        ? last.time
        : bars.at(-2)?.time;
  const start = bars[0]?.time;
  const [values, set] = useState<{ result: Result; times: number[] } | null>(
    null,
  );
  const [error, warn] = useState("");
  const source = program?.source;
  const lines = useRef<ISeriesApi<"Line">[]>([]);
  useEffect(() => {
    const currentChart = () => chart.current;
    const ch = currentChart();
    if (!ch || !ready || !source) return;
    return () => {
      if (currentChart() === ch)
        for (const s of lines.current) ch.removeSeries(s);
      lines.current = [];
    };
  }, [chart, ready, source, p.scaleSide, p.lineColor, p.axisColor]);
  useEffect(() => {
    const currentChart = () => chart.current;
    const ch = currentChart();
    warn("");
    set(null);
    if (!ch || !ready || !source) return;
    const data = completed(latest.current.bars, frame, latest.current.now);
    if (!data.length) {
      for (const line of lines.current) line.setData([]);
      return;
    }
    const cutoff = data.at(-1)!.time;
    for (const line of lines.current)
      if (Number(line.data().at(-1)?.time) > cutoff) line.setData([]);
    const stop = run(
      { source, bars: data },
      (r) => {
        if (chart.current !== ch) return;
        const pane = r.overlay
          ? 0
          : (lines.current[0]?.getPane().paneIndex() ?? ch.panes().length);
        r.plots.forEach(({ name, color, width, values }, i) => {
          let line = lines.current[i];
          if (!line) {
            line = ch.addSeries(
              LineSeries,
              {
                title: pane ? name : "",
                color: color ?? [p.lineColor, p.axisColor, "#737373"][i % 3],
                lineWidth: width as 1 | 2 | 3 | 4,
                lineStyle: !color && i % 3 === 2 ? 2 : 0,
                priceScaleId: p.scaleSide.toLowerCase(),
                priceLineVisible: false,
                lastValueVisible: false,
              },
              pane,
            );
            lines.current.push(line);
            if (pane) ch.panes()[pane]?.setStretchFactor(0.3);
          }
          line.setData(
            data.map((b, j) =>
              Number.isFinite(values[j])
                ? { time: b.time as UTCTimestamp, value: values[j] }
                : { time: b.time as UTCTimestamp },
            ),
          );
        });
        set({ result: r, times: data.map((b) => b.time) });
        if (
          !r.plots.length ||
          !r.plots.some((plot) => plot.values.some(Number.isFinite))
        )
          warn("No plot values · check history and inputs");
      },
      (err) => {
        for (const line of lines.current) line.setData([]);
        warn(err);
      },
    );
    return stop;
  }, [
    source,
    ready,
    chart,
    frame,
    start,
    end,
    p.scaleSide,
    p.lineColor,
    p.axisColor,
  ]);
  return {
    program,
    error,
    at: (t: number) => {
      const i = values?.times.indexOf(t) ?? -1;
      return (
        values?.result.plots.map((plot) => ({
          name: plot.name,
          value: plot.values[i],
        })) ?? []
      );
    },
  };
}
