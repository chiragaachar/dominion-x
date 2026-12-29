import { tokenizer, parseExpressionAt, type Expression } from "acorn";
type Value = string | number | boolean;
export type ScriptOptions = {
  hidden?: boolean;
  frame?: string;
  boxes?: boolean;
  lines?: boolean;
  status?: boolean;
  inputs?: Record<string, Value>;
};
export type Field = {
  key: string;
  label: string;
  type: string;
  group: string;
  value: Value;
  min?: number;
  max?: number;
  step?: number;
  choices?: string[];
  start: number;
  end: number;
};
const colors: Record<string, string> = {
  "color.red": "#f23645",
  "color.green": "#4caf50",
  "color.black": "#000000",
  "color.white": "#ffffff",
  "color.gray": "#787b86",
  "color.blue": "#2962ff",
};
const sources = [
  "close",
  "open",
  "high",
  "low",
  "hl2",
  "hlc3",
  "ohlc4",
  "hlcc4",
];
const hex = /^#[a-f0-9]{6}([a-f0-9]{2})?$/i;
const session = /^([01]\d|2[0-3])[0-5]\d-([01]\d|2[0-3])[0-5]\d(:[1-7]+)?$/;
function color(value: string): string | undefined {
  if (hex.test(value)) return value;
  if (Object.hasOwn(colors, value)) return colors[value];
  const match = /^color\.new\(\s*([\w.#]+)\s*,\s*(\d+)\s*\)$/.exec(value);
  const base = match && color(match[1]);
  if (match && base && +match[2] <= 100)
    return (
      base.slice(0, 7) +
      Math.round((255 * (100 - Number(match[2]))) / 100)
        .toString(16)
        .padStart(2, "0")
    );
}
// Inspect literal input declarations without running a script or rewriting its saved source.
export function inputFields(source: string) {
  const fields: Field[] = [];
  if (source.length > 12000) return fields;
  const masked = source.replace(
    /"([^"\\]|\\.)*"|'([^'\\]|\\.)*'|\/\/[^\n]*|#[\da-f]{6,8}/gi,
    (v) => (v.startsWith("#") ? "_" + v.slice(1) : v),
  );
  for (const m of masked.matchAll(
    /"([^"\\]|\\.)*"|'([^'\\]|\\.)*'|\/\/[^\n]*|\binput(?:\.(int|float|source|string|session|bool|color))?\s*(?=\()/g,
  )) {
    if (!m[0].startsWith("input")) continue;
    try {
      let depth = 0,
        end = 0;
      for (const token of tokenizer(masked.slice(m.index), {
        ecmaVersion: 2022,
      })) {
        if (token.type.label === "(") depth++;
        if (token.type.label === ")" && --depth === 0) {
          end = m.index! + token.end;
          break;
        }
      }
      if (!end) continue;
      const node = parseExpressionAt(masked.slice(0, end), m.index!, {
        ecmaVersion: 2022,
      });
      if (node.type !== "CallExpression") continue;
      const args = new Map<string, Expression>();
      const keys = ["defval", "title", "minval", "maxval", "step"];
      node.arguments.forEach((arg, i) => {
        if (
          arg.type === "AssignmentExpression" &&
          arg.left.type === "Identifier"
        )
          args.set(arg.left.name, arg.right);
        else if (arg.type !== "SpreadElement") args.set(keys[i], arg);
      });
      const raw = args.get("defval");
      if (!raw) continue;
      const literal = (key: string) => {
        const a = args.get(key);
        return a?.type === "Literal" ? a.value : undefined;
      };
      const number = (key: string) => {
        const v = literal(key);
        return typeof v === "number" ? v : undefined;
      };
      const text = source.slice(raw.start, raw.end);
      const type =
        m[3] ||
        (typeof literal("defval") === "boolean"
          ? "bool"
          : sources.includes(text)
            ? "source"
            : "float");
      let value = literal("defval");
      if (type === "color")
        value = color(typeof value === "string" ? value : text);
      if (type === "source") value = text;
      if (
        raw.type === "UnaryExpression" &&
        raw.operator === "-" &&
        Number.isFinite(Number(text))
      )
        value = Number(text);
      if (
        typeof value !== "string" &&
        typeof value !== "number" &&
        typeof value !== "boolean"
      )
        continue;
      const list = args.get("options");
      const choices =
        type === "source"
          ? sources
          : list?.type === "ArrayExpression"
            ? list.elements.flatMap((a) =>
                a?.type === "Literal" && typeof a.value === "string"
                  ? [a.value]
                  : [],
              )
            : undefined;
      const label = String(literal("title") ?? "Input " + (fields.length + 1));
      const f = {
        key: fields.length + "-" + label,
        label,
        group: String(literal("group") ?? "Inputs"),
        type,
        value,
        min: number("minval"),
        max: number("maxval"),
        step: number("step"),
        choices,
        start: raw.start,
        end: raw.end,
      };
      if (valid(f, value)) fields.push(f);
    } catch {
      continue;
    }
  }
  return fields;
}
export function valid(f: Field, v: Value) {
  if (f.type === "bool") return typeof v === "boolean";
  if (["float", "int"].includes(f.type))
    return (
      typeof v === "number" &&
      Number.isFinite(v) &&
      (f.type !== "int" || Number.isInteger(v)) &&
      v >= (f.min ?? -Infinity) &&
      v <= (f.max ?? Infinity)
    );
  if (typeof v !== "string" || v.length > 256 || /[\r\n]/.test(v)) return false;
  if (f.type === "color") return hex.test(v);
  if (f.type === "session") return session.test(v);
  return f.choices ? f.choices.includes(v) : f.type === "string";
}
export function configuredSource(
  source: string,
  values?: ScriptOptions["inputs"],
) {
  if (!values) return source;
  for (const f of inputFields(source).reverse()) {
    const v = values[f.key];
    if (!valid(f, v)) continue;
    const token = f.type === "source" ? String(v) : JSON.stringify(v);
    source = source.slice(0, f.start) + token + source.slice(f.end);
  }
  return source;
}
