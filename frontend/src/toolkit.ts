// Names are persisted in workspaces. Keep the existing identifiers stable.
export const patternLabels: Record<string, string[]> = {
  "XABCD pattern": ["X", "A", "B", "C", "D"],
  "Cypher pattern": ["X", "A", "B", "C", "D"],
  "Head and shoulders": ["", "LS", "", "Head", "", "RS", ""],
  "ABCD pattern": ["A", "B", "C", "D"],
  "Triangle pattern": ["A", "B", "C", "D", "E"],
  "Three drives pattern": ["", "1", "A", "2", "B", "3"],
  "Elliott impulse": ["0", "1", "2", "3", "4", "5"],
  "Elliott correction": ["0", "A", "B", "C"],
  "Elliott triangle": ["0", "A", "B", "C", "D", "E"],
  "Elliott double combination": ["0", "W", "X", "Y"],
  "Elliott triple combination": ["0", "W", "X", "Y", "X", "Z"],
};
export const strokes = ["Brush", "Freehand", "Highlighter"];
export const forks = [
  "Pitchfork",
  "Schiff pitchfork",
  "Modified Schiff pitchfork",
  "Inside pitchfork",
];
export const freePaths = ["Path", "Polyline", "Ghost feed"];
export const notes = [
  "Text",
  "Note",
  "Price note",
  "Callout",
  "Comment",
  "Signpost",
  "Table",
];
export const markers = [
  "Pin",
  "Flag mark",
  "Price label",
  "Arrow mark up",
  "Arrow mark down",
  "Star mark",
  "Check mark",
  "Cross mark",
  "Diamond mark",
  "Heart mark",
];
export const singles = [
  "Horizontal line",
  "Horizontal ray",
  "Vertical line",
  "Cross line",
  "Anchored VWAP",
  ...markers,
  ...notes.filter((x) => x !== "Callout"),
  ...strokes,
];
export const triples = [
  "Parallel channel",
  "Triangle",
  "Fib channel",
  "Flat channel",
  "Fib extension",
  "Long position",
  "Short position",
  "Rotated rectangle",
  "Arc",
  "Curve",
  "Fib wedge",
  "Trend-based Fib time",
  "Pitchfan",
  "Sector",
  "Bars pattern",
  ...forks,
];
export function anchorCount(t: string) {
  if (Object.hasOwn(patternLabels, t)) return patternLabels[t].length;
  if (singles.includes(t)) return 1;
  if (triples.includes(t)) return 3;
  if (t === "Double curve" || t === "Disjoint channel") return 4;
  return 2;
}
export type ToolGroup = { name: string; sections: Record<string, string[]> };
export const toolGroups: ToolGroup[] = [
  { name: "Pointer", sections: { Cursors: ["Cursor", "Select", "Eraser"] } },
  {
    name: "Line",
    sections: {
      Lines: [
        "Trend line",
        "Ray",
        "Info line",
        "Extended line",
        "Trend angle",
        "Horizontal line",
        "Horizontal ray",
        "Vertical line",
        "Cross line",
      ],
      Channels: [
        "Parallel channel",
        "Regression trend",
        "Flat channel",
        "Disjoint channel",
      ],
      Pitchforks: forks,
    },
  },
  {
    name: "Fibonacci",
    sections: {
      Fibonacci: [
        "Fib retracement",
        "Fib extension",
        "Fib channel",
        "Fib time zones",
        "Fib fan",
        "Trend-based Fib time",
        "Fib circles",
        "Fib spiral",
        "Fib arcs",
        "Fib wedge",
        "Pitchfan",
      ],
      Gann: ["Gann box", "Gann square fixed", "Gann square", "Gann fan"],
    },
  },
  {
    name: "Pattern",
    sections: {
      "Chart patterns": Object.keys(patternLabels).slice(0, 6),
      "Elliott waves": Object.keys(patternLabels).slice(6),
      Cycles: ["Cyclic lines", "Time cycles", "Sine line"],
    },
  },
  {
    name: "Measurement",
    sections: {
      Forecasting: [
        "Long position",
        "Short position",
        "Position forecast",
        "Bars pattern",
        "Ghost feed",
        "Sector",
      ],
      "Volume-based": ["Anchored VWAP"],
      Measures: ["Price range", "Date range", "Date and price range"],
    },
  },
  {
    name: "Shapes",
    sections: {
      Brushes: strokes,
      Arrows: ["Arrow marker", "Arrow", "Arrow mark up", "Arrow mark down"],
      Shapes: [
        "Rectangle",
        "Rotated rectangle",
        "Path",
        "Circle",
        "Ellipse",
        "Polyline",
        "Triangle",
        "Arc",
        "Curve",
        "Double curve",
      ],
    },
  },
  {
    name: "Text",
    sections: {
      "Text and notes": [
        "Text",
        "Note",
        "Price note",
        "Pin",
        "Table",
        "Callout",
        "Comment",
        "Price label",
        "Signpost",
        "Flag mark",
      ],
    },
  },
  { name: "Symbol", sections: { Symbols: markers.slice(5) } },
];
export const drawingNames = toolGroups
  .slice(1)
  .flatMap((g) => Object.values(g.sections).flat());
