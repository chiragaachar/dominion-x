import { bucket, closeAt, frames, symbols, type Bar } from "../domain";
import { get } from "../cloud";
import type { Compiled } from "./script";
import type { Report, Settings } from "./simulation";
import {
  validated,
  type Market,
  type Need,
  type DataSet,
  type Snapshot,
} from "./context";
import type { LibrarySource } from "./libraries";
export type Request = {
  libraries?: LibrarySource[];
  source: string;
  bars: Bar[];
  chart?: Market;
  tick?: Snapshot;
  settings?: Settings;
};
export type Result = Omit<Compiled, "signals"> & {
  report?: Report;
  forming?: boolean;
  evaluatedBars?: number;
};

// One worker per attached chart, or one per explicit editor action. The
// credential-bearing history client stays on the main thread.
export function openProgram(
  source: string,
  chart: Market | undefined,
  done: (r: Result, bars: Bar[]) => void,
  fail: (message: string) => void,
  once = false,
) {
  let worker: Worker;
  const empty = {
    stop: () => {},
    submit: (_job: Omit<Request, "source" | "chart">) => {},
  };
  try {
    worker = new Worker(new URL("./compute.worker.ts", import.meta.url));
  } catch {
    fail("This browser could not open the calculation worker.");
    return empty;
  }
  let stopped = false,
    ready = false,
    active: Request | undefined,
    queued: Request | undefined;
  const cache = new Map<string, { asOf: number; data: DataSet }>();
  let timer = setTimeout(
    () =>
      fatal(
        "Calculation worker took too long to load. Check the connection and retry.",
      ),
    30000,
  );
  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    worker.onmessage = null;
    worker.onerror = null;
    worker.terminate();
    cache.clear();
    active = queued = undefined;
  }
  function fatal(message: string) {
    stop();
    fail(message);
  }
  function send(job: Request | { secondary: DataSet[] }) {
    clearTimeout(timer);
    timer = setTimeout(
      () => fatal("Execution limit reached. Simplify your calculation."),
      4000,
    );
    worker.postMessage(job);
  }
  function pump() {
    if (stopped || !ready || !queued || active) return;
    active = queued;
    queued = undefined;
    send(active);
  }
  function finish(message?: string, result?: Result) {
    const bars = active?.bars;
    clearTimeout(timer);
    active = undefined;
    if (once) stop();
    // A slow history response must never restore future points on replay rewind.
    if (
      queued &&
      bars &&
      (queued.bars.at(-1)?.time ?? 0) < (bars.at(-1)?.time ?? 0)
    ) {
      pump();
      return;
    }
    if (message) fail(message);
    else if (result && bars) done(result, bars);
    pump();
  }
  async function history(needs: Need[], job: Request) {
    if (!chart || !job.bars.length || needs.length > 4)
      throw Error("Invalid history context");
    const asOf = job.tick
      ? Math.floor(job.tick.stamp / 1000)
      : closeAt(job.bars.at(-1)!.time, chart.frame);
    const sets = await Promise.all(
      needs.map(async ({ frame, symbol, line, intrabar }) => {
        if (!symbols.includes(symbol) || !frames.includes(frame))
          throw Error("Unsupported history request");
        const key = symbol + "|" + frame;
        const cached = cache.get(key);
        const through = intrabar
          ? Math.min(asOf, Math.floor(Date.now() / 1000))
          : asOf;
        if (
          cached &&
          through >= cached.asOf &&
          bucket(through, frame) === bucket(cached.asOf, frame) &&
          through < cached.asOf + 60
        )
          return cached.data;
        try {
          if (intrabar) {
            const start = through - 26 * 3600;
            let bars =
              cached?.data.bars.filter(
                (b) => b.time >= start && b.time + 60 <= through,
              ) ?? [];
            const fetchPage = async (before: number) => {
              const r = await get(
                "/history?symbol=" + symbol + "&interval=1m&before=" + before,
              );
              if (Array.isArray(r.bars) && !r.bars.length) return [];
              return validated(r.bars).filter((b) => b.time + 60 <= before);
            };
            const latest = await fetchPage(Math.floor(through / 60) * 60);
            if (!latest.length) throw Error("No confirmed minute data");
            bars = [...bars.filter((b) => b.time < latest[0].time), ...latest];
            for (
              let i = 0;
              i < 7 && !stopped && bars[0].time >= start + 60;
              i++
            ) {
              const older = await fetchPage(bars[0].time);
              if (!older.length) break;
              bars = [...older, ...bars];
            }
            const data = {
              symbol,
              frame,
              bars: validated(bars.filter((b) => b.time >= start)),
            };
            if (!stopped) cache.set(key, { asOf: through, data });
            return data;
          }
          const response = await get(
            "/history?symbol=" + symbol + "&interval=" + frame,
          );
          const data = { symbol, frame, bars: validated(response.bars) };
          if (!stopped) cache.set(key, { asOf, data });
          return data;
        } catch (e) {
          throw Error(
            "Line " +
              line +
              " · " +
              symbol +
              " " +
              frame +
              " history unavailable · " +
              (e instanceof Error ? e.message : "Retry later"),
          );
        }
      }),
    );
    return sets.map((s) => ({
      ...s,
      bars: s.bars.filter((b) => closeAt(b.time, s.frame) <= asOf),
    }));
  }
  worker.onmessage = async ({ data }) => {
    if (stopped) return;
    if (data.ready) {
      clearTimeout(timer);
      ready = true;
      pump();
      return;
    }
    if (!active) return;
    if (data.needs) {
      const job = active;
      clearTimeout(timer);
      timer = setTimeout(
        () => fatal("Requested history timed out. Reopen the script to retry."),
        26000,
      );
      try {
        const secondary = await history(data.needs, job);
        if (!stopped && active === job) send({ secondary });
      } catch (e) {
        if (!stopped && active === job)
          finish(
            e instanceof Error ? e.message : "Requested history unavailable",
          );
      }
      return;
    }
    finish(data.error, data);
  };
  worker.onerror = (e) => {
    e.preventDefault();
    fatal("Calculation worker unavailable");
  };
  return {
    stop,
    submit: (next: Omit<Request, "source" | "chart">) => {
      if (stopped) return;
      queued = { ...next, source, chart };
      pump();
    },
  };
}
export function run(
  job: Request,
  done: (r: Result) => void,
  fail: (message: string) => void,
) {
  const controller = openProgram(job.source, job.chart, done, fail, true);
  controller.submit(job);
  return controller.stop;
}
