// Parsing never executes source. Only the expression nodes and calls enumerated below
// can produce a vector of numeric values. There is no property lookup on JS objects.
import { compileIntrabar } from "./intrabar";
import type { Expression, CallExpression } from "acorn";
import { readLibrary, imported, type LibrarySource } from "./libraries";
import { VisualPlan, type Visuals } from "./visuals";
import { Machine, maxBars, type Slot } from "./runtime";
import {
  atLine,
  expression,
  declaration,
  statements,
  functionHeader,
  type Statement,
  type Parameter,
  type Mode,
} from "./pine";
import type { Bar } from "../domain";
import {
  align,
  same,
  type Market,
  type Query,
  type Evaluation,
} from "./context";
import { Collections } from "./collections";
import { resolveRequest } from "./requests";
export { maxBars };
export type Vector = number[];
export type Signal = { id: string; side: 1 | -1 | 0; when: Vector };
export type PlotStyle =
  "line" | "linebr" | "stepline" | "histogram" | "columns";
export type Compiled = {
  title: string;
  kind: "indicator" | "strategy" | "library";
  overlay: boolean;
  plots: {
    name: string;
    values: Vector;
    color?: string;
    width: number;
    style: PlotStyle;
    hidden?: boolean;
    colors?: string[];
  }[];
  alerts: { title: string; message: string; when: Vector }[];
  visuals: Visuals;
  signals: Signal[];
  info: {
    version?: number;
    instructions: number;
    orders: number;
    warnings: string[];
  };
};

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
function quoted(node?: Expression) {
  if (
    node?.type === "Literal" &&
    typeof node.value === "string" &&
    node.value.length <= 80
  )
    return node.value;
  return fail("Expected a quoted name up to 80 characters");
}
function num(node?: Expression): number {
  if (node?.type === "UnaryExpression" && ["+", "-"].includes(node.operator))
    return (node.operator === "-" ? -1 : 1) * num(node.argument);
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
function binary(op: string, a: number, b: number) {
  if (op === "&&") return +(!!a && !!b);
  if (op === "||") return +(!!a || !!b);
  if (!Number.isFinite(a) || !Number.isFinite(b))
    return ["==", "!=", "<", ">", "<=", ">="].includes(op) ? 0 : NaN;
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
    default:
      return fail("Unsupported operator " + op);
  }
}
type Binding = { slot: Slot; mode?: Mode; readonly?: boolean };
type Scope = Map<string, Binding>;
type Definition = {
  params: Parameter[];
  body: Statement[];
  globals: Scope;
  used: boolean;
  line: number;
};
const unary = new Map<string, (v: number) => number>([
  ["math.abs", Math.abs],
  ["math.sqrt", Math.sqrt],
  ["math.sin", Math.sin],
  ["math.cos", Math.cos],
  ["math.tan", Math.tan],
  ["math.asin", Math.asin],
  ["math.acos", Math.acos],
  ["math.atan", Math.atan],
  ["math.toradians", (n) => (n * Math.PI) / 180],
  ["math.todegrees", (n) => (n * 180) / Math.PI],
  ["math.round", Math.round],
  ["math.floor", Math.floor],
  ["math.ceil", Math.ceil],
  ["math.log", Math.log],
  ["math.log10", Math.log10],
  ["math.exp", Math.exp],
  ["math.sign", Math.sign],
  ["int", Math.trunc],
  ["float", (v) => v],
  ["bool", (v) => +!!v],
  ["na", (v) => +!Number.isFinite(v)],
]);
function plotColor(e: Expression, palette: Map<string, string>): string {
  if (e.type === "ParenthesizedExpression")
    return plotColor(e.expression, palette);
  if (e.type === "Identifier" && palette.has(e.name))
    return palette.get(e.name)!;
  if (
    e.type === "CallExpression" &&
    !e.optional &&
    e.callee.type !== "Super" &&
    name(e.callee) === "color.new"
  ) {
    const arg = args(e, ["color", "transp"]),
      base = arg("color"),
      alpha = num(arg("transp"));
    if (!base || alpha < 0 || alpha > 100) fail("Use color.new(colour, 0–100)");
    return (
      plotColor(base, palette).slice(0, 7) +
      Math.round(((100 - alpha) * 255) / 100)
        .toString(16)
        .padStart(2, "0")
    );
  }
  if (
    e.type === "Literal" &&
    typeof e.value === "string" &&
    /^#[a-fA-F0-9]{6}([a-fA-F0-9]{2})?$/.test(e.value)
  )
    return e.value;
  const key = name(e);
  if (!key.startsWith("color.") || !colors.has(key.slice(6)))
    fail("Unsupported colour");
  return colors.get(key.slice(6))!;
}

// Lower statements into a fixed program before reading any chart data.
// A saved strategy, chart study and compile-only check all share this pass.
export function compilePine(
  source: string,
  chart?: Market,
  libraries: LibrarySource[] = [],
) {
  const requests: Query[] = [],
    external: number[][] = [];
  const { rows, version } = statements(source);
  if (
    rows.some((r) =>
      /^\[.*?\]\s*=\s*request\.security_lower_tf\s*\(/.test(r.text),
    )
  )
    return compileIntrabar(rows, version, chart);
  if (/^library\s*\(/.test(rows[0].text)) {
    const library = readLibrary(rows, version);
    const info = {
      version,
      instructions: 0,
      orders: 0,
      warnings: [library.exports.length + " private exports"],
    };
    return {
      info,
      kind: "library" as const,
      needs: [] as Query[],
      run(): Compiled {
        return {
          info,
          kind: "library",
          title: library.name,
          overlay: false,
          signals: [],
          alerts: [],
          plots: [],
          visuals: { marks: [], fills: [], markers: [], markerCalls: 0 },
        };
      },
    };
  }
  const namespaces = new Set<string>();
  const machine = new Machine(),
    globals: Scope = new Map(),
    functions = new Map<string, Definition>(),
    active = new Set<string>();
  const plots: {
      name: string;
      slot: Slot;
      width: number;
      color?: string;
      style: PlotStyle;
      hidden?: boolean;
      resolve?: (vector: (s: Slot) => number[]) => string[];
    }[] = [],
    orders: { id: string; side: 1 | -1 | 0; slot: Slot }[] = [];
  let title = "",
    kind: Compiled["kind"] = "indicator",
    overlay = false;
  const events: { title: string; message: string; slot: Slot }[] = [];
  const records = new Map<string, { key: string; mode: Mode }[]>(),
    instances = new Set<string>();
  const warnings: string[] = [];
  const strings = new Map<string, string>(),
    palette = new Map<string, string>();
  const declared = (key: string) => strings.has(key) || palette.has(key);
  function literal(e?: Expression) {
    return e?.type === "Identifier" && strings.has(e.name)
      ? strings.get(e.name)!
      : quoted(e);
  }
  const color = (e: Expression) => plotColor(e, palette);
  // Select among validated colour literals with numeric VM registers only.
  // The script can never send arbitrary CSS or executable strings to Canvas.
  function paint(e: Expression): {
    color: string;
    resolve?: (vector: (s: Slot) => number[]) => string[];
  } {
    if (e.type === "ParenthesizedExpression") return paint(e.expression);
    if (e.type !== "ConditionalExpression")
      return {
        color:
          e.type === "Identifier" && e.name === "na" ? "#00000000" : color(e),
      };
    const choices: string[] = [];
    function lower(node: Expression, depth = 0): Slot {
      if (depth > 12) return fail("Colour expression is too deeply nested");
      if (node.type === "ParenthesizedExpression")
        return lower(node.expression, depth + 1);
      if (node.type === "ConditionalExpression") {
        const test = condition(value(node.test, globals));
        return select(
          test,
          machine.guarded(test, true, () => lower(node.consequent, depth + 1)),
          machine.guarded(test, false, () => lower(node.alternate, depth + 1)),
        );
      }
      const shade =
        node.type === "Identifier" && node.name === "na"
          ? "#00000000"
          : color(node);
      return machine.constant(choices.push(shade) - 1);
    }
    const result = lower(e);
    return {
      color: choices[0],
      resolve: (vector) => vector(result).map((k) => choices[k] ?? "#00000000"),
    };
  }
  const groups = new Set<string>();
  const drawings = new VisualPlan(machine, {
    args,
    name,
    read: (e) => value(e, globals),
    constant: scalar,
    literal,
    color,
    paint,
  });
  const collections = new Collections(machine, version ?? 6);
  if (version !== undefined && (version < 1 || version > 6))
    fail("Supported version annotations are 1 through 6");
  const legacy =
    version !== undefined ? version < 5 : rows[0].text.startsWith("study(");
  if (legacy) warnings.push("Legacy spelling subset · modern series semantics");
  const builtin = (key: string, slot: Slot) => {
    globals.set(key, { slot, readonly: true });
    return slot;
  };
  for (const field of ["open", "high", "low", "close", "volume"] as const)
    builtin(
      field,
      machine.emit((_, i, b) => b[field] ?? NaN),
    );
  builtin(
    "hl2",
    machine.emit((_, i, b) => (b.high + b.low) / 2),
  );
  builtin(
    "hlc3",
    machine.emit((_, i, b) => (b.high + b.low + b.close) / 3),
  );
  builtin(
    "hlcc4",
    machine.emit((_, i, b) => (b.high + b.low + 2 * b.close) / 4),
  );
  builtin(
    "ohlc4",
    machine.emit((_, i, b) => (b.open + b.high + b.low + b.close) / 4),
  );
  builtin(
    "time",
    machine.emit((_, i, b) => b.time * 1000, "int"),
  );
  builtin(
    "bar_index",
    machine.emit((_, i) => i, "int"),
  );
  builtin(
    "barstate.isfirst",
    machine.emit((_, i) => +(i === 0), "bool"),
  );
  builtin(
    "last_bar_index",
    machine.emit((_, i, b, s) => s.lastIndex, "int"),
  );
  builtin(
    "barstate.isconfirmed",
    machine.emit((_, i, b, s) => +s.confirmed, "bool"),
  );
  builtin(
    "barstate.isnew",
    machine.emit((_, i, b, s) => +s.fresh, "bool"),
  );
  builtin(
    "barstate.islast",
    machine.emit((_, i, b, s) => +s.last, "bool"),
  );
  builtin(
    "barstate.isrealtime",
    machine.emit((_, i, b, s) => +s.realtime, "bool"),
  );
  builtin(
    "barstate.ishistory",
    machine.emit((_, i, b, s) => +!s.realtime, "bool"),
  );
  builtin(
    "barstate.islastconfirmedhistory",
    machine.emit((_, i, b, s) => +s.lastHistory, "bool"),
  );
  builtin("math.pi", machine.constant(Math.PI));
  builtin("math.e", machine.constant(Math.E));
  const close = globals.get("close")!.slot;
  const tr = builtin(
    "ta.tr",
    machine.emit((get, _, b) =>
      Math.max(
        b.high - b.low,
        Math.abs(b.high - get(close, 1)),
        Math.abs(b.low - get(close, 1)),
      ),
    ),
  );
  const atrBase = machine.emit((get, i, b) => (i ? get(tr) : b.high - b.low));
  builtin("na", machine.constant(NaN, "float"));
  function locate<T>(row: Statement, read: () => T): T {
    const before = machine.line;
    machine.line = row.line;
    try {
      return atLine(row.line, read);
    } finally {
      machine.line = before;
    }
  }
  function modeOf(s: Slot) {
    return machine.modes.get(s)!;
  }
  function checkMode(mode: Mode | undefined, s: Slot) {
    if (
      mode &&
      (mode === "bool"
        ? modeOf(s) !== "bool"
        : modeOf(s) === "bool" ||
          (mode === "int" &&
            modeOf(s) !== "int" &&
            !Number.isNaN(machine.constants.get(s))))
    )
      fail("Expected " + mode + ", received " + modeOf(s));
  }
  function scalar(s: Slot) {
    const v = machine.constants.get(s);
    if (v === undefined || !Number.isFinite(v) || modeOf(s) === "bool")
      return fail("Expected a finite constant or input");
    return v;
  }
  function period(s: Slot) {
    const n = scalar(s);
    if (!Number.isInteger(n) || n < 1 || n > 500) fail("Length must be 1–500");
    return n;
  }
  function condition(slot: Slot) {
    if (version === 6) checkMode("bool", slot);
    return slot;
  }
  function operation(op: string, a: Slot, b: Slot) {
    binary(op, 0, 1);
    if (op === "&&" || op === "||") {
      condition(a);
      condition(b);
    } else if (
      version === 6 &&
      (modeOf(a) === "bool" || modeOf(b) === "bool") &&
      (!["==", "!="].includes(op) || modeOf(a) !== modeOf(b))
    ) {
      fail("Use explicit casts for boolean arithmetic or mixed comparisons");
    }
    const mode = ["==", "!=", "<", ">", "<=", ">=", "||", "&&"].includes(op)
      ? "bool"
      : op !== "/" && modeOf(a) === "int" && modeOf(b) === "int"
        ? "int"
        : "float";
    if (machine.constants.has(a) && machine.constants.has(b))
      return machine.constant(
        binary(op, machine.constants.get(a)!, machine.constants.get(b)!),
        mode,
      );
    return machine.emit((get) => binary(op, get(a), get(b)), mode);
  }
  function select(test: Slot, yes: Slot, no: Slot) {
    const mode = modeOf(yes) === modeOf(no) ? modeOf(yes) : "float";
    return machine.emit((get) => (get(test) ? get(yes) : get(no)), mode);
  }
  let expansions = 0;
  function value(e: Expression | undefined, scope: Scope): Slot {
    if (++expansions > 2048) fail("Expression expansion limit exceeded");
    if (!e) return fail("Missing expression or argument");
    const read = (v?: Expression) => value(v, scope);
    switch (e.type) {
      case "ParenthesizedExpression":
        return read(e.expression);
      case "Literal":
        return typeof e.value === "boolean"
          ? machine.constant(+e.value, "bool")
          : machine.constant(num(e));
      case "Identifier":
        if (e.name === "volume") machine.needsVolume();
        return scope.get(e.name)?.slot ?? fail("Unknown series " + e.name);
      case "MemberExpression": {
        if (!e.computed) {
          const key = name(e);
          if (instances.has(key.split(".")[0]))
            return globals.get(key)?.slot ?? fail("Unknown field " + key);
          if (
            globals.has(key) &&
            (key.startsWith("barstate.") ||
              key.startsWith("math.") ||
              key === "ta.tr")
          )
            return globals.get(key)!.slot;
          return fail(
            "Only supported names or backward history offsets are allowed",
          );
        }
        if (
          e.optional ||
          e.object.type === "Super" ||
          e.property.type === "PrivateIdentifier"
        )
          return fail("Unsupported history");
        const offset = scalar(read(e.property));
        if (!Number.isInteger(offset) || offset < 0 || offset > maxBars)
          fail("Invalid history offset");
        const x = read(e.object);
        if (!offset) return x;
        // History of a mutable variable refers to its final committed value.
        const binding =
          e.object.type === "Identifier" ? scope.get(e.object.name) : undefined;
        return machine.emit(
          (get, i) =>
            version === 6 && modeOf(x) === "bool" && i < offset
              ? 0
              : get(binding?.slot ?? x, offset),
          modeOf(x),
        );
      }
      case "UnaryExpression": {
        if (!["+", "-", "!"].includes(e.operator))
          return fail("Unsupported unary operation");
        const a = read(e.argument),
          mode = e.operator === "!" ? "bool" : modeOf(a);
        if (e.operator === "!") condition(a);
        else if (version === 6 && modeOf(a) === "bool")
          fail("Expected a numeric operand");
        const apply = (v: number) =>
          e.operator === "-" ? -v : e.operator === "!" ? +!v : v;
        return machine.constants.has(a)
          ? machine.constant(apply(machine.constants.get(a)!), mode)
          : machine.emit((get) => apply(get(a)), mode);
      }
      case "BinaryExpression":
        if (e.left.type === "PrivateIdentifier")
          return fail("Unsupported expression");
        return operation(e.operator, read(e.left), read(e.right));
      case "LogicalExpression": {
        const left = read(e.left);
        const right = machine.guarded(
          version === 6 ? left : undefined,
          e.operator === "&&",
          () => read(e.right),
        );
        return operation(e.operator, left, right);
      }
      case "ConditionalExpression": {
        const test = condition(read(e.test));
        const yes = machine.guarded(test, true, () => read(e.consequent));
        const no = machine.guarded(test, false, () => read(e.alternate));
        if (
          version === 6 &&
          (modeOf(yes) === "bool") !== (modeOf(no) === "bool")
        )
          fail("Conditional results must have compatible types");
        return select(test, yes, no);
      }
      case "CallExpression":
        return call(e, scope);
      default:
        return fail("Unsupported syntax " + e.type);
    }
  }
  function call(e: CallExpression, scope: Scope): Slot {
    if (e.optional || e.callee.type === "Super")
      return fail("Unsupported call");
    let f = name(e.callee);
    const read = (v?: Expression) => value(v, scope);
    if (legacy && !functions.has(f)) {
      if (
        [
          "sma",
          "ema",
          "wma",
          "rma",
          "hma",
          "vwma",
          "rsi",
          "atr",
          "cross",
          "crossunder",
          "crossover",
          "highest",
          "lowest",
          "stdev",
          "change",
          "roc",
          "cum",
          "barssince",
          "valuewhen",
          "stoch",
          "linreg",
          "mom",
        ].includes(f)
      )
        f = "ta." + f;
      if (
        [
          "min",
          "max",
          "abs",
          "sqrt",
          "sum",
          "round",
          "floor",
          "ceil",
          "pow",
          "log",
          "exp",
        ].includes(f)
      )
        f = "math." + f;
    }
    if (f === "request.security") {
      if (!chart) fail("request.security requires a chart context");
      if (requests.length >= 4) fail("Limit of four requests");
      const get = args(e, [
        "symbol",
        "timeframe",
        "expression",
        "gaps",
        "lookahead",
      ]);
      const q = resolveRequest(get, chart, machine.line, (node) =>
        scalar(read(node)),
      );
      const id = requests.push(q) - 1;
      return machine.emit((_, i) => external[id][i]);
    }
    const collection = collections.resolve(f, e, read, false);
    if (collection !== undefined) return collection;
    const def = functions.get(f);
    if (def) {
      if (active.has(f) || active.size >= 12)
        fail("Recursive or excessively nested function " + f);
      const arg = args(
          e,
          def.params.map((p) => p.name),
        ),
        local = new Map(def.globals);
      for (const p of def.params) {
        const slot = read(arg(p.name));
        checkMode(p.mode, slot);
        local.set(p.name, { slot, readonly: true, mode: p.mode });
      }
      active.add(f);
      def.used = true;
      try {
        for (const row of def.body.slice(0, -1))
          locate(row, () => {
            const d = declaration(row.text);
            if (!d || d.op !== "=")
              fail("Expected a local declaration before the return expression");
            assign(d, local);
          });
        const last = def.body.at(-1)!;
        return locate(last, () => value(expression(last.text), local));
      } finally {
        active.delete(f);
      }
    }
    if (
      [
        "input",
        "input.int",
        "input.float",
        "input.bool",
        "input.source",
      ].includes(f)
    ) {
      const get = args(e, [
        "defval",
        "title",
        ...(["input.bool", "input.source"].includes(f)
          ? []
          : ["minval", "maxval", "step"]),
        "group",
      ]);
      if (
        e.arguments.some(
          (a, i) =>
            a.type !== "AssignmentExpression" &&
            i >= (["input.bool", "input.source"].includes(f) ? 2 : 5),
        )
      )
        fail("Specify input groups by name");
      if (get("group")) groups.add(literal(get("group")));
      if (get("title")) literal(get("title"));
      const x = read(get("defval"));
      if (f === "input.source") return x;
      if (f === "input.bool" || (f === "input" && modeOf(x) === "bool")) {
        if (modeOf(x) !== "bool" || !machine.constants.has(x))
          fail("Expected a boolean default");
        return x;
      }
      const n = scalar(x);
      if (
        (f === "input.int" && !Number.isInteger(n)) ||
        (get("minval") && n < num(get("minval"))) ||
        (get("maxval") && n > num(get("maxval"))) ||
        (get("step") && num(get("step")) <= 0)
      )
        fail("Invalid input default");
      return f === "input.float" ? machine.constant(n, "float") : x;
    }
    const unaryFn = unary.get(f);
    if (unaryFn) {
      const x = read(args(e, ["x"])("x"));
      const mode = ["na", "bool"].includes(f)
        ? "bool"
        : ["math.round", "math.ceil", "math.floor", "int"].includes(f)
          ? "int"
          : "float";
      return machine.constants.has(x)
        ? machine.constant(unaryFn(machine.constants.get(x)!), mode)
        : machine.emit((get) => unaryFn(get(x)), mode);
    }
    if (["math.min", "math.max", "math.avg"].includes(f)) {
      if (e.arguments.length < 2 || e.arguments.length > 16)
        fail("Expected 2–16 values");
      const keys = e.arguments.map((_, i) => String.fromCharCode(97 + i)),
        arg = args(e, keys);
      const xs = keys.map((k) => read(arg(k)));
      const reduce = (a: number, b: number) =>
        f === "math.min"
          ? Math.min(a, b)
          : f === "math.max"
            ? Math.max(a, b)
            : a + b;
      const mode =
        f !== "math.avg" && xs.every((x) => modeOf(x) === "int")
          ? "int"
          : "float";
      return machine.emit((get) => {
        let out = get(xs[0]);
        for (let i = 1; i < xs.length; i++) out = reduce(out, get(xs[i]));
        return f === "math.avg" ? out / xs.length : out;
      }, mode);
    }
    if (f === "math.pow") {
      const arg = args(e, ["base", "exponent"]),
        a = read(arg("base")),
        b = read(arg("exponent"));
      return machine.emit((get) => get(a) ** get(b));
    }
    if (f === "nz") {
      const arg = args(e, ["source", "replacement", "a", "b"]);
      if ((arg("source") && arg("a")) || (arg("replacement") && arg("b")))
        fail("Repeated nz argument");
      const a = read(arg("source") ?? arg("a")),
        replacement = arg("replacement") ?? arg("b"),
        b = replacement ? read(replacement) : machine.constant(0);
      return machine.emit(
        (get) => (Number.isFinite(get(a)) ? get(a) : get(b)),
        modeOf(a) === "int" && modeOf(b) === "int" ? "int" : "float",
      );
    }
    if (["ta.cross", "ta.crossover", "ta.crossunder"].includes(f)) {
      const arg = args(e, ["source1", "source2", "a", "b"]);
      if ((arg("source1") && arg("a")) || (arg("source2") && arg("b")))
        fail("Repeated crossing argument");
      const a = read(arg("source1") ?? arg("a")),
        b = read(arg("source2") ?? arg("b"));
      return machine.emit((get) => {
        const up = get(a) > get(b) && get(a, 1) <= get(b, 1),
          down = get(a) < get(b) && get(a, 1) >= get(b, 1);
        return +(f === "ta.cross"
          ? up || down
          : f === "ta.crossover"
            ? up
            : down);
      }, "bool");
    }
    if (f === "ta.tr") {
      const arg = args(e, ["handle_na"])("handle_na");
      if (arg?.type !== "Literal" || typeof arg.value !== "boolean")
        return fail("Expected true or false");
      return arg.value ? atrBase : tr;
    }
    if (f === "ta.barssince") {
      const a = read(args(e, ["condition"])("condition"));
      const slot: Slot = machine.emit(
        (get): number => (get(a) ? 0 : get(slot, 1) + 1),
        "int",
      );
      return slot;
    }
    if (f === "ta.cum") {
      const a = read(args(e, ["source"])("source"));
      const slot: Slot = machine.emit(
        (get, i): number => (i ? get(slot, 1) : 0) + (get(a) || 0),
      );
      return slot;
    }
    if (f === "ta.valuewhen") {
      const arg = args(e, ["condition", "source", "occurrence"]),
        test = read(arg("condition")),
        src = read(arg("source")),
        occ = scalar(read(arg("occurrence")));
      if (!Number.isInteger(occ) || occ < 0 || occ > 50)
        fail("Occurrence must be 0–50");
      let prior: Slot = src;
      for (let n = 0; n <= occ; n++) {
        const prev = prior,
          offset = n === 0 ? 0 : 1;
        const slot: Slot = machine.emit(
          (get): number => (get(test) ? get(prev, offset) : get(slot, 1)),
          modeOf(src),
        );
        prior = slot;
      }
      return prior;
    }
    if (f === "ta.linreg") {
      const arg = args(e, ["source", "length", "offset"]),
        a = read(arg("source")),
        n = period(read(arg("length"))),
        offset = scalar(read(arg("offset")));
      if (n < 2 || !Number.isInteger(offset))
        fail("Use length >= 2 and an integer regression offset");
      machine.budget(n);
      return machine.emit((get, i) => {
        if (i < n - 1) return NaN;
        let sum = 0,
          cov = 0;
        const center = (n - 1) / 2;
        for (let j = 0; j < n; j++) {
          const y = get(a, j);
          sum += y;
          cov += (center - j) * y;
        }
        return sum / n + ((12 * cov) / (n * (n * n - 1))) * (center - offset);
      });
    }
    if (f === "ta.stoch") {
      const arg = args(e, ["source", "peak", "valley", "period"]),
        n = period(read(arg("period"))),
        a = read(arg("source"));
      const hi = machine.window("ta.highest", read(arg("peak")), n),
        lo = machine.window("ta.lowest", read(arg("valley")), n);
      return machine.emit(
        (get) => (100 * (get(a) - get(lo))) / (get(hi) - get(lo)),
      );
    }
    if ((f === "ta.highest" || f === "ta.lowest") && e.arguments.length === 1)
      return machine.window(
        f,
        globals.get(f === "ta.highest" ? "high" : "low")!.slot,
        period(read(args(e, ["length"])("length"))),
      );
    if (
      ![
        "ta.ema",
        "ta.rma",
        "ta.atr",
        "ta.sma",
        "ta.wma",
        "ta.hma",
        "ta.vwma",
        "ta.mom",
        "ta.range",
        "ta.dev",
        "ta.rising",
        "ta.falling",
        "ta.change",
        "ta.roc",
        "ta.highest",
        "ta.lowest",
        "ta.rsi",
        "ta.stdev",
        "ta.variance",
        "math.sum",
      ].includes(f)
    )
      return fail("Unsupported function " + f);
    const arg = args(e, f === "ta.atr" ? ["length"] : ["source", "length"]);
    const n =
      f === "ta.change" && !arg("length") ? 1 : period(read(arg("length")));
    const a = f === "ta.atr" ? atrBase : read(arg("source"));
    if (f === "ta.ema" || f === "ta.rma" || f === "ta.atr")
      return machine.smooth(a, n, f !== "ta.ema");
    if (f === "ta.hma") {
      const fast = machine.window("ta.wma", a, Math.max(1, Math.floor(n / 2))),
        slow = machine.window("ta.wma", a, n);
      return machine.window(
        "ta.wma",
        machine.emit((get) => 2 * get(fast) - get(slow)),
        Math.floor(Math.sqrt(n)),
      );
    }
    if (f === "ta.vwma") {
      machine.needsVolume();
      const v = globals.get("volume")!.slot;
      return operation(
        "/",
        machine.window("math.sum", operation("*", a, v), n),
        machine.window("math.sum", v, n),
      );
    }
    if (f === "ta.range")
      return operation(
        "-",
        machine.window("ta.highest", a, n),
        machine.window("ta.lowest", a, n),
      );
    if (f === "ta.dev") {
      const mean = machine.window("ta.sma", a, n);
      machine.budget(n);
      return machine.emit((get) => {
        let sum = 0;
        for (let j = 0; j < n; j++) sum += Math.abs(get(a, j) - get(mean));
        return sum / n;
      });
    }
    if (f === "ta.rising" || f === "ta.falling") {
      const extreme = machine.window(
        f === "ta.rising" ? "ta.highest" : "ta.lowest",
        a,
        n,
      );
      return machine.emit(
        (get) =>
          +(f === "ta.rising"
            ? get(a) > get(extreme, 1)
            : get(a) < get(extreme, 1)),
        "bool",
      );
    }
    if (f === "ta.change" || f === "ta.mom")
      return machine.emit((get) => get(a) - get(a, n));
    if (f === "ta.roc")
      return machine.emit((get) => (get(a) / get(a, n) - 1) * 100);
    if (f === "ta.rsi") {
      const up = machine.smooth(
        machine.emit((get) => Math.max(0, get(a) - get(a, 1))),
        n,
        true,
      );
      const down = machine.smooth(
        machine.emit((get) => Math.max(0, get(a, 1) - get(a))),
        n,
        true,
      );
      return machine.emit((get) =>
        get(up) + get(down) === 0
          ? 50
          : (100 * get(up)) / (get(up) + get(down)),
      );
    }
    return machine.window(f, a, n);
  }
  function assign(
    d: NonNullable<ReturnType<typeof declaration>>,
    scope: Scope,
    guard?: Slot,
  ) {
    const { key, op, mode, persistent } = d;
    const prior = scope.get(key);
    if (op === "=") {
      if (guard !== undefined)
        fail("Use := to update a declared variable inside a block");
      if (
        prior ||
        declared(key) ||
        drawings.has(key) ||
        functions.has(key) ||
        collections.has(key) ||
        instances.has(key)
      )
        fail("Series already declared: " + key);
      const init = value(d.value, scope);
      checkMode(mode, init);
      const binding: Binding = { slot: init, mode };
      if (persistent) {
        const id = d.intrabar
          ? machine.intrabar.push(() => binding.slot) - 1
          : -1;
        binding.slot = machine.emit(
          (get, i, b, state) =>
            state.prior[id] ?? (i ? get(binding.slot, 1) : get(init)),
          mode ?? modeOf(init),
        );
      }
      scope.set(key, binding);
      return;
    }
    if (!prior || prior.readonly) return fail("Cannot reassign " + key);
    const before = prior.slot,
      rhs = machine.guarded(guard, true, () => value(d.value, scope));
    let next = op === ":=" ? rhs : operation(op[0], before, rhs);
    checkMode(prior.mode, next);
    if (guard !== undefined) next = select(guard, next, before);
    prior.slot = next;
  }
  function tuple(ast: CallExpression) {
    if (ast.optional || ast.callee.type === "Super")
      return fail("Unsupported call");
    const fn = name(ast.callee),
      read = (e?: Expression) => value(e, globals);
    if (fn === "ta.macd") {
      const arg = args(ast, ["source", "fastlen", "slowlen", "siglen"]),
        a = read(arg("source"));
      const fast = machine.smooth(a, period(read(arg("fastlen")))),
        slow = machine.smooth(a, period(read(arg("slowlen"))));
      const line = operation("-", fast, slow),
        signal = machine.smooth(line, period(read(arg("siglen"))));
      return [line, signal, operation("-", line, signal)];
    }
    if (fn === "ta.bb") {
      const arg = args(ast, ["series", "length", "mult"]),
        a = read(arg("series")),
        n = period(read(arg("length"))),
        k = scalar(read(arg("mult")));
      const mid = machine.window("ta.sma", a, n),
        dev = machine.window("ta.stdev", a, n);
      return [
        mid,
        machine.emit((get) => get(mid) + k * get(dev)),
        machine.emit((get) => get(mid) - k * get(dev)),
      ];
    }
    return fail("Unsupported tuple function " + fn);
  }
  function statement(row: Statement, guard?: Slot): void {
    const constant = row.text.match(
      /^const\s+(string|color|int|float|bool)\s+([a-zA-Z_]\w*)\s*=\s*(.+)$/,
    );
    if (constant) {
      const [, mode, key, text] = constant;
      if (
        guard !== undefined ||
        !title ||
        loopDepth ||
        declared(key) ||
        globals.has(key) ||
        functions.has(key) ||
        drawings.has(key) ||
        collections.has(key) ||
        instances.has(key) ||
        namespaces.has(key)
      )
        fail("Use a unique constant name at global scope");
      const node = expression(text);
      if (mode === "string") strings.set(key, literal(node));
      else if (mode === "color") palette.set(key, color(node));
      else {
        const slot = value(node, globals);
        if (!machine.constants.has(slot))
          fail("Expected a compile-time constant");
        checkMode(mode as Mode, slot);
        builtin(key, slot);
      }
      return;
    }
    if (
      guard !== undefined &&
      /^[A-Za-z_]\w*$/.test(row.text) &&
      globals.has(row.text)
    ) {
      // A terminal expression in a statement-form block still resolves
      // its binding but the enclosing if does not consume a result.
      const slot = globals.get(row.text)!.slot;
      machine.emit((get) => (get(guard) ? get(slot) : NaN), modeOf(slot));
      return;
    }
    const create = row.text.match(
      /^(var\s+)?(?:([A-Za-z_]\w*)\s+)?([A-Za-z_]\w*)\s*=\s*([A-Za-z_]\w*)\.new\s*\((.*)\)$/,
    );
    if (create && create[4] === "table" && title) {
      const [, persist, declared, key, , text] = create;
      if (
        !persist ||
        guard !== undefined ||
        (declared && declared !== "table") ||
        globals.has(key) ||
        collections.has(key) ||
        functions.has(key) ||
        instances.has(key)
      )
        fail("Declare a unique global var table");
      const call = expression("create(" + text + ")");
      if (call.type !== "CallExpression")
        return fail("Invalid table constructor");
      drawings.table(key, call);
      return;
    }
    if (create && records.has(create[4])) {
      const [, persist, declared, key, type, text] = create;
      if (
        guard !== undefined ||
        !title ||
        key === "barstate" ||
        key === "math" ||
        key === "ta" ||
        instances.has(key) ||
        globals.has(key) ||
        collections.has(key) ||
        functions.has(key) ||
        (declared && declared !== type)
      )
        fail("Invalid record declaration");
      const call = expression("create(" + text + ")");
      if (call.type !== "CallExpression")
        return fail("Invalid record constructor");
      const fields = records.get(type)!;
      const get = args(
        call,
        fields.map((f) => f.key),
      );
      for (const f of fields) {
        const node = get(f.key);
        if (!node) return fail("Supply a value for " + f.key);
        assign(
          {
            key: key + "." + f.key,
            op: "=",
            mode: f.mode,
            persistent: !!persist,
            intrabar: false,
            value: node,
          },
          globals,
        );
      }
      instances.add(key);
      return;
    }
    const field = row.text.match(
      /^([A-Za-z_]\w*)\.([A-Za-z_]\w*)\s*(:=|\+=|-=|\*=|\/=|%=)\s*(.+)$/,
    );
    if (field && instances.has(field[1])) {
      assign(
        {
          key: field[1] + "." + field[2],
          op: field[3],
          mode: undefined,
          persistent: false,
          intrabar: false,
          value: expression(field[4]),
        },
        globals,
        guard,
      );
      return;
    }
    if (
      title &&
      guard === undefined &&
      collections.declare(
        row.text,
        (e) => value(e, globals),
        (key) => declared(key) || globals.has(key) || functions.has(key),
      )
    )
      return;
    const d = declaration(row.text);
    if (
      d &&
      d.value.type === "CallExpression" &&
      !d.value.optional &&
      d.value.callee.type !== "Super" &&
      ["hline", "plot"].includes(name(d.value.callee))
    ) {
      if (
        !title ||
        guard !== undefined ||
        d.op !== "=" ||
        d.persistent ||
        d.mode ||
        declared(d.key) ||
        globals.has(d.key) ||
        instances.has(d.key) ||
        collections.has(d.key) ||
        functions.has(d.key)
      )
        fail("Use a unique global plot identifier");
      drawings.declare(d.key, name(d.value.callee), plots.length);
      return statement({
        ...row,
        text: row.text.slice(row.text.indexOf("=") + 1).trim(),
      });
    }
    if (d) {
      if (!title) fail("Declare indicator or strategy first");
      return assign(d, globals, guard);
    }
    const ast = expression(row.text);
    if (
      ast.type === "AssignmentExpression" &&
      ast.operator === "=" &&
      ast.left.type === "ArrayPattern" &&
      guard === undefined
    ) {
      if (
        !title ||
        ast.left.elements.length !== 3 ||
        ast.right.type !== "CallExpression"
      )
        return fail("Expected three outputs from ta.bb or ta.macd");
      const series = tuple(ast.right);
      ast.left.elements.forEach((dest, i) => {
        if (dest?.type !== "Identifier")
          return fail("Expected series name or _");
        if (dest.name === "_") return;
        if (
          globals.has(dest.name) ||
          functions.has(dest.name) ||
          collections.has(dest.name)
        )
          fail("Series already declared");
        globals.set(dest.name, { slot: series[i] });
      });
      return;
    }
    if (
      ast.type !== "CallExpression" ||
      ast.optional ||
      ast.callee.type === "Super"
    )
      return fail("Expected an assignment or a supported call");
    const rawName = name(ast.callee);
    if (
      title &&
      machine.guarded(
        guard,
        true,
        () =>
          drawings.handle(rawName, ast, guard) ||
          collections.resolve(
            rawName,
            ast,
            (e) => value(e, globals),
            true,
            guard,
          ) !== undefined,
      )
    )
      return;
    const fn = legacy && rawName === "study" ? "indicator" : rawName;
    if (!title) {
      if (fn !== "indicator" && fn !== "strategy")
        return fail("Start with indicator(...) or strategy(...)");
      const short =
        ast.arguments[1]?.type === "Literal" &&
        typeof ast.arguments[1].value === "string";
      const get = args(
        ast,
        short
          ? ["title", "shorttitle", "overlay"]
          : ["title", "overlay", "shorttitle"],
      );
      kind = fn;
      title = literal(get("title")).trim();
      if (!title || title.startsWith("local/"))
        fail("Choose a title outside the reserved local/ library namespace");
      if (get("shorttitle")) literal(get("shorttitle"));
      const flag = get("overlay");
      if (flag && (flag.type !== "Literal" || typeof flag.value !== "boolean"))
        fail("overlay must be true or false");
      overlay = flag?.type === "Literal" && flag.value === true;
    } else if (
      fn === "alertcondition" &&
      guard === undefined &&
      kind === "indicator"
    ) {
      if (events.length >= 8) fail("Limit of eight alert conditions");
      const get = args(ast, ["condition", "title", "message"]),
        slot = value(get("condition"), globals);
      if (modeOf(slot) !== "bool") fail("Use a boolean alert condition");
      const label = get("title") ? literal(get("title")) : title;
      const template = get("message") ? literal(get("message")) : label;
      const message = template.replace(
        /\{\{(exchange|ticker)\}\}/g,
        (_, key: string) => {
          if (!chart) return fail("Alert context requires a chart");
          return key === "ticker" ? chart.symbol : "EXNESS";
        },
      );
      if (message.includes("{{")) fail("Unsupported alert placeholder");
      events.push({ title: label, message, slot });
    } else if ((fn === "plot" || fn === "hline") && guard === undefined) {
      if (plots.length >= 8) fail("Limit of eight plots");
      const get = args(
        ast,
        fn === "hline"
          ? ["price", "title", "color", "linestyle", "linewidth"]
          : [
              "series",
              "title",
              "color",
              "linewidth",
              "style",
              "display",
              "editable",
            ],
      );
      if (
        ast.arguments.some(
          (a, i) => i >= 5 && a.type !== "AssignmentExpression",
        )
      )
        fail("Specify plot display by name");
      const display = get("display") ? name(get("display")) : "display.all";
      if (!["display.none", "display.all"].includes(display))
        fail("Only display.none or display.all is supported");
      const editable = get("editable");
      if (
        editable &&
        !(editable.type === "Literal" && editable.value === false)
      )
        fail("Plot styles are read-only");

      if (get("linestyle") && name(get("linestyle")) !== "hline.style_solid")
        fail("Only solid horizontal levels are supported");
      const plotSlot = value(get("series") ?? get("price"), globals);
      if (fn === "hline") scalar(plotSlot);
      const clr = get("color"),
        width = get("linewidth") ? scalar(value(get("linewidth"), globals)) : 2;
      if (!Number.isInteger(width) || width < 1 || width > 4)
        fail("Line width must be 1–4");
      const styleName = get("style") ? name(get("style")) : "plot.style_line";
      if (
        ![
          "plot.style_line",
          "plot.style_linebr",
          "plot.style_stepline",
          "plot.style_histogram",
          "plot.style_columns",
        ].includes(styleName)
      )
        fail("Unsupported plot style");
      if (["plot.style_histogram", "plot.style_columns"].includes(styleName)) {
        if (get("linewidth"))
          fail("Column width is fixed by chart bar spacing");
        warnings.push("Columns and histograms use the chart's bar width.");
      }
      plots.push({
        style: styleName.slice("plot.style_".length) as PlotStyle,
        name: get("title")
          ? literal(get("title"))
          : "Plot " + (plots.length + 1),
        ...(clr ? paint(clr) : {}),
        ...(display === "display.none" ? { hidden: true } : {}),
        width,
        slot: plotSlot,
      });
    } else if (
      kind === "strategy" &&
      (fn === "strategy.entry" || fn === "strategy.close")
    ) {
      if (loopDepth) fail("Move strategy orders outside the loop");
      const entry = fn === "strategy.entry",
        get = args(ast, entry ? ["id", "direction", "when"] : ["id", "when"]);
      const direction = entry ? name(get("direction")) : "";
      if (entry && !["strategy.long", "strategy.short"].includes(direction))
        fail("Use strategy.long or strategy.short");
      if (
        ast.arguments.some(
          (a, i) => i >= (entry ? 2 : 1) && a.type !== "AssignmentExpression",
        )
      )
        fail("Per-order quantity and positional order options are unsupported");
      if (version === 6 && get("when"))
        fail("Use an if block for version 6 orders");
      if (guard !== undefined && get("when")) fail("Use if or when, not both");
      if (orders.length >= 20) fail("Limit of twenty order statements");
      orders.push({
        id: literal(get("id")),
        side: entry ? (direction === "strategy.long" ? 1 : -1) : 0,
        slot:
          guard ??
          (get("when") ? value(get("when"), globals) : machine.constant(1)),
      });
    } else fail("Unsupported statement " + fn);
  }

  let index = 0,
    loopDepth = 0,
    iterations = 0;
  function block(indent: number, outer?: Slot, depth = 0) {
    if (depth > 12) fail("Conditional nesting limit exceeded");
    while (index < rows.length && rows[index].indent >= indent) {
      const row = rows[index++];
      locate(row, () => {
        if (row.indent !== indent) fail("Unexpected indentation");
        if (row.text.startsWith("import ")) {
          if (depth || !title || namespaces.size >= 4)
            fail("Use at most four global imports below the declaration");
          const { alias, exports } = imported(row.text, libraries);
          if (
            namespaces.has(alias) ||
            globals.has(alias) ||
            collections.has(alias) ||
            instances.has(alias) ||
            [
              "math",
              "strategy",
              "input",
              "array",
              "matrix",
              "map",
              "ta",
              "request",
              "color",
              "table",
              "label",
              "line",
              "box",
              "str",
              "syminfo",
              "timeframe",
              "barstate",
            ].includes(alias)
          )
            fail("Library alias conflicts with an existing namespace");
          namespaces.add(alias);
          for (const exported of exports)
            functions.set(alias + "." + exported.name, {
              params: exported.params,
              body: [{ ...row, text: exported.body }],
              globals: new Map(),
              used: true,
              line: row.line,
            });
          return;
        }
        const record = row.text.match(/^type\s+([A-Za-z_]\w*)$/);
        if (record) {
          const id = record[1];
          if (
            depth ||
            !title ||
            records.has(id) ||
            ["matrix", "map", "array", "color"].includes(id)
          )
            fail("Invalid type declaration");
          const fields: { key: string; mode: Mode }[] = [];
          const level = rows[index]?.indent;
          while (rows[index]?.indent > indent) {
            const field = rows[index++];
            locate(field, () => {
              const m = field.text.match(/^(float|int|bool)\s+([A-Za-z_]\w*)$/);
              if (
                !m ||
                field.indent !== level ||
                fields.some((f) => f.key === m[2])
              )
                return fail(
                  "Use unique numeric or boolean fields without defaults",
                );
              fields.push({ key: m[2], mode: m[1] as Mode });
            });
          }
          if (!fields.length || fields.length > 16) fail("Define 1–16 fields");
          records.set(id, fields);
          return;
        }
        // Only constant-bound ranges are expanded. The generated program
        // has no runtime jumps and cannot execute an unbounded loop.
        const loop = row.text.match(
          /^for\s+([a-zA-Z_]\w*)\s*=\s*(.+?)\s+to\s+(.+?)(?:\s+by\s+(.+))?$/,
        );
        if (loop) {
          if (!title) fail("Declare indicator or strategy first");
          const [, key, from, to, by] = loop;
          if (globals.has(key) || functions.has(key) || collections.has(key))
            fail("Use a new loop variable");
          const start = scalar(value(expression(from), globals)),
            end = scalar(value(expression(to), globals)),
            step = by ? scalar(value(expression(by), globals)) : 1;
          if (![start, end, step].every(Number.isSafeInteger) || step <= 0)
            fail("Use integer bounds and a positive integer step");
          const count = Math.floor(Math.abs(end - start) / step) + 1;
          if ((iterations += count) > 128)
            fail("Limit of 128 expanded loop iterations");
          if (!(rows[index]?.indent > indent))
            fail("Indent a reassignment below for");
          const first = index,
            guard = outer ?? machine.constant(1, "bool");
          loopDepth++;
          for (let n = 0; n < count; n++) {
            index = first;
            globals.set(key, {
              slot: machine.constant(
                start + n * step * (start <= end ? 1 : -1),
              ),
              readonly: true,
            });
            block(rows[first].indent, guard, depth + 1);
          }
          globals.delete(key);
          loopDepth--;
          return;
        }
        const header = functionHeader(row.text);
        if (header) {
          if (!title || depth)
            fail("Define functions after the declaration at global scope");
          if (
            functions.has(header.name) ||
            collections.has(header.name) ||
            globals.has(header.name) ||
            unary.has(header.name) ||
            ["nz", "input", "plot", "hline", "indicator", "strategy"].includes(
              header.name,
            )
          )
            fail("Name already declared");
          const body: Statement[] = [];
          if (header.body) body.push({ ...row, text: header.body });
          else
            while (index < rows.length && rows[index].indent > indent) {
              const next = rows[index++];
              if (body.length && body[0].indent !== next.indent)
                fail("Use one indentation level inside functions");
              body.push(next);
            }
          if (!body.length)
            fail("Indent a return expression below the function");
          body.forEach((line, i) =>
            locate(line, () => {
              if (i === body.length - 1) expression(line.text);
              else if (declaration(line.text)?.op !== "=")
                fail("Expected a local declaration");
            }),
          );
          functions.set(header.name, {
            params: header.params,
            body,
            globals: new Map(globals),
            used: false,
            line: row.line,
          });
          return;
        }
        if (!/^if\s+/.test(row.text)) return statement(row, outer);
        if (!title) fail("Declare indicator or strategy first");
        let branch: Statement | undefined = row,
          remaining = outer;
        while (branch) {
          const current: Statement = branch;
          const test: Slot | undefined =
            current.text === "else"
              ? undefined
              : locate(current, () =>
                  machine.guarded(remaining, true, () =>
                    condition(
                      value(
                        expression(
                          current.text.replace(/^(?:else\s+)?if\s+/, ""),
                        ),
                        globals,
                      ),
                    ),
                  ),
                );
          const guard: Slot | undefined =
            test === undefined
              ? remaining
              : remaining === undefined
                ? test
                : operation("&&", remaining, test);
          if (!(rows[index]?.indent > indent))
            return fail(
              "Indent a reassignment or strategy order below the condition",
            );
          block(rows[index].indent, guard, depth + 1);
          const next = rows[index];
          if (
            test === undefined ||
            !next ||
            next.indent !== indent ||
            !/^else(?:\s+if\s+.+)?$/.test(next.text)
          )
            break;
          const inverse = machine.emit((get) => +!get(test), "bool");
          remaining =
            remaining === undefined
              ? inverse
              : operation("&&", remaining, inverse);
          branch = rows[index++];
        }
      });
    }
  }
  block(0);
  const info = {
    version,
    instructions: machine.size,
    orders: orders.length,
    warnings,
  };
  for (const [key, def] of functions)
    if (!def.used)
      warnings.push(
        "Unused function " +
          key +
          " on line " +
          def.line +
          " was parsed but not type-checked.",
      );
  if (groups.size)
    warnings.push("Input defaults used for groups · " + [...groups].join(", "));
  if (events.length)
    warnings.push(
      "Alert conditions notify in-app on observed bar closes while attached.",
    );
  if (drawings.hasMarkers)
    warnings.push(
      "Shows the last 500 shape and character markers. Use overlay for above/below candle positioning.",
    );
  if (!orders.length && !plots.length && !(drawings.hasMarkers && overlay))
    fail(
      "Line " + rows[0].line + " · Include at least one plot or strategy.entry",
    );
  if (!orders.some((o) => o.side) && (kind as Compiled["kind"]) === "strategy")
    fail("Line " + rows[0].line + " · Add a strategy.entry order");
  const resultKind = kind as Compiled["kind"];
  return {
    info,
    kind: resultKind,
    needs: requests.filter((q) => chart && !same(q, chart)),
    run(bars: Bar[], options: Evaluation = {}): Compiled {
      if (resultKind === "strategy" && options.tick)
        fail("Strategy simulation requires confirmed candles");
      requests.forEach((q, i) => {
        external[i] = atLine(q.line, () => align(q, chart!, bars, options));
      });
      drawings.start();
      const vector = machine.run(bars, options);
      return {
        title,
        kind: resultKind,
        visuals: drawings.result(vector),
        overlay,
        info,
        plots: plots.map(({ slot, resolve, ...p }) => ({
          ...(resolve ? { colors: resolve(vector) } : {}),
          ...p,
          values: vector(slot).map((v) => (Math.abs(v) <= 1e15 ? v : NaN)),
        })),
        alerts: events.map(({ slot, ...event }) => ({
          ...event,
          when: vector(slot),
        })),
        signals: orders.map(({ slot, ...o }) => ({ ...o, when: vector(slot) })),
      };
    },
  };
}

export function compile(source: string, bars: Bar[]): Compiled {
  return compilePine(source).run(bars);
}
