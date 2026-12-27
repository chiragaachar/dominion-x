import type { CallExpression, Expression } from "acorn";
import type { Machine, Slot } from "./runtime";

export type Marker = {
  index: number;
  price: number;
  placement: string;
  glyph: string;
  text?: string;
  title?: string;
  color?: string;
  textColor?: string;
  size: number;
};
type Graphic = {
  barTime?: boolean;
  dashed?: boolean;
  kind: "line" | "box" | "label" | "cell";
  points: number[];
  color?: string;
  bg?: string;
  width: number;
  text?: string;
  position?: string;
};
type Fill = {
  a: number;
  b: number;
  color: string;
  colors?: string[];
  title?: string;
};
type Paint = {
  color: string;
  resolve?: (vector: (s: Slot) => number[]) => string[];
};
export type Visuals = {
  drawingFrame?: string;
  marks: Graphic[];
  fills: Fill[];
  markers: Marker[];
  markerCalls: number;
};
type Arg = (key: string) => Expression | undefined;
type Parser = {
  args: (node: CallExpression, keys: string[]) => Arg;
  read: (e?: Expression) => Slot;
  constant: (s: Slot) => number;
  literal: (e?: Expression) => string;
  name: (e?: Expression) => string;
  color: (e: Expression) => string;
  paint: (e: Expression) => Paint;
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
  private fills: (Fill & Paint)[] = [];
  private marks: Graphic[] = [];
  private markerCalls = 0;
  private markers: Marker[] = [];
  get hasMarkers() {
    return this.markerCalls > 0;
  }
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
    this.markers = [];
  }
  result(vector: (s: Slot) => number[]): Visuals {
    return {
      marks: [...this.marks, ...this.cells.values()],
      fills: this.fills.map(({ resolve, ...fill }) =>
        resolve ? { ...fill, colors: resolve(vector) } : fill,
      ),
      markers: this.markers,
      markerCalls: this.markerCalls,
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
    if (fn === "plotshape" || fn === "plotchar") {
      if (guard !== undefined || ++this.markerCalls > 8)
        invalid("Use up to eight global shape or character calls");
      const character = fn === "plotchar";
      const get = args(ast, [
        "series",
        "title",
        character ? "char" : "style",
        "location",
        "color",
        "offset",
        "text",
        "textcolor",
        "editable",
        "size",
      ]);
      if (get("editable")) invalid("Marker editing options are unsupported");
      if (get("offset") && constant(read(get("offset"))) !== 0)
        invalid("Only unshifted markers are supported");
      const title = get("title") ? literal(get("title")) : undefined;
      const series = read(get("series"));
      const placement = get("location")
        ? name(get("location"))
        : "location.abovebar";
      if (
        !/^location\.(abovebar|belowbar|top|bottom|absolute)$/.test(placement)
      )
        invalid("Unsupported marker location");
      const absolute = placement === "location.absolute";
      if (absolute && this.vm.modes.get(series) === "bool")
        invalid("Use a numeric absolute marker price");
      const dimension = get("size") ? name(get("size")) : "size.auto";
      const scale = [
        "size.auto",
        "size.tiny",
        "size.small",
        "size.normal",
        "size.large",
        "size.huge",
      ].indexOf(dimension);
      if (scale === -1) invalid("Unsupported marker size");
      const size = [10, 6, 9, 12, 16, 22][scale];
      let glyph: string;
      if (character) {
        const char = get("char") ? literal(get("char")) : "★";
        if ([...char].length !== 1) invalid("Use one plot character");
        glyph = "char:" + char;
      } else {
        glyph = get("style") ? name(get("style")) : "shape.xcross";
        if (
          !/^shape\.(cross|xcross|circle|diamond|square|triangleup|triangledown|arrowup|arrowdown|labelup|labeldown)$/.test(
            glyph,
          )
        )
          invalid("Unsupported marker shape");
      }
      const stroke = get("color"),
        ink = get("textcolor");
      const shade = stroke ? color(stroke) : undefined;
      const textColor = ink ? color(ink) : undefined;
      const text = get("text") ? literal(get("text")) : undefined;
      this.vm.emit((get, i, b) => {
        const v = get(series);
        if (!Number.isFinite(v) || (!absolute && !v)) return 0;
        this.markers.push({
          index: i,
          price: absolute
            ? v
            : placement === "location.abovebar"
              ? b.high
              : b.low,
          placement,
          glyph,
          size,
          color: shade,
          textColor,
          text,
          title,
        });
        if (this.markers.length > 500) this.markers.shift();
        return 0;
      });
      return true;
    }
    if (fn === "fill") {
      if (guard !== undefined || this.fills.length >= 4)
        invalid("Use up to four global fills");
      const get = args(ast, ["plot1", "plot2", "color", "title"]);
      const a = this.plots.get(name(get("plot1"))),
        b = this.plots.get(name(get("plot2"))),
        clr = get("color");
      if (!a || !b || a.kind !== b.kind || !clr)
        return invalid(
          "Fill requires two named plots or two horizontal levels and a colour",
        );
      this.fills.push({
        a: a.index,
        b: b.index,
        ...this.parse.paint(clr),
        ...(get("title") ? { title: literal(get("title")) } : {}),
      });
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
