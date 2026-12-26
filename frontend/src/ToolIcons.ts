import {
  createLucideIcon,
  type LucideIcon,
  Crosshair,
  Move,
  Eraser,
  ArrowUpRight,
  ArrowRight,
  ArrowBigUp,
  ArrowBigDown,
  Circle,
  Radius,
  Triangle,
  Square,
  RectangleHorizontal,
  Diamond,
  Highlighter,
  Brush,
  Pencil,
  Type,
  StickyNote,
  MessageSquare,
  MessageCircle,
  MapPin,
  Flag,
  Tag,
  Star,
  Heart,
  Check,
  X,
  Table2,
  Signpost,
  AlignHorizontalSpaceAround,
  Waves,
  Grid3X3,
  ChartCandlestick,
  ChartSpline,
  ChartNoAxesCombined,
  MoveVertical,
  MoveHorizontal,
  Box,
  ChartScatter,
  Spline,
  CornerUpRight,
  ChartArea,
  TrendingUp,
  CircleDashed,
  ChartNoAxesGantt,
  MousePointer2,
  Pentagon,
  SquareDashed,
  CalendarDays,
  Cross,
  ChartLine,
} from "lucide-react";
import { forks, patternLabels } from "./toolkit";
const icon = (name: string, d: string, points: number[][] = []) =>
  createLucideIcon("DX" + name, [
    ["path", { d, key: "line" }],
    ...points.map(
      ([cx, cy], i) =>
        ["circle", { cx, cy, r: 1.7, key: "p" + i }] as [
          "circle",
          { cx: number; cy: number; r: number; key: string },
        ],
    ),
  ]);
const position = (long: boolean) =>
  icon(
    long ? "Long" : "Short",
    "M6 3h15M3 12h18M6 21h15" +
      (long
        ? "M10 5v5h4"
        : "M14 14h-3a1.25 1.25 0 0 0 0 2.5h2a1.25 1.25 0 0 1 0 2.5h-3"),
    [
      [4, 3],
      [4, 21],
    ],
  );
const fib = icon("Levels", "M6 4h15M3 9h15M6 15h15M3 20h15", [
  [4, 4],
  [20, 9],
  [4, 15],
  [20, 20],
]);
const line = icon("Trend", "M5.3 18.7L18.7 5.3", [
  [4, 20],
  [20, 4],
]);
const harmonic = icon("Harmonic", "M3 19 7 4 17 14 20 5 3 19M7 4l5 16 8-15", [
  [3, 19],
  [7, 4],
  [12, 20],
  [20, 5],
  [17, 14],
]);
const fork = icon("Fork", "M3 21 20 4M4 12l8 8M4 12l9-9M12 20l9-9", [
  [4, 12],
  [12, 20],
]);
const fan = icon("Fan", "M3 21V3M3 21 11 3M3 21 21 3M3 21l18-8M3 21h18");
const channel = icon("Channel", "M3 12 19 3M5 21l16-9M4 16.5l16-9", [
  [3, 12],
  [19, 3],
  [5, 21],
]);
const path = icon("Path", "M3 19 9 9l5 6 7-11m-6 1 6-1v6", [
  [3, 19],
  [9, 9],
  [14, 15],
]);
const glyphs: Record<string, LucideIcon> = {
  Cursor: icon("Crosshair", "M12 2v7m0 6v7M2 12h7m6 0h7"),
  Select: MousePointer2,
  Eraser,
  "Long position": position(true),
  "Short position": position(false),
  "Trend line": line,
  Ray: icon("Ray", "M5 18 22 3", [
    [4, 19],
    [14, 10],
  ]),
  "Extended line": icon("Extended", "M2 22 22 2", [
    [7, 17],
    [17, 7],
  ]),
  "Horizontal line": icon("H", "M2 12h8m4 0h8", [[12, 12]]),
  "Horizontal ray": icon("HR", "M5 12h17", [[3, 12]]),
  "Vertical line": icon("V", "M12 2v8m0 4v8", [[12, 12]]),
  "Cross line": Crosshair,
  "Info line": ChartLine,
  "Trend angle": CornerUpRight,
  "Parallel channel": channel,
  "Flat channel": ChartArea,
  "Disjoint channel": ChartNoAxesCombined,
  "Regression trend": ChartScatter,
  "Fib retracement": fib,
  "Fib extension": ChartNoAxesGantt,
  "Fib channel": channel,
  "Fib time zones": AlignHorizontalSpaceAround,
  "Fib fan": fan,
  "Trend-based Fib time": CalendarDays,
  "Fib circles": Radius,
  "Fib spiral": icon(
    "Spiral",
    "M20 20C1 24-3 4 11 3c13-1 13 14 4 14-8 0-7-9-1-8 4 1 1 6-1 3",
  ),
  "Fib arcs": CircleDashed,
  "Fib wedge": fan,
  Pitchfan: fan,
  "Gann box": Grid3X3,
  "Gann fan": fan,
  "Gann square": Box,
  "Gann square fixed": SquareDashed,
  "Cyclic lines": AlignHorizontalSpaceAround,
  "Time cycles": Waves,
  "Sine line": ChartSpline,
  "Position forecast": TrendingUp,
  "Bars pattern": ChartCandlestick,
  "Ghost feed": ChartCandlestick,
  Sector: Radius,
  "Anchored VWAP": ChartLine,
  "Price range": MoveVertical,
  "Date range": MoveHorizontal,
  "Date and price range": Move,
  Brush,
  Freehand: Pencil,
  Highlighter,
  Arrow: ArrowRight,
  "Arrow marker": ArrowUpRight,
  "Arrow mark up": ArrowBigUp,
  "Arrow mark down": ArrowBigDown,
  Rectangle: icon("Rectangle", "M5 4h14M4 6v12M20 6v12M5 20h14", [
    [4, 4],
    [20, 4],
    [4, 20],
    [20, 20],
  ]),
  "Rotated rectangle": Diamond,
  Path: path,
  Circle,
  Ellipse: icon("Ellipse", "M2 12a10 6 0 1 0 20 0 10 6 0 1 0-20 0"),
  Polyline: Pentagon,
  Triangle,
  Arc: icon("Arc", "M2 18Q12-8 22 18", [
    [2, 18],
    [22, 18],
  ]),
  Curve: Spline,
  "Double curve": ChartSpline,
  Text: Type,
  Note: StickyNote,
  "Price note": Tag,
  Pin: MapPin,
  Table: Table2,
  Callout: MessageSquare,
  Comment: MessageCircle,
  "Price label": RectangleHorizontal,
  Signpost,
  "Flag mark": Flag,
  "Star mark": Star,
  "Heart mark": Heart,
  "Check mark": Check,
  "Cross mark": X,
  "Diamond mark": Diamond,
  "Head and shoulders": icon("HS", "M2 20 5 10l3 5 4-12 4 12 3-5 3 10M4 16h16"),
  "Triangle pattern": Triangle,
};
export function toolIcon(tool: string) {
  if (forks.includes(tool)) return fork;
  if (tool.startsWith("Elliott")) return path;
  return (
    glyphs[tool] ?? (Object.hasOwn(patternLabels, tool) ? harmonic : Square)
  );
}
