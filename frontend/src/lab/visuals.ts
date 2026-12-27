import type { CallExpression, Expression } from "acorn";
import type { Machine, Slot } from "./runtime";

type Graphic = {
  kind: "line" | "box" | "label" | "cell";
  points: number[];
  color?: string;
  bg?: string;
  width: number;
  text?: string;
  position?: string;
};
type Fill = { a: number; b: number; color: string };
export type Visuals = { marks: Graphic[]; fills: Fill[] };
type Arg = (key: string) => Expression | undefined;
type Parser = {
  args: (node: CallExpression, keys: string[]) => Arg;
  read: (e?: Expression) => Slot;
  constant: (s: Slot) => number;
  literal: (e?: Expression) => string;
  name: (e?: Expression) => string;
  color: (e: Expression) => string;
};
function invalid(s: string): never {
  throw Error(s);
}
export class VisualPlan {
  private plots = new Map<string, { index: number; kind: string }>();
  private tables = new Map<
    string,
    { cols: number; rows: number; position: string }
  >();
  private fills: Fill[] = [];
  private marks: Graphic[] = [];
  private cells = new Map<string, Graphic>();
  constructor(
    private vm: Machine,
    private parse: Parser,
  ) {}
  has(key: string) {
    return this.plots.has(key) || this.tables.has(key);
  }
  start() {
    this.marks = [];
    this.cells.clear();
  }
  result(): Visuals {
    return {
      marks: [...this.marks, ...this.cells.values()],
      fills: this.fills,
    };
  }
  declare(key: string, kind: string, index: number) {
    if (this.has(key)) invalid("Object already declared");
    this.plots.set(key, { kind, index });
  }
  table(key: string, e: CallExpression) {
    if (this.has(key) || this.tables.size >= 4)
      invalid("Use up to four distinct tables");
    const { args, name, read, constant } = this.parse;
    const get = args(e, ["position", "columns", "rows"]),
      position = name(get("position"));
    const cols = constant(read(get("columns"))),
      rows = constant(read(get("rows")));
    if (!/^position\.(top|bottom)_(left|right)$/.test(position))
      invalid("Use a corner table position");
    if (![cols, rows].every((n) => Number.isInteger(n) && n >= 1 && n <= 8))
      invalid("Table dimensions must be 1–8");
    if ([...this.tables.values()].some((t) => t.position === position))
      invalid("Select a different table corner");
    this.tables.set(key, { cols, rows, position });
  }
  handle(fn: string, ast: CallExpression, guard?: Slot) {
    const { args, name, read, literal, color, constant } = this.parse;
    if (fn === "fill") {
      if (guard !== undefined || this.fills.length >= 4)
        invalid("Use up to four global fills");
      const get = args(ast, ["plot1", "plot2", "color"]);
      const a = this.plots.get(name(get("plot1"))),
        b = this.plots.get(name(get("plot2"))),
        clr = get("color");
      if (!a || !b || a.kind !== b.kind || !clr)
        return invalid(
          "Fill requires two named plots or two horizontal levels and a colour",
        );
      this.fills.push({ a: a.index, b: b.index, color: color(clr) });
      return true;
    }
    const kind =
      fn === "box.new"
        ? "box"
        : fn === "line.new"
          ? "line"
          : fn === "label.new"
            ? "label"
            : fn === "table.cell"
              ? "cell"
              : undefined;
    if (!kind) return false;
    const keys =
      kind === "line"
        ? ["x1", "y1", "x2", "y2"]
        : kind === "box"
          ? ["left", "top", "right", "bottom"]
          : kind === "label"
            ? ["x", "y"]
            : ["column", "row"];
    const get = args(
      ast,
      kind === "cell"
        ? ["table_id", ...keys, "text", "text_color", "bgcolor"]
        : kind === "label"
          ? [...keys, "text", "color", "textcolor"]
          : kind === "line"
            ? [...keys, "color", "width"]
            : [...keys, "border_color", "border_width", "bgcolor"],
    );
    // Do not reinterpret positional Pine arguments belonging to a different signature.
    const positionalMax =
      kind === "cell" ? 4 : kind === "label" ? 3 : kind === "box" ? 6 : 4;
    if (
      ast.arguments.some(
        (a, i) => i >= positionalMax && a.type !== "AssignmentExpression",
      )
    )
      invalid("Specify drawing styles by name");
    const coords = keys.map((k) => read(get(k)));
    if (
      this.vm.modes.get(coords[0]) !== "int" ||
      (coords.length === 4 && this.vm.modes.get(coords[2]) !== "int")
    )
      invalid("Use integer bar indices");
    const widthArg = get(kind === "box" ? "border_width" : "width"),
      width = widthArg ? constant(read(widthArg)) : 1;
    if (!Number.isInteger(width) || width < 1 || width > 4)
      invalid("Line width must be 1–4");
    const stroke = get(
      kind === "box"
        ? "border_color"
        : kind === "label"
          ? "textcolor"
          : kind === "cell"
            ? "text_color"
            : "color",
    );
    const fill = get(kind === "label" ? "color" : "bgcolor");
    const ink = stroke ? color(stroke) : undefined,
      bg = fill ? color(fill) : undefined;
    const t =
      kind === "cell" ? this.tables.get(name(get("table_id"))) : undefined;
    if (kind === "cell" && !t)
      invalid("Declare a table before using its cells");
    const text = get("text");
    let fixed: string | undefined, dynamic: Slot | undefined;
    if (
      text?.type === "CallExpression" &&
      !text.optional &&
      text.callee.type !== "Super" &&
      name(text.callee) === "str.tostring"
    ) {
      dynamic = read(args(text, ["value"])("value"));
    } else if (text) fixed = literal(text);
    if ((kind === "label" || kind === "cell") && !text)
      invalid("Supply literal text or str.tostring(value)");
    this.vm.emit((get, i) => {
      if (guard !== undefined && !get(guard)) return 0;
      const points = coords.map((s) => get(s));
      if (!points.every(Number.isFinite)) return 0;
      const mark: Graphic = {
        kind,
        width,
        points,
        bg,
        color: ink,
        position: t?.position,
        text:
          dynamic === undefined
            ? fixed
            : Number.isFinite(get(dynamic))
              ? String(Number(get(dynamic).toPrecision(9)))
              : "NaN",
      };
      if (t) {
        const [c, r] = points;
        if (
          !Number.isInteger(c) ||
          !Number.isInteger(r) ||
          c < 0 ||
          c >= t.cols ||
          r < 0 ||
          r >= t.rows
        )
          invalid("Table cell outside declared dimensions");
        mark.points = [c, r, t.cols, t.rows];
        this.cells.set(t.position + "-" + c + "-" + r, mark);
      } else {
        if (points[0] > i || (points.length === 4 && points[2] > i))
          invalid("Only current or previous bar anchors are supported");
        this.marks.push(mark);
        if (this.marks.length > 100) this.marks.shift();
      }
      return 0;
    });
    return true;
  }
}
