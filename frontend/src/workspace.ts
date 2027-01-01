import {
  factory,
  palette,
  appearanceOf,
  chartTypes,
  grids,
} from "./appearance";
import {
  defaults,
  tools,
  style,
  validTemplate,
  validStudies,
  validFrame,
  symbols,
  type Look,
  type Study,
  type Template,
  type Pref,
  type Layout,
  type Cell,
} from "./domain";

export function expand(cells: Cell[]) {
  return defaults.cells.map((d, i) => cells[i] ?? d);
}
// Only exact legacy factory combinations are migrated. A member's edited
// chart colours, annotations, templates and account preferences are retained.
export function upgrade(body?: Partial<Pref>): Pref {
  const p = { ...defaults, ...body, ...appearanceOf(body) };
  if (!body?.schemaVersion) {
    const old = [
      ["#26a69a", "#ef5350"],
      ["#39c9a0", "#f2777e"],
    ].some(([u, d]) => u === p.up && d === p.down);
    const classic = palette(p.theme === "Light");
    if (old) {
      p.up = classic.up;
      p.down = classic.down;
    }
    if (
      ["#131722", "#0d1219", "#ffffff"].includes(p.bg) &&
      ["#232733", "#1a222c", "#eaf0f4"].includes(p.gridColor)
    ) {
      p.bg = classic.bg;
      p.gridColor = classic.gridColor;
    }
    if (!p.customBorder || !body?.border) {
      p.border = classic.border;
      p.customBorder = true;
    }
    p.downBorder = body?.customBorder ? p.border : classic.downBorder;
    if (!p.customWick || !body?.wick) {
      p.wick = classic.wick;
      p.customWick = true;
    }
    p.downWick = body?.customWick ? p.wick : classic.downWick;
    Object.assign(p, {
      axisColor: classic.axisColor,
      lineColor: classic.lineColor,
      crossColor: classic.crossColor,
      axisBorder: classic.axisBorder,
    });
    if (p.style.color === "#82e8cf")
      p.style = { ...p.style, color: style.color };
  }
  if (body && body.showFavorites === undefined && !body.favoriteTools?.length)
    p.favoriteTools = defaults.favoriteTools;
  if (
    body &&
    body.showFavorites === undefined &&
    body.favFrames?.join(",") === "1m,5m,15m,1h,4h,1d"
  )
    p.favFrames = defaults.favFrames;
  p.toolStyles = Object.fromEntries(
    Object.entries(p.toolStyles ?? {}).filter(
      ([key, setting]) =>
        tools.includes(key) &&
        validTemplate({ kind: "drawing", title: key, body: setting }) &&
        (!setting.frame || validFrame(setting.frame)),
    ),
  );
  p.schemaVersion = 2;
  p.cells = expand(p.cells);
  if (!grids.includes(p.count)) p.count = 1;
  return p;
}
function study(name: string, n: number): Study {
  return {
    name,
    n,
    slow: 26,
    smooth: 3,
    factor: 2,
    show: true,
    frame: "",
    id: "dx-" + name + "-" + n,
    color: "#929292",
  };
}
function look(
  title: string,
  patch: Partial<Look["appearance"]> = {},
  studies: Study[] = [],
  type = "Candles",
): Look {
  return { title, appearance: { ...factory, ...patch }, studies, style, type };
}
export const presets = [
  look("Dominion X Signature"),
  look("Pure Black", { grid: false, bg: "#000000", axisColor: "#ffffff" }),
  look("Pure White", { ...palette(true), theme: "Light", grid: false }),
  look("Monochromatic Minimal", {
    grid: false,
    showMove: false,
    studyNames: false,
    showVenue: false,
    countdown: false,
    navigation: false,
  }),
  look("Classic Candlestick", {
    gridVertical: false,
    bg: "#111111",
    gridColor: "#292929",
  }),
  look("Scalping", { showQuotes: true, showExtremes: true, rightSpace: 12 }, [
    study("EMA", 9),
    study("EMA", 21),
  ]),
  look("Intraday", { previousClose: true, separators: true }, [
    study("EMA", 20),
    study("RSI", 14),
  ]),
  look("Swing Trading", { mode: "Log", marginTop: 16 }, [
    study("SMA", 50),
    study("SMA", 200),
  ]),
  look("Price Action", {
    grid: false,
    showExtremes: true,
    previousClose: true,
  }),
  look("Technical Analysis", { studyValues: true }, [
    study("Bollinger Bands", 20),
    study("RSI", 14),
  ]),
  look("Multi-Timeframe Analysis", { studyValues: true, separators: true }, [
    { ...study("EMA", 20), frame: "4h" },
    { ...study("SMA", 50), frame: "1d" },
  ]),
];
export function appearanceSnapshot(p: Pref, cell: Cell, title: string): Look {
  return {
    title,
    type: cell.type,
    appearance: appearanceOf(p),
    studies: cell.studies,
    style: p.style,
  };
}
export function applyLook(p: Pref, i: number, look: Look): Partial<Pref> {
  return {
    ...appearanceOf(look.appearance, true),
    style: look.style,
    cells: p.cells.map((c, k) =>
      i === k
        ? {
            ...c,
            type: look.type,
            studies: look.studies.map((s) => ({ ...s })),
          }
        : c,
    ),
  };
}
export function layoutPatch(b: Layout): Partial<Pref> {
  return {
    cells: expand(b.cells),
    count: b.count,
    arrangement: b.arrangement ?? "Grid",
  };
}
function allowed(o: unknown, keys: string[]) {
  if (
    !o ||
    typeof o !== "object" ||
    Array.isArray(o) ||
    Object.keys(o).some((k) => !keys.includes(k))
  )
    throw Error("Unknown field");
}
function checkedStudies(x: unknown) {
  if (!validStudies(x) || new Set(x.map((s) => s.id)).size !== x.length)
    throw Error("Invalid indicators");
  for (const s of x) {
    allowed(s, [
      "id",
      "name",
      "n",
      "slow",
      "smooth",
      "factor",
      "frame",
      "color",
      "show",
      "source",
      "width",
      "dash",
      "pane",
      "visibleFrame",
    ]);
    if (!s.id || s.id.length > 80) throw Error("Invalid study ID");
  }
  return x;
}
export function checkedTemplate(t: Template) {
  if (!validTemplate(t)) throw Error("Invalid template");
  if (t.kind === "layout") {
    const layout = t.body as Layout;
    allowed(layout, ["cells", "count", "arrangement"]);
    for (const cell of layout.cells) {
      allowed(cell, ["symbol", "type", "frame", "studies"]);
      checkedStudies(cell.studies);
    }
  } else if (t.kind === "drawing")
    allowed(t.body, [...Object.keys(style), "detail"]);
  else checkedStudies(t.body);
  return t;
}
export function decodeTemplate(text: string): Look | Template {
  if (text.length > 250000) throw Error("Template too large");
  const file = JSON.parse(text);
  allowed(file, ["version", "template"]);
  if (file.version !== 2) throw Error("Unknown version");
  const t = file.template;
  if (
    typeof t?.title !== "string" ||
    !t.title.trim() ||
    t.title.length > 64 ||
    /[\u0000-\u001f]/.test(t.title)
  )
    throw Error("Invalid name");
  if (Object.hasOwn(t, "appearance")) {
    allowed(t, ["title", "appearance", "style", "type", "studies", "favorite"]);
    allowed(t.appearance, Object.keys(factory));
    if (!chartTypes.includes(t.type)) throw Error("Invalid type");
    checkedTemplate({ kind: "drawing", title: t.title, body: t.style });
    return {
      title: t.title,
      appearance: appearanceOf(t.appearance, true),
      style: t.style,
      type: t.type,
      studies: checkedStudies(t.studies),
    };
  }
  allowed(t, ["title", "kind", "body", "favorite", "tool"]);
  if (t.tool !== undefined && (t.kind !== "drawing" || !tools.includes(t.tool)))
    throw Error("Invalid tool");
  return checkedTemplate({
    ...(t.tool ? { tool: t.tool } : {}),
    kind: t.kind,
    title: t.title,
    body: t.body,
  });
}
export function download(name: string, body: unknown) {
  const href = URL.createObjectURL(
    new Blob([JSON.stringify(body, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
export function recentList(a: string[], s: string, kind: "symbol" | "frame") {
  return [s, ...a.filter((v) => v !== s)]
    .filter((x) => (kind === "symbol" ? symbols.includes(x) : validFrame(x)))
    .slice(0, 6);
}
