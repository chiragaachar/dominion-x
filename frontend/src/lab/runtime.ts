import {
  validated,
  type Evaluation,
  type Flags,
  type Journal,
} from "./context";
import type { Bar } from "../domain";

export const maxBars = 5000;
export type Slot = number;
type Read = (slot: Slot, offset?: number) => number;
type Step = (get: Read, index: number, bar: Bar, flags: Flags) => number;

// Each instruction writes one numeric register per completed bar. History
// is private to a single execution, including each expanded function call.
export class Machine {
  private steps: Step[] = [];
  readonly intrabar: (() => Slot)[] = [];
  private lines: number[] = [];
  private cost = 0;
  private volumeLine = 0;
  private expensiveLine = 0;
  line = 1;
  readonly constants = new Map<Slot, number>();
  readonly modes = new Map<Slot, "bool" | "float" | "int">();
  get size() {
    return this.steps.length;
  }
  emit(step: Step, mode: "bool" | "int" | "float" = "float"): Slot {
    if (this.steps.length >= 512) throw Error("Instruction limit exceeded");
    this.lines.push(this.line);
    const slot = this.steps.push(step) - 1;
    this.modes.set(slot, mode);
    return slot;
  }
  // Compile both paths for diagnostics, then predicate the instructions
  // belonging to the selected branch. Inactive reads must not touch arrays.
  guarded<T>(test: Slot | undefined, truthy: boolean, lower: () => T): T {
    if (test === undefined) return lower();
    const start = this.steps.length;
    const result = lower();
    for (let j = start; j < this.steps.length; j++) {
      const step = this.steps[j];
      this.steps[j] = (get, i, bar, flags) =>
        !!get(test) === truthy ? step(get, i, bar, flags) : NaN;
    }
    return result;
  }
  constant(
    n: number,
    mode: "bool" | "int" | "float" = Number.isInteger(n) ? "int" : "float",
  ) {
    const slot = this.emit(() => n, mode);
    this.constants.set(slot, n);
    return slot;
  }
  needsVolume() {
    this.volumeLine ||= this.line;
  }
  budget(n: number) {
    this.cost += n;
    if (this.cost * maxBars > 12000000) this.expensiveLine ||= this.line;
  }
  run(bars: Bar[], options: Evaluation = {}) {
    if (bars.length > maxBars) throw Error("Limit of 5,000 candles");
    if (
      this.volumeLine &&
      bars.length &&
      !bars.some((b) => Number.isFinite(b.volume))
    )
      throw Error("Line " + this.volumeLine + " · Tick volume unavailable");
    if (this.cost * bars.length > 12000000)
      throw Error(
        "Line " +
          this.expensiveLine +
          " · Rolling-window budget exceeded. Reduce the number or length of averages.",
      );
    if (bars.length) validated(bars);
    const { tick, journal } = options,
      last = bars.length - 1;
    if (
      tick &&
      (!Number.isSafeInteger(tick.stamp) ||
        tick.time !== bars[last]?.time ||
        tick.stamp < tick.time * 1000)
    )
      throw Error("Invalid live candle timestamp");
    const staged: Journal = new Map();
    const registers = this.steps.map(() => new Float64Array(bars.length));
    const flags: Flags = {
      last: false,
      confirmed: true,
      realtime: false,
      fresh: true,
      lastHistory: false,
      lastIndex: last,
      prior: [],
      objects: new Map(),
      windows: new Map(),
      remaining: 4_000_000,
    };
    let i = 0;
    const get: Read = (slot, offset = 0) =>
      i < offset ? NaN : registers[slot][i - offset];
    for (; i < bars.length; i++) {
      const bar = bars[i],
        recorded = journal?.get(bar.time),
        live = tick?.time === bar.time;
      if (live && recorded && tick.stamp < recorded.stamp)
        throw Error("Out-of-order live update");
      const advanced = live && recorded && tick.stamp > recorded.stamp;
      flags.last = i === last;
      flags.confirmed = !live;
      flags.realtime = !!recorded || live;
      flags.fresh = !recorded || (!advanced && recorded.first);
      flags.lastHistory = i === last - (tick ? 1 : 0) && !flags.realtime;
      flags.prior = recorded
        ? advanced
          ? recorded.after
          : recorded.before
        : [];
      for (let j = 0; j < this.steps.length; j++) {
        try {
          const v = this.steps[j](get, i, bar, flags);
          registers[j][i] = Number.isFinite(v) ? v : NaN;
        } catch (error) {
          throw Error(
            "Line " +
              this.lines[j] +
              " · Bar " +
              i +
              " · " +
              (error instanceof Error ? error.message : "Calculation failed"),
          );
        }
      }
      if (journal && (live || recorded))
        staged.set(bar.time, {
          stamp: live ? tick.stamp : recorded!.stamp,
          first: flags.fresh,
          before: flags.prior,
          after: this.intrabar.map((s) => get(s())),
        });
    }
    // Commit only after a successful pass. The final snapshot is re-evaluated
    // as confirmed without inventing an additional tick at a clock boundary.
    if (journal) {
      journal.clear();
      for (const [t, row] of staged) journal.set(t, row);
    }
    return (slot: Slot) => Array.from(registers[slot]);
  }
  smooth(source: Slot, n: number, wilder = false) {
    const rate = wilder ? 1 / n : 2 / (n + 1);
    if (wilder) this.budget(n);
    const id: Slot = this.emit((get, i): number => {
      const prev = get(id, 1),
        x = get(source);
      if (!Number.isFinite(x)) return wilder ? NaN : prev;
      if (Number.isFinite(prev)) return prev + rate * (x - prev);
      if (!wilder) return x;
      if (i < n - 1) return NaN;
      let sum = 0;
      for (let j = n - 1; j >= 0; j--) sum += get(source, j);
      return sum / n;
    });
    return id;
  }
  window(fn: string, source: Slot, n: number) {
    this.budget(n);
    // Each active call site owns one ring per run, never an unbounded
    // backwards scan. Missing inputs occupy a bar in WMA only. That bar has
    // no output, but its last known sample participates in later weights.
    const weighted = fn === "ta.wma";
    const slot: Slot = this.emit((get, _, _bar, state): number => {
      let w = state.windows.get(slot);
      if (!w) {
        w = { samples: new Float64Array(n), count: 0, next: 0, last: NaN };
        state.windows.set(slot, w);
      }
      const current = get(source);
      const known = Number.isFinite(current);
      if (known) w.last = current;
      if (known || (weighted && Number.isFinite(w.last))) {
        w.samples[w.next] = w.last;
        w.next = (w.next + 1) % n;
        if (w.count < n) w.count++;
      }
      if (w.count < n || (weighted && !known)) return NaN;
      let s = 0,
        hi = -Infinity,
        lo = Infinity;
      for (let j = 0; j < n; j++) {
        const v = w.samples[(w.next + j) % n];
        if (fn === "ta.highest") hi = Math.max(hi, v);
        else if (fn === "ta.lowest") lo = Math.min(lo, v);
        else s += weighted ? v * (j + 1) : v;
      }
      if (fn === "ta.highest") return hi;
      if (fn === "ta.lowest") return lo;
      if (weighted) return (2 * s) / (n * (n + 1));
      if (fn === "math.sum") return s;
      if (fn === "ta.sma") return s / n;
      let squares = 0;
      for (let j = 0; j < n; j++) squares += (w.samples[j] - s / n) ** 2;
      return fn === "ta.variance" ? squares / n : Math.sqrt(squares / n);
    });
    return slot;
  }
}
