// Drawing-only tuple programs use a bounded scalar interpreter. The host supplies
// confirmed minute candles, never a fetch capability or a credential.
import type { Expression } from "acorn";
import { closeAt, type Bar } from "../domain";
import { validated, type Evaluation, type Market } from "./context";
import { atLine, expression, type Statement } from "./pine";
import type { Compiled } from "./script";
import type { Visuals } from "./visuals";
type Mark = Visuals["marks"][number];
type Value = number | string | boolean | Mark | Value[];
type Env = Map<string, Value>;
type Read = (s: Env) => Value;
function fail(msg: string): never {
  throw Error(msg);
}
function num(v: Value) {
  return typeof v === "number" ? v : fail("Expected number");
}
function str(v: Value) {
  return typeof v === "string" ? v : fail("Expected string");
}
function arr(v: Value) {
  return Array.isArray(v) ? v : fail("Expected array");
}
function id(e: Expression): string {
  if (e.type === "Identifier") return e.name;
  if (
    e.type === "MemberExpression" &&
    !e.optional &&
    !e.computed &&
    e.object.type === "Identifier" &&
    e.property.type === "Identifier"
  )
    return e.object.name + "." + e.property.name;
  return fail("Unsupported name");
}
const constants = new Map<string, Value>([
  ["na", NaN],
  ["color.red", "#f23645"],
  ["color.green", "#4caf50"],
  ["color.black", "#000000"],
  ["color.white", "#ffffff"],
  ["xloc.bar_time", "time"],
  ["line.style_dashed", "dashed"],
  ["line.style_solid", "solid"],
]);
function calendar() {
  const formats = new Map<string, Intl.DateTimeFormat>();
  let last = "",
    parts: number[] = [];
  function fields(t: number, z: string) {
    const key = z + "|" + t;
    if (last === key) return parts;
    const fixed = /^GMT([+-]\d{1,2})$/.exec(z);
    if (fixed) {
      const d = new Date(t + Number(fixed[1]) * 3600000);
      parts = [
        d.getUTCFullYear(),
        d.getUTCMonth() + 1,
        d.getUTCDate(),
        d.getUTCHours(),
        d.getUTCMinutes(),
        d.getUTCSeconds(),
      ];
    } else {
      let fmt = formats.get(z);
      if (!fmt) {
        if (formats.size >= 8) fail("Timezone limit");
        fmt = new Intl.DateTimeFormat("en-GB", {
          timeZone: z,
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hourCycle: "h23",
        });
        formats.set(z, fmt);
      }
      const p = Object.fromEntries(
        fmt.formatToParts(t).map((x) => [x.type, Number(x.value)]),
      );
      parts = [p.year, p.month, p.day, p.hour, p.minute, p.second];
    }
    last = key;
    return parts;
  }
  function stamp(
    z: string,
    y: number,
    m: number,
    d: number,
    h: number,
    i: number,
    s: number,
  ) {
    const goal = Date.UTC(y, m - 1, d, h, i, s);
    let t = goal;
    for (let j = 0; j < 4; j++) {
      const [a, b, c, e, f, g] = fields(t, z);
      const delta = goal - Date.UTC(a, b - 1, c, e, f, g);
      if (!delta) return t;
      t += delta;
    }
    return fail("Invalid local timestamp");
  }
  return { fields, stamp };
}
const signatures = new Map(
  Object.entries({
    indicator: "title overlay max_lines_count max_boxes_count",
    "request.security_lower_tf": "symbol timeframe expression",
    "input.string": "defval title options group",
    "input.session": "defval title group",
    "input.bool": "defval title group",
    "input.int": "defval title minval maxval group",
    "input.color": "defval title group",
    "color.new": "color transp",
    time: "timeframe session timezone",
    na: "x",
    year: "time timezone",
    month: "time timezone",
    dayofmonth: "time timezone",
    timestamp: "timezone year month day hour minute second",
    "array.new_box": "",
    "array.new_line": "",
    "array.size": "id",
    "array.get": "id index",
    "array.push": "id value",
    "array.pop": "id",
    "box.delete": "id",
    "line.delete": "id",
    "math.max": "a b",
    "math.min": "a b",
    "line.new": "x1 y1 x2 y2 xloc color style width",
    "box.new": "left top right bottom xloc border_color bgcolor",
  }),
);
export function compileIntrabar(
  rows: Statement[],
  version: number | undefined,
  chart?: Market,
) {
  if (version !== 6) fail("Minute tuple drawings require v6");
  let work = 0,
    objects: Mark[] = [],
    limits = { line: 50, box: 50 },
    minutes: Bar[] = [],
    clock = calendar(),
    line = 0;
  // A partial opening range would silently produce incorrect extension prices.
  // Check the latest local day only, since the history window can start mid-session.
  const sessions = new Map<
    string,
    { day: number; count: number; expected: number; ended: boolean }
  >();
  function charge() {
    if (++work > 2000000) fail("Intrabar work budget exceeded");
  }
  function read(e: Expression, depth = 0): Read {
    if (depth > 48) fail("Expression nesting limit");
    const sub = (x: Expression) => read(x, depth + 1);
    if (
      e.type === "Literal" &&
      (typeof e.value === "number" ||
        typeof e.value === "boolean" ||
        typeof e.value === "string")
    ) {
      const v = e.value;
      return () => v;
    }
    if (e.type === "Identifier" || e.type === "MemberExpression") {
      const k = id(e);
      return (s) => s.get(k) ?? constants.get(k) ?? fail("Unknown name " + k);
    }
    if (e.type === "ArrayExpression") {
      const items = e.elements.map((x) =>
        x && x.type !== "SpreadElement" ? sub(x) : fail("Invalid tuple"),
      );
      return (s) => items.map((f) => f(s));
    }
    if (e.type === "UnaryExpression" && e.operator === "!") {
      const f = sub(e.argument);
      return (s) => !f(s);
    }
    if (e.type === "ConditionalExpression") {
      const a = sub(e.test),
        b = sub(e.consequent),
        c = sub(e.alternate);
      return (s) => (a(s) ? b(s) : c(s));
    }
    if (e.type === "LogicalExpression" || e.type === "BinaryExpression") {
      if (e.left.type === "PrivateIdentifier") fail("Invalid operator");
      const a = sub(e.left),
        b = sub(e.right);
      switch (e.operator) {
        case "&&":
          return (s) => a(s) && b(s);
        case "||":
          return (s) => a(s) || b(s);
        case "==":
          return (s) => a(s) === b(s);
        case "!=":
          return (s) => a(s) !== b(s);
        case ">":
          return (s) => num(a(s)) > num(b(s));
        case "+":
          return (s) => num(a(s)) + num(b(s));
        case "-":
          return (s) => num(a(s)) - num(b(s));
        case "*":
          return (s) => num(a(s)) * num(b(s));
        default:
          fail("Unsupported operator");
      }
    }
    if (e.type !== "CallExpression" || e.optional || e.callee.type === "Super")
      fail("Unsupported intrabar expression");
    const k = id(e.callee),
      keys = (signatures.get(k) ?? fail("Unsupported function " + k))
        .split(" ")
        .filter(Boolean);
    const args = new Map<string, Read>();
    e.arguments.forEach((x, i) => {
      if (x.type === "SpreadElement") fail("Invalid argument");
      let key = keys[i];
      if (
        x.type === "AssignmentExpression" &&
        x.operator === "=" &&
        x.left.type === "Identifier"
      ) {
        key = x.left.name;
        x = x.right;
      }
      if (!keys.includes(key) || args.has(key))
        fail("Invalid argument for " + k);
      args.set(key, sub(x));
    });
    if (k === "request.security_lower_tf") {
      if (depth || line || !args.has("expression"))
        fail("Use one top-level tuple request");
      const tuple = args.get("expression")!;
      return (s) => {
        if (
          args.get("symbol")?.(s) !== chart?.symbol ||
          args.get("timeframe")?.(s) !== "1"
        )
          fail("Only chart-symbol one-minute tuples supported");
        const values: Value[][] = [];
        const scope = new Map(s);
        for (const b of minutes) {
          charge();
          scope.set("time", b.time * 1000);
          scope.set("high", b.high);
          scope.set("low", b.low);
          scope.set("open", b.open);
          scope.set("close", b.close);
          arr(tuple(scope)).forEach((v, i) => {
            if (typeof v === "object") fail("Expected scalar tuple");
            (values[i] ??= []).push(v);
          });
        }
        return values;
      };
    }
    return (s) => {
      charge();
      const get = (n: string, fallback?: Value) =>
        args.get(n)?.(s) ?? fallback ?? fail("Missing " + n);
      const first = () => get(keys[0]);
      if (k === "indicator") {
        if (get("overlay") !== true) fail("Use overlay=true");
        limits = {
          line: num(get("max_lines_count", 50)),
          box: num(get("max_boxes_count", 50)),
        };
        if (
          Object.values(limits).some(
            (n) => !Number.isInteger(n) || n < 1 || n > 500,
          )
        )
          fail("Drawing limits must be 1–500");
        return str(first());
      }
      if (k.startsWith("input.")) {
        const v = first();
        if (args.has("options") && !arr(get("options")).includes(v))
          fail("Invalid input option");
        if (
          k === "input.int" &&
          (num(v) < num(get("minval", -Infinity)) ||
            num(v) > num(get("maxval", Infinity)))
        )
          fail("Invalid input range");
        return v;
      }
      if (k === "color.new") {
        const a = num(get("transp"));
        if (a < 0 || a > 100) fail("Invalid transparency");
        return (
          str(first()).slice(0, 7) +
          Math.round((100 - a) * 2.55)
            .toString(16)
            .padStart(2, "0")
        );
      }
      if (k === "time") {
        const session = str(get("session"));
        const match =
          /^([01]\d|2[0-3])([0-5]\d)-([01]\d|2[0-3])([0-5]\d)(?::([1-7]+))?$/.exec(
            session,
          );
        if (!match || first() !== "1")
          fail("Expected a one-minute HHMM-HHMM session");
        const t = num(getTime(s)),
          [y, m, d, h, i] = clock.fields(t, str(get("timezone")));
        const start = +match[1] * 60 + +match[2],
          end = +match[3] * 60 + +match[4],
          min = h * 60 + i;
        if (end <= start) fail("Overnight sessions not supported");
        const day = Date.UTC(y, m - 1, d);
        const key = session + "|" + str(get("timezone"));
        let state = sessions.get(key);
        if (!state || state.day !== day) {
          if (sessions.size >= 32 && !state) fail("Session limit exceeded");
          state = { day, count: 0, expected: end - start, ended: false };
          sessions.set(key, state);
        }
        if (min >= end) state.ended = true;
        const inside =
          min >= start &&
          min < end &&
          (!match[5] ||
            match[5].includes(
              String(new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 1),
            ))
            ? t
            : NaN;
        if (Number.isFinite(inside)) state.count++;
        return inside;
      }
      if (k === "timestamp")
        return clock.stamp(
          str(first()),
          num(get("year")),
          num(get("month")),
          num(get("day")),
          num(get("hour")),
          num(get("minute")),
          num(get("second", 0)),
        );
      if (["year", "month", "dayofmonth"].includes(k))
        return clock.fields(num(first()), str(get("timezone")))[
          ["year", "month", "dayofmonth"].indexOf(k)
        ];
      if (k === "na") return Number.isNaN(first());
      if (k === "math.max" || k === "math.min")
        return (k === "math.max" ? Math.max : Math.min)(
          num(first()),
          num(get("b")),
        );
      if (k.startsWith("array.new_")) return [];
      if (k.startsWith("array.")) {
        const a = arr(first());
        if (k === "array.size") return a.length;
        if (k === "array.get")
          return a[num(get("index"))] ?? fail("Invalid index");
        if (k === "array.pop") return a.pop() ?? fail("Empty array");
        const v = get("value");
        if (a.length >= 5000 || Array.isArray(v))
          fail("Invalid array mutation");
        return a.push(v);
      }
      if (k.endsWith(".delete")) {
        const v = first();
        objects = objects.filter((x) => x !== v);
        return false;
      }
      const kind = k === "box.new" ? "box" : "line";
      if (get("xloc") !== "time") fail("Use xloc.bar_time");
      const points = keys.slice(0, 4).map((key) => num(get(key)));
      const mark: Mark = {
        kind,
        points,
        barTime: true,
        color: str(get(kind === "box" ? "border_color" : "color")),
        width: num(get("width", 1)),
        bg: kind === "box" ? str(get("bgcolor")) : undefined,
        dashed: get("style", "solid") === "dashed",
      };
      if (
        !points.every(Number.isFinite) ||
        ![mark.color, mark.bg].every(
          (c) => c === undefined || /^#[a-f0-9]{6}([a-f0-9]{2})?$/i.test(c),
        )
      )
        fail("Invalid drawing");
      if (objects.filter((x) => x.kind === kind).length >= limits[kind])
        objects.splice(
          objects.findIndex((x) => x.kind === kind),
          1,
        );
      objects.push(mark);
      return mark;
    };
  }
  function getTime(s: Env) {
    return s.get("time") ?? fail("time() requires a minute context");
  }
  if (!/^indicator\s*\(/.test(rows[0].text)) fail("Expected indicator");
  const header = read(expression(rows[0].text));
  const title = str(header(new Map()));
  type Action = (s: Env) => void;
  let cursor = 1;
  function block(indent: number): Action {
    if (indent > 80) fail("Block nesting limit");
    const actions: Action[] = [];
    while (cursor < rows.length && rows[cursor].indent >= indent) {
      const row = rows[cursor++];
      const action = atLine(row.line, (): Action => {
        if (row.indent !== indent) fail("Unexpected indentation");
        const text = row.text;
        const loop = text.match(/^for (\w+) = 0 to (.+)$/);
        if (loop || /^(if|while) /.test(text)) {
          const check = read(
            expression(loop ? loop[2] : text.slice(text.indexOf(" ") + 1)),
          );
          const child = block(indent + 4);
          return (s) => {
            if (loop) {
              const end = num(check(s));
              if (!Number.isInteger(end) || end > 5000)
                fail("Invalid loop bound");
              for (let i = 0; i <= end; i++) {
                charge();
                s.set(loop[1], i);
                child(s);
              }
            } else if (text.startsWith("if ")) {
              if (check(s)) child(s);
            } else
              while (check(s)) {
                charge();
                child(s);
              }
          };
        }
        const tuple = text.match(
          /^\[([\w, ]+)\]\s*=\s*(request\.security_lower_tf\(.+)$/,
        );
        if (tuple) {
          if (indent || line) fail("Use one global minute tuple");
          const names = tuple[1].split(",").map((x) => x.trim()),
            values = read(expression(tuple[2]));
          line = row.line;
          return (s) => {
            const a = arr(values(s));
            if (minutes.length && a.length !== names.length)
              fail("Tuple length mismatch");
            names.forEach((n, i) => s.set(n, a[i] ?? []));
          };
        }
        const decl = text.match(
          /^(?:var )?(?:(?:string|int|bool|float|box\[\]|line\[\]) )?(\w+)\s*(:?=)\s*(.+)$/,
        );
        const val = read(expression(decl ? decl[3] : text));
        return (s) => {
          const v = val(s);
          if (decl) {
            if (decl[2] === ":=" && !s.has(decl[1]))
              fail("Unknown variable " + decl[1]);
            s.set(decl[1], v);
          }
        };
      });
      actions.push((s) =>
        atLine(row.line, () => {
          charge();
          action(s);
        }),
      );
    }
    if (!actions.length) fail("Expected indented block");
    return (s) => {
      for (const act of actions) act(s);
    };
  }
  const execute = block(0);
  if (!line) fail("Expected a one-minute tuple");
  const info = {
    version,
    instructions: rows.length,
    orders: 0,
    warnings: [
      "Minute drawings · input defaults · recent confirmed minutes only",
    ],
  };
  return {
    kind: "indicator" as const,
    info,
    needs: chart
      ? [{ frame: "1m", symbol: chart.symbol, line, intrabar: true }]
      : [],
    run(bars: Bar[], options: Evaluation = {}): Compiled {
      sessions.clear();
      work = 0;
      objects = [];
      clock = calendar();
      minutes = [];
      if (bars.length) {
        if (!chart) fail("Select a chart");
        const end = options.tick
          ? options.tick.stamp / 1000
          : closeAt(bars.at(-1)!.time, chart.frame);
        const source =
          options.secondary?.find(
            (x) => x.frame === "1m" && x.symbol === chart.symbol,
          )?.bars ?? (chart.frame === "1m" ? bars : []);
        minutes = validated(source).filter((b) => b.time + 60 <= end);
        if (minutes.some((b) => b.time % 60)) fail("Misaligned minute history");
        if (!minutes.length) fail("No confirmed minute history at this time");
      }
      execute(new Map([["syminfo.tickerid", chart?.symbol ?? ""]]));
      for (const state of sessions.values())
        if (state.ended && state.count > 0 && state.count < state.expected)
          fail(
            "Incomplete one-minute session. Reload history before using the zones.",
          );
      return {
        title,
        kind: "indicator",
        info,
        overlay: true,
        plots: [],
        signals: [],
        alerts: [],
        visuals: {
          marks: objects,
          markers: [],
          fills: [],
          markerCalls: 0,
          drawingFrame: chart?.frame,
        },
      };
    },
  };
}
