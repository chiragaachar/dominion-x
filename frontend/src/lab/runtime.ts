import type { Bar } from "../domain";

export const maxBars = 5000;
export type Slot = number;
type Read = (slot: Slot, offset?: number) => number;
type Step = (get: Read, index: number, bar: Bar) => number;

// Each instruction writes one numeric register per completed bar. History
// is private to a single execution, including each expanded function call.
export class Machine {
  private steps: Step[] = [];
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
    const slot = this.steps.push(step) - 1;
    this.modes.set(slot, mode);
    return slot;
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
  run(bars: Bar[]) {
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
    const registers = this.steps.map(() => new Float64Array(bars.length));
    let i = 0;
    const get: Read = (slot, offset = 0) =>
      i < offset ? NaN : registers[slot][i - offset];
    for (; i < bars.length; i++) {
      for (let j = 0; j < this.steps.length; j++) {
        const v = this.steps[j](get, i, bars[i]);
        registers[j][i] = Number.isFinite(v) ? v : NaN;
      }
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
    return this.emit((get, i) => {
      if (i < n - 1) return NaN;
      let s = 0,
        hi = -Infinity,
        lo = Infinity;
      for (let j = n - 1; j >= 0; j--) {
        const v = get(source, j);
        if (fn === "ta.highest") hi = Math.max(hi, v);
        else if (fn === "ta.lowest") lo = Math.min(lo, v);
        else s += fn === "ta.wma" ? v * (n - j) : v;
      }
      if (fn === "ta.highest") return hi;
      if (fn === "ta.lowest") return lo;
      if (fn === "ta.wma") return (2 * s) / (n * (n + 1));
      if (fn === "math.sum") return s;
      if (fn === "ta.sma") return s / n;
      let squares = 0;
      for (let j = n - 1; j >= 0; j--) squares += (get(source, j) - s / n) ** 2;
      return fn === "ta.variance" ? squares / n : Math.sqrt(squares / n);
    });
  }
}
