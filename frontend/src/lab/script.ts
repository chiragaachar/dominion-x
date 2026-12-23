// Parsing never executes source. Only the expression nodes and calls enumerated below
// can produce a vector of numeric values. There is no property lookup on JS objects.
import { parseExpressionAt, type Expression, type CallExpression } from "acorn";
import { ema, sma, wma, rsi } from "../indicators";
import type { Bar } from "../domain";
export type Vector = number[];
export type Signal = { id: string; side: 1 | -1 | 0; when: Vector };
export type Compiled = {
  title: string;
  kind: "indicator" | "strategy";
  overlay: boolean;
  plots: { name: string; values: Vector; color?: string; width: number }[];
  signals: Signal[];
};
export const maxBars = 5000;
const colors = new Map(
  Object.entries({
    white: "#ffffff",
    black: "#000000",
    silver: "#c0c0c0",
    gray: "#808080",
    blue: "#2962ff",
    red: "#f23645",
    green: "#4caf50",
    orange: "#ff9800",
    yellow: "#ffeb3b",
    purple: "#9c27b0",
    aqua: "#00bcd4",
    lime: "#00e676",
    teal: "#089981",
  }),
);
function fail(reason: string): never {
  throw Error(reason);
}
function name(node?: Expression): string {
  if (node?.type === "Identifier") return node.name;
  if (
    node?.type === "MemberExpression" &&
    !node.optional &&
    !node.computed &&
    node.object.type === "Identifier" &&
    node.property.type === "Identifier"
  )
    return node.object.name + "." + node.property.name;
  return fail("Expected a supported function or name");
}
function literal(node?: Expression) {
  if (
    node?.type === "Literal" &&
    typeof node.value === "string" &&
    node.value.length <= 80
  )
    return node.value;
  return fail("Expected a quoted name up to 80 characters");
}
function num(node?: Expression) {
  if (
    node?.type === "Literal" &&
    typeof node.value === "number" &&
    Number.isFinite(node.value)
  )
    return node.value;
  return fail("Expected a finite numeric constant");
}
function args(call: CallExpression, keys: string[]) {
  const vals = new Map<string, Expression>();
  for (const [i, arg] of call.arguments.entries()) {
    if (
      arg.type === "SpreadElement" ||
      (arg.type === "AssignmentExpression" &&
        (arg.operator !== "=" || arg.left.type !== "Identifier"))
    )
      return fail("Unsupported argument");
    const key =
      arg.type === "AssignmentExpression"
        ? name(arg.left as Expression)
        : keys[i];
    if (!keys.includes(key) || vals.has(key))
      return fail("Unsupported or repeated argument " + (key ?? i + 1));
    vals.set(key, arg.type === "AssignmentExpression" ? arg.right : arg);
  }
  return (k: string) => vals.get(k);
}
function expression(raw: string) {
  const normalized = raw.replace(
    /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\b(?:and|or|not)\b/g,
    (k) => (k === "and" ? "&&" : k === "or" ? "||" : k === "not" ? "!" : k),
  );
  const root = parseExpressionAt(normalized, 0, {
    ecmaVersion: 2022,
    preserveParens: true,
  });
  if (normalized.slice(root.end).trim())
    fail("Unexpected text after expression");
  return root;
}
function binary(op: string, a: number, b: number) {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return NaN;
  switch (op) {
    case "+":
      return a + b;
    case "-":
      return a - b;
    case "*":
      return a * b;
    case "/":
      return b === 0 ? NaN : a / b;
    case "%":
      return a % b;
    case "<":
      return +(a < b);
    case "<=":
      return +(a <= b);
    case ">":
      return +(a > b);
    case ">=":
      return +(a >= b);
    case "==":
      return +(a === b);
    case "!=":
      return +(a !== b);
    case "&&":
      return +(!!a && !!b);
    case "||":
      return +(!!a || !!b);
    default:
      return fail("Unsupported operator " + op);
  }
}
export function compile(source: string, bars: Bar[]): Compiled {
  if (
    typeof source !== "string" ||
    source.length > 12000 ||
    source.split("\n").length > 180 ||
    bars.length > maxBars
  )
    fail("Limit of 12,000 characters, 180 lines and 5,000 candles");
  const vars = new Map<string, Vector>(),
    seq = bars.map((_, i) => i),
    constant = (v: number) => seq.map(() => v);
  for (const field of ["open", "high", "low", "close", "volume"] as const)
    vars.set(
      field,
      bars.map((b) => b[field] ?? NaN),
    );
  vars.set(
    "hl2",
    bars.map((b) => (b.high + b.low) / 2),
  );
  vars.set(
    "hlc3",
    bars.map((b) => (b.high + b.low + b.close) / 3),
  );
  vars.set(
    "ohlc4",
    bars.map((b) => (b.open + b.high + b.low + b.close) / 4),
  );
  vars.set(
    "time",
    bars.map((b) => b.time * 1000),
  );
  vars.set("na", constant(NaN));
  const inputs = new Map<string, number>();
  const scalar = (e?: Expression) =>
    e?.type === "Identifier" && inputs.has(e.name)
      ? inputs.get(e.name)!
      : num(e);
  let nodes = 0,
    work = 0;
  function lengthOf(e?: Expression) {
    const n = scalar(e);
    if (!Number.isInteger(n) || n < 1 || n > 500) fail("Length must be 1–500");
    return n;
  }
  function budget(n: number) {
    work += seq.length * n;
    if (work > 12000000)
      fail(
        "Rolling-window budget exceeded. Reduce the number or length of averages.",
      );
  }
  function exponential(a: Vector, n: number) {
    let last = NaN;
    return a.map((v) => {
      if (Number.isFinite(v))
        last = Number.isFinite(last) ? last + (2 / (n + 1)) * (v - last) : v;
      return last;
    });
  }
  function rolling(f: string, a: Vector, n: number) {
    budget(n);
    return seq.map((i) => {
      if (i < n - 1) return NaN;
      const w = a.slice(i + 1 - n, i + 1);
      if (f === "ta.highest") return Math.max(...w);
      if (f === "ta.lowest") return Math.min(...w);
      const avg = w.reduce((s, x) => s + x, 0) / n;
      return Math.sqrt(w.reduce((s, x) => s + (x - avg) ** 2, 0) / n);
    });
  }
  function triple(call: CallExpression) {
    if (call.optional || call.callee.type === "Super")
      return fail("Unsupported call");
    const fn = name(call.callee);
    if (fn === "ta.macd") {
      const get = args(call, ["source", "fastlen", "slowlen", "siglen"]);
      const a = vector(get("source")),
        fast = exponential(a, lengthOf(get("fastlen"))),
        slow = exponential(a, lengthOf(get("slowlen")));
      const line = fast.map((x, i) => x - slow[i]),
        signal = exponential(line, lengthOf(get("siglen")));
      return [line, signal, line.map((x, i) => x - signal[i])];
    }
    if (fn === "ta.bb") {
      const get = args(call, ["series", "length", "mult"]),
        a = vector(get("series")),
        n = lengthOf(get("length")),
        mult = scalar(get("mult"));
      budget(n);
      const mid = sma(a, n),
        dev = rolling("ta.stdev", a, n);
      return [
        mid,
        mid.map((x, i) => x + mult * dev[i]),
        mid.map((x, i) => x - mult * dev[i]),
      ];
    }
    return fail("Unsupported tuple function " + fn);
  }
  function vector(e?: Expression): Vector {
    if (!e || ++nodes > 420)
      return fail("Missing expression or instruction limit exceeded");
    switch (e.type) {
      case "ParenthesizedExpression":
        return vector(e.expression);
      case "Literal":
        return constant(typeof e.value === "boolean" ? +e.value : num(e));
      case "Identifier": {
        if (
          e.name === "volume" &&
          bars.length &&
          !bars.some((b) => Number.isFinite(b.volume))
        )
          return fail("Tick volume unavailable");
        return vars.get(e.name) ?? fail("Unknown series " + e.name);
      }
      case "MemberExpression": {
        if (
          !e.computed ||
          e.optional ||
          e.object.type === "Super" ||
          e.property.type === "PrivateIdentifier"
        )
          return fail("Only backward history offsets are supported");
        const offset = scalar(e.property);
        if (!Number.isInteger(offset) || offset < 0 || offset > maxBars)
          return fail("Invalid history offset");
        const x = vector(e.object);
        return seq.map((i) => x[i - offset] ?? NaN);
      }
      case "UnaryExpression": {
        if (!["+", "-", "!"].includes(e.operator))
          return fail("Unsupported unary operation");
        return vector(e.argument).map((v) =>
          e.operator === "-" ? -v : e.operator === "!" ? +!v : v,
        );
      }
      case "BinaryExpression":
      case "LogicalExpression": {
        if (e.left.type === "PrivateIdentifier")
          return fail("Unsupported expression");
        const a = vector(e.left),
          b = vector(e.right);
        binary(e.operator, 0, 1);
        return seq.map((i) => binary(e.operator, a[i], b[i]));
      }
      case "ConditionalExpression": {
        const a = vector(e.test),
          b = vector(e.consequent),
          c = vector(e.alternate);
        return seq.map((i) => (a[i] ? b[i] : c[i]));
      }
      case "CallExpression": {
        if (e.optional || e.callee.type === "Super")
          return fail("Unsupported call");
        const f = name(e.callee);
        if (
          [
            "ta.cross",
            "ta.crossover",
            "ta.crossunder",
            "math.min",
            "math.max",
            "nz",
          ].includes(f)
        ) {
          const arg = args(e, ["a", "b"]),
            a = vector(arg("a")),
            b = f === "nz" && !arg("b") ? constant(0) : vector(arg("b"));
          return seq.map((i) => {
            if (f === "nz") return Number.isFinite(a[i]) ? a[i] : b[i];
            if (f === "math.min") return Math.min(a[i], b[i]);
            if (f === "math.max") return Math.max(a[i], b[i]);
            const up = a[i] > b[i] && a[i - 1] <= b[i - 1],
              down = a[i] < b[i] && a[i - 1] >= b[i - 1];
            return +(f === "ta.cross"
              ? up || down
              : f === "ta.crossover"
                ? up
                : down);
          });
        }
        if (f === "ta.stoch") {
          const get = args(e, ["source", "peak", "valley", "period"]),
            n = lengthOf(get("period")),
            a = vector(get("source"));
          const hi = rolling("ta.highest", vector(get("peak")), n),
            lo = rolling("ta.lowest", vector(get("valley")), n);
          return a.map((x, i) =>
            hi[i] === lo[i] ? NaN : (100 * (x - lo[i])) / (hi[i] - lo[i]),
          );
        }
        if (
          (f === "ta.highest" || f === "ta.lowest") &&
          e.arguments.length === 1
        ) {
          return rolling(
            f,
            vars.get(f === "ta.highest" ? "high" : "low")!,
            lengthOf(args(e, ["length"])("length")),
          );
        }
        if (f === "math.abs" || f === "na")
          return vector(args(e, ["x"])("x")).map((v) =>
            f === "na" ? +!Number.isFinite(v) : Math.abs(v),
          );
        if (
          ![
            "ta.atr",
            "ta.rsi",
            "ta.ema",
            "ta.wma",
            "ta.rma",
            "ta.sma",
            "ta.change",
            "ta.roc",
            "ta.highest",
            "ta.lowest",
            "ta.stdev",
          ].includes(f)
        )
          return fail("Unsupported function " + f);
        const get = args(e, f === "ta.atr" ? ["length"] : ["source", "length"]);
        const n =
          f === "ta.change" && !get("length") ? 1 : scalar(get("length"));
        if (!Number.isInteger(n) || n < 1 || n > 500)
          return fail("Length must be 1–500");
        const a =
          f === "ta.atr"
            ? bars.map((b, i) =>
                Math.max(
                  b.high - b.low,
                  Math.abs(b.high - (bars[i - 1]?.close ?? b.close)),
                  Math.abs(b.low - (bars[i - 1]?.close ?? b.close)),
                ),
              )
            : vector(get("source"));
        if (f === "ta.rsi") return rsi(a, n);
        if (f === "ta.ema") return exponential(a, n);
        if (f === "ta.rma" || f === "ta.atr") return ema(a, n, 1 / n);
        if (f === "ta.change") return a.map((v, i) => v - a[i - n]);
        if (f === "ta.roc")
          return a.map((v, i) => (a[i - n] ? (v / a[i - n] - 1) * 100 : NaN));
        if (["ta.highest", "ta.lowest", "ta.stdev"].includes(f))
          return rolling(f, a, n);
        budget(n);
        if (f === "ta.sma") return sma(a, n);
        if (f === "ta.wma") return wma(a, n);
        return fail("Unsupported function " + f);
      }
      default:
        return fail("Unsupported syntax " + e.type);
    }
  }
  const out: Compiled = {
    title: "",
    kind: "indicator",
    overlay: false,
    plots: [],
    signals: [],
  };
  let when: Vector | undefined,
    block = false;
  for (const [idx, raw] of source.split(/\r?\n/).entries()) {
    const line = raw
      .replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\/\/.*$/g, (token) =>
        token.startsWith("//") ? "" : token,
      )
      .trim();
    if (!line) continue;
    try {
      if (!/^\s/.test(raw)) {
        if (when && !block) fail("Indent an order below if");
        when = undefined;
        block = false;
      } else if (!when) fail("Only indented strategy orders can follow if");
      if (line.startsWith("if ")) {
        if (out.kind !== "strategy" || when)
          fail("Only top-level strategy conditions are supported");
        when = vector(expression(line.slice(3)));
        continue;
      }
      const ast = expression(line);
      if (
        ast.type === "AssignmentExpression" &&
        ast.operator === "=" &&
        ast.left.type === "ArrayPattern" &&
        !when
      ) {
        if (
          !out.title ||
          ast.left.elements.length !== 3 ||
          ast.right.type !== "CallExpression"
        )
          fail("Expected three outputs from ta.bb or ta.macd");
        const series = triple(ast.right);
        ast.left.elements.forEach((dest, i) => {
          if (dest?.type !== "Identifier")
            return fail("Expected series name or _");
          if (dest.name === "_") return;
          if (vars.has(dest.name)) fail("Series already declared");
          vars.set(dest.name, series[i]);
        });
        continue;
      }
      if (
        ast.type === "AssignmentExpression" &&
        ast.operator === "=" &&
        ast.left.type === "Identifier" &&
        !when
      ) {
        if (!out.title) fail("Declare indicator or strategy first");
        const key = ast.left.name;
        if (vars.has(key)) fail("Series already declared");
        if (
          ast.right.type === "CallExpression" &&
          ast.right.callee.type !== "Super" &&
          ["input.int", "input.float", "input"].includes(name(ast.right.callee))
        ) {
          const get = args(ast.right, ["defval", "title", "minval", "maxval"]);
          const v = num(get("defval"));
          if (get("title")) literal(get("title"));
          if (
            (name(ast.right.callee) === "input.int" && !Number.isInteger(v)) ||
            (get("minval") && v < num(get("minval"))) ||
            (get("maxval") && v > num(get("maxval")))
          )
            fail("Invalid input default");
          inputs.set(key, v);
          vars.set(key, constant(v));
        } else {
          vars.set(key, vector(ast.right));
          if (
            ast.right.type === "Literal" &&
            typeof ast.right.value === "number"
          )
            inputs.set(key, ast.right.value);
        }
        continue;
      }
      if (
        ast.type !== "CallExpression" ||
        ast.optional ||
        ast.callee.type === "Super"
      )
        return fail("Expected an assignment or a supported call");
      const fn = name(ast.callee);
      if (!out.title) {
        if (fn !== "indicator" && fn !== "strategy")
          return fail("Start with indicator(...) or strategy(...)");
        const get = args(ast, ["title", "overlay"]);
        out.kind = fn;
        out.title = literal(get("title")).trim();
        if (!out.title) fail("Enter a title");
        const overlay = get("overlay");
        if (
          overlay &&
          (overlay.type !== "Literal" || typeof overlay.value !== "boolean")
        )
          fail("overlay must be true or false");
        out.overlay = overlay?.type === "Literal" && overlay.value === true;
      } else if ((fn === "plot" || fn === "hline") && !when) {
        if (out.plots.length >= 8) fail("Limit of eight plots");
        const get = args(ast, ["series", "title", "color", "linewidth"]),
          clr = get("color"),
          width = get("linewidth") ? num(get("linewidth")) : 2;
        if (!Number.isInteger(width) || width < 1 || width > 4)
          fail("Line width must be 1–4");
        let color: string | undefined;
        if (clr) {
          const c = name(clr);
          if (!c.startsWith("color.") || !colors.has(c.slice(6)))
            fail("Unsupported colour");
          color = colors.get(c.slice(6));
        }
        const values = vector(get("series"));
        out.plots.push({
          name: get("title")
            ? literal(get("title"))
            : "Plot " + (out.plots.length + 1),
          values: values.map((v) =>
            Number.isFinite(v) && Math.abs(v) <= 1e15 ? v : NaN,
          ),
          width,
          color,
        });
      } else if (
        out.kind === "strategy" &&
        (fn === "strategy.entry" || fn === "strategy.close")
      ) {
        const entry = fn === "strategy.entry",
          get = args(ast, entry ? ["id", "direction", "when"] : ["id", "when"]);
        const direction = entry ? name(get("direction")) : "";
        if (entry && !["strategy.long", "strategy.short"].includes(direction))
          fail("Use strategy.long or strategy.short");
        if (when && get("when")) fail("Use if or when, not both");
        if (out.signals.length >= 20) fail("Limit of twenty order statements");
        out.signals.push({
          id: literal(get("id")),
          side: entry ? (direction === "strategy.long" ? 1 : -1) : 0,
          when: when ?? (get("when") ? vector(get("when")) : constant(1)),
        });
        block = true;
      } else fail("Unsupported statement " + fn);
    } catch (error) {
      fail(
        "Line " +
          (idx + 1) +
          " · " +
          (error instanceof Error ? error.message : "Invalid syntax"),
      );
    }
  }
  if (when && !block) fail("Missing indented order");
  if (out.kind === "indicator" && !out.plots.length)
    fail("Include at least one plot");
  if (out.kind === "strategy" && !out.signals.some((s) => s.side))
    fail("Add a strategy.entry order");
  return out;
}
