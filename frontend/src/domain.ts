import { drawingNames } from "./toolkit";
import type { Program } from "./lab/model";
import type { Paper } from "./lab/simulation";
import {
  factory,
  chartTypes,
  grids,
  sources,
  lines,
  type Appearance,
} from "./appearance";
export const groups = {
  Metals: ["XAUUSD", "XAGUSD", "XAUUSD247"],
  Cryptocurrencies: ["BTCUSD", "ETHUSD"],
  "Forex majors": [
    "EURUSD",
    "GBPUSD",
    "USDJPY",
    "USDCHF",
    "USDCAD",
    "AUDUSD",
    "NZDUSD",
  ],
};
export const symbols = Object.values(groups).flat();
export const names = [
  "Gold / US Dollar",
  "Silver / US Dollar",
  "Gold / US Dollar · 7-day",
  "Bitcoin / US Dollar",
  "Ether / US Dollar",
  "Euro / US Dollar",
  "Pound / US Dollar",
  "US Dollar / Yen",
  "US Dollar / Swiss Franc",
  "US Dollar / Canadian Dollar",
  "Australian Dollar / US Dollar",
  "New Zealand Dollar / US Dollar",
];
export const frames =
  "1s 5s 10s 15s 30s 45s 1m 2m 3m 4m 5m 10m 15m 20m 30m 45m 1h 2h 3h 4h 6h 8h 12h 1d 2d 3d 1w 2w 1M 3M 6M 12M".split(
    " ",
  );
export type Bar = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
};
export type Quote = {
  symbol: string;
  price: number;
  ask?: number;
  stamp: number;
  digits: number;
  bar?: Bar;
};
export type Series = { name: string; values: number[]; hist?: boolean };
export const extraMA = [
  "ALMA",
  "KAMA",
  "RMA",
  "Moving Average Ribbon",
  "Linear Regression",
  "Moving Average Envelopes",
];
export const extraMomentum = [
  "Awesome Oscillator",
  "Accelerator Oscillator",
  "TRIX",
  "Chande Momentum Oscillator",
  "PPO",
  "Balance of Power",
  "True Strength Index",
  "Coppock Curve",
  "Ultimate Oscillator",
  "Know Sure Thing",
  "Fisher Transform",
];
export const extraVolatility = [
  "Bollinger Band Width",
  "Bollinger %B",
  "ATR Percentage",
  "Chandelier Exit",
  "Chaikin Volatility",
  "Historical Volatility",
];
export const extraVolume = [
  "VWMA",
  "Chaikin Money Flow",
  "Accumulation/Distribution",
  "Volume Oscillator",
  "Price Volume Trend",
  "Ease of Movement",
];
export const volumeStudies = [
  "Volume",
  "Volume MA",
  "VWAP",
  "OBV",
  "MFI",
  ...extraVolume,
];
export const usesSource = [
  "SMA",
  "EMA",
  "WMA",
  "DEMA",
  "TEMA",
  "SMMA",
  "HMA",
  "RSI",
  "MACD",
  "Stochastic RSI",
  "Momentum",
  "ROC",
  "Bollinger Bands",
  "Standard Deviation",
  "VWMA",
  ...extraMA,
  "PPO",
  "TRIX",
  "Chande Momentum Oscillator",
  "True Strength Index",
  "Bollinger Band Width",
  "Bollinger %B",
  "Coppock Curve",
  "Know Sure Thing",
  "Historical Volatility",
];
export const fixedPeriod = [
  "Volume",
  "OBV",
  "VWAP",
  "Parabolic SAR",
  "Balance of Power",
  "Accumulation/Distribution",
  "Price Volume Trend",
  "Awesome Oscillator",
  "Accelerator Oscillator",
  "Coppock Curve",
  "Ultimate Oscillator",
  "Know Sure Thing",
];
export const studies = [
  "SMA",
  "EMA",
  "WMA",
  "HMA",
  "DEMA",
  "TEMA",
  "SMMA",
  "RSI",
  "MACD",
  "Stochastic",
  "Stochastic RSI",
  "Momentum",
  "ROC",
  "CCI",
  "Williams %R",
  "Bollinger Bands",
  "ATR",
  "Keltner Channels",
  "Donchian Channels",
  "Standard Deviation",
  "ADX",
  "DMI",
  "Supertrend",
  "Ichimoku Cloud",
  "Parabolic SAR",
  "Aroon",
  "Volume",
  "Volume MA",
  "VWAP",
  "OBV",
  "MFI",
  ...extraMA,
  ...extraMomentum,
  ...extraVolatility,
  ...extraVolume,
];
export const overlays = [
  ...studies.slice(0, 7),
  ...extraMA,
  "VWMA",
  "Chandelier Exit",
  "Bollinger Bands",
  "Keltner Channels",
  "Donchian Channels",
  "Supertrend",
  "Ichimoku Cloud",
  "Parabolic SAR",
  "VWAP",
];
export type ScreenRule = {
  title: string;
  field: string;
  op: string;
  value: string;
  state: string;
  list: string;
  columns: string[];
  sort: string;
  desc: boolean;
};
export type Study = {
  id: string;
  name: string;
  n: number;
  slow: number;
  smooth: number;
  factor: number;
  color: string;
  frame: string;
  show: boolean;
  source?: string;
  width?: number;
  dash?: string;
  pane?: string;
  visibleFrame?: string;
};
export const tools = drawingNames;
export type PositionStyle = {
  targetColor: string;
  stopColor: string;
  textColor: string;
  targetFill: number;
  stopFill: number;
  accountSize: number;
  riskPercent: number;
  alwaysShow: boolean;
  showMetrics: boolean;
  showPrices: boolean;
};
export const positionDefaults: PositionStyle = {
  targetColor: "#d4d4d4",
  stopColor: "#737373",
  textColor: "#ffffff",
  targetFill: 30,
  stopFill: 38,
  accountSize: 10000,
  riskPercent: 1,
  alwaysShow: false,
  showMetrics: true,
  showPrices: true,
};
export function validPositionStyle(
  value: unknown,
): value is Partial<PositionStyle> {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.entries(value).every(([key, v]) => {
      if (["targetColor", "stopColor", "textColor"].includes(key))
        return typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
      if (["showMetrics", "showPrices", "alwaysShow"].includes(key))
        return typeof v === "boolean";
      if (typeof v !== "number" || !Number.isFinite(v)) return false;
      if (["targetFill", "stopFill"].includes(key))
        return Number.isInteger(v) && v >= 0 && v <= 100;
      if (key === "accountSize") return v > 0 && v <= 1e12;
      if (key === "riskPercent") return v > 0 && v <= 100;
      return false;
    })
  );
}
export type Detail = {
  position?: Partial<PositionStyle>;
  midline?: boolean;
  fill?: number;
  fillColor?: string;
  reverse?: boolean;
  prices?: boolean;
  percent?: boolean;
  trend?: boolean;
  labels?: boolean;
  textX?: "Left" | "Middle" | "Right";
  textY?: "Top" | "Middle" | "Bottom";
  align?: "Left" | "Center" | "Right";
  extension?: "None" | "Left" | "Right" | "Both";
  levelColors?: string[];
  disabled?: number[];
};
export function validDetail(value: Detail) {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.entries(value).every(([k, v]) => {
      switch (k) {
        case "position":
          return validPositionStyle(v);
        case "fill":
          return (
            typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 100
          );
        case "fillColor":
          return typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
        case "textX":
          return (
            typeof v === "string" && ["Left", "Middle", "Right"].includes(v)
          );
        case "textY":
          return (
            typeof v === "string" && ["Top", "Middle", "Bottom"].includes(v)
          );
        case "align":
          return (
            typeof v === "string" && ["Left", "Center", "Right"].includes(v)
          );
        case "extension":
          return (
            typeof v === "string" &&
            ["None", "Left", "Right", "Both"].includes(v)
          );
        case "levelColors":
          return (
            Array.isArray(v) &&
            v.length <= 35 &&
            v.every((c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c))
          );
        case "disabled":
          return (
            Array.isArray(v) &&
            v.length <= 35 &&
            v.every(
              (i) =>
                typeof i === "number" &&
                Number.isInteger(i) &&
                i >= 0 &&
                i < 35,
            )
          );
        default:
          return (
            [
              "reverse",
              "prices",
              "percent",
              "trend",
              "labels",
              "midline",
            ].includes(k) && typeof v === "boolean"
          );
      }
    })
  );
}
export type Style = {
  detail?: Detail;
  color: string;
  width: number;
  opacity: number;
  dash: string;
  label: string;
  size: number;
  levels: string;
};
export type Point = { t: number; p: number };
export type Shape = Style & {
  id: string;
  tool: string;
  points: Point[];
  locked: boolean;
  name?: string;
  group?: string;
  hidden?: boolean;
  frame?: string;
};
export type Cell = {
  symbol: string;
  frame: string;
  type: string;
  studies: Study[];
};
export type Layout = { cells: Cell[]; count: number; arrangement?: string };
export type Look = {
  title: string;
  appearance: Appearance;
  type: string;
  studies: Study[];
  style: Style;
  favorite?: boolean;
};
export type Template = {
  tool?: string;
  kind: "layout" | "indicators" | "drawing";
  title: string;
  body: Layout | Study[] | Style;
  favorite?: boolean;
};
export const style: Style = {
  color: "#a0a0a0",
  width: 2,
  opacity: 90,
  dash: "Solid",
  label: "",
  size: 13,
  levels: "0,0.236,0.382,0.5,0.618,0.786,1,1.618",
};
export const defaults = {
  schemaVersion: 2,
  programs: [] as Program[],
  links: {} as Record<number, string>,
  scriptOptions: {} as Record<string, import("./lab/inputs").ScriptOptions>,
  foldedStudies: {} as Record<number, boolean>,
  paper: {} as Record<string, Paper>,
  dockHeight: 330,
  cells: Array.from({ length: 16 }, (_, i) => ({
    symbol: symbols[i % symbols.length],
    frame: "15m",
    type: "Candles",
    studies: [] as Study[],
  })),
  count: 1,
  stars: ["XAUUSD", "BTCUSD", "EURUSD"],
  favFrames: ["1m", "3m", "5m", "15m", "30m", "1h", "4h", "1d", "1w", "1M"],
  favStudies: [] as string[],
  studyDefaults: {} as Record<string, Study>,
  ...factory,
  zone: "Asia/Kolkata",
  recentFrames: [] as string[],
  recentSymbols: [] as string[],
  favoriteTools: [
    "Fib retracement",
    "Trend line",
    "Long position",
    "Short position",
    "Rectangle",
    "Arrow",
    "Brush",
    "Measure",
  ] as string[],
  showFavorites: true,
  flatWatch: false,
  toolStyles: {} as Record<string, Style & { frame?: string }>,
  phoneFavoriteSpot: null as null | { x: number; y: number },
  phoneEditorSpot: null as null | { x: number; y: number },
  favoriteSpot: null as null | { x: number; y: number },
  editorSpot: null as null | { x: number; y: number },
  magnetMode: "Off",
  watchWidth: 333,
  lists: [] as { id: string; name: string; items: string[] }[],
  activeList: "",
  watchFields: "Change",
  screens: [] as ScreenRule[],
  arrangement: "Grid",
  keepDrawing: false,
  looks: [] as Look[],
  savedAppearance: null as Appearance | null,
  defaultLook: "",
  defaultLayout: "",
  defaultStudy: "",
  defaultDrawing: "",
  syncTime: true,
  syncFrame: false,
  syncSymbol: false,
  syncCross: true,
  draw: {} as Record<string, Shape[]>,
  templates: [] as Template[],
  style,
  displayName: "",
};
export type Pref = typeof defaults;
export function period(f: string) {
  return (
    Number(f.slice(0, -1)) *
    (
      { s: 1, m: 60, h: 3600, d: 86400, w: 604800, M: 2592000 } as Record<
        string,
        number
      >
    )[f.slice(-1)]
  );
}
// Common NY 17:00 trading-day alignment, independent of display timezone.
// Hourly historical source bars and live ticks must use the same boundaries.
const nyCalendar = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});
const nySessionCache = new Map<number, number>();
// Saved custom intervals, typed minutes and presets must use the same clock.
const sessionPresets = new Map(
  ["2h", "3h", "4h", "6h", "8h", "12h", "1d", "2d", "3d"].map(
    (f) => [period(f), f] as const,
  ),
);
export function canonicalFrame(f: string) {
  return sessionPresets.get(period(f)) ?? f;
}
function sessionGroup(day: number, days: number) {
  return day - (((day % days) + days) % days);
}
function nyParts(t: number) {
  const parts = nyCalendar.formatToParts(new Date(t * 1000));
  const num = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value);
  return {
    day: Date.UTC(num("year"), num("month") - 1, num("day")) / 86400000,
    hour: num("hour"),
  };
}
function nySessionDay(t: number) {
  const { day, hour } = nyParts(t);
  return day - (hour < 17 ? 1 : 0);
}
function nySessionStart(day: number) {
  const cached = nySessionCache.get(day);
  if (cached !== undefined) return cached;
  // At 17:00 New York the UTC offset is either four or five hours.
  // Resolve it from IANA timezone data, never from the device timezone.
  const candidate = day * 86400 + 21 * 3600;
  const result = nyParts(candidate).hour === 17 ? candidate : candidate + 3600;
  if (nySessionCache.size >= 4096) nySessionCache.clear();
  nySessionCache.set(day, result);
  return result;
}
export function bucket(t: number, f: string) {
  const n = +f.slice(0, -1),
    unit = f.slice(-1);
  if (unit === "M") {
    const d = new Date(t * 1000),
      i = d.getUTCFullYear() * 12 + d.getUTCMonth();
    return (
      Date.UTC(0 + Math.floor((i - (i % n)) / 12), (i - (i % n)) % 12, 1) / 1000
    );
  }
  const width = period(f);
  if (sessionPresets.has(width)) {
    const day = nySessionDay(t);
    if (width >= 86400) return nySessionStart(sessionGroup(day, width / 86400));
    const start = nySessionStart(day);
    return start + Math.floor((t - start) / width) * width;
  }
  const offset = unit === "w" ? 345600 : 0;
  return Math.floor((t - offset) / width) * width + offset;
}
export function closeAt(t: number, f: string) {
  if (f.endsWith("M")) {
    const d = new Date(t * 1000);
    d.setUTCMonth(d.getUTCMonth() + parseInt(f));
    return +d / 1000;
  }
  const width = period(f);
  if (sessionPresets.has(width)) {
    const day = nySessionDay(t);
    if (width >= 86400) {
      const days = width / 86400;
      return nySessionStart(sessionGroup(day, days) + days);
    }
    return Math.min(t + width, nySessionStart(day + 1));
  }
  return t + width;
}
export function applyTick(a: Bar[], q: Quote, f: string) {
  const time = bucket(q.stamp / 1000, f),
    b = a.at(-1),
    v = q.price,
    source = q.bar;
  if (b && b.time > time) return a;
  const high = Math.max(v, source?.high ?? v),
    low = Math.min(v, source?.low ?? v);
  if (b && b.time === time)
    return [
      ...a.slice(0, -1),
      {
        ...b,
        close: v,
        high: Math.max(b.high, high),
        low: Math.min(b.low, low),
      },
    ];
  return [...a, { time, open: source?.open ?? v, high, low, close: v }];
}
export function ha(bars: Bar[]) {
  let prev: Bar | undefined;
  return bars.map((b) => {
    const close = (b.open + b.high + b.low + b.close) / 4,
      open = prev ? (prev.open + prev.close) / 2 : (b.open + b.close) / 2;
    prev = {
      time: b.time,
      open,
      close,
      high: Math.max(b.high, close, open),
      low: Math.min(b.low, close, open),
    };
    return prev;
  });
}
export function stamp(t: number, zone: string, day = false) {
  return new Date(t * 1000).toLocaleString("en-GB", {
    timeZone: zone,
    ...(day ? { day: "2-digit", month: "short", year: "2-digit" } : {}),
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}
export function duration(sec: number) {
  return [
    Math.floor(sec / 3600),
    Math.floor(sec / 60) % 60,
    Math.floor(sec) % 60,
  ]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
export function sessions(now: number) {
  return [
    ["Sydney", "Australia/Sydney", 8, 17],
    ["Tokyo", "Asia/Tokyo", 9, 18],
    ["London", "Europe/London", 8, 17],
    ["New York", "America/New_York", 8, 17],
  ].map(([name, zone, open, end]) => {
    const fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: String(zone),
      hourCycle: "h23",
      hour: "2-digit",
      weekday: "short",
    });
    const active = (t: number) => {
      const parts = fmt.formatToParts(t);
      const hour = Number(parts.find((x) => x.type === "hour")!.value);
      return (
        !["Sat", "Sun"].includes(
          parts.find((x) => x.type === "weekday")!.value,
        ) &&
        hour >= +open &&
        hour < +end
      );
    };
    const on = active(now);
    let change = now - (now % 3600000) + 3600000;
    while (change - now < 4 * 86400000 && active(change) === on)
      change += 3600000;
    return { name: String(name), zone: String(zone), on, change };
  });
}
export function validFrame(f: string) {
  if (!/^[1-9]\d{0,3}[smhdwM]$/.test(f)) return false;
  if (f.endsWith("M")) return parseInt(f) <= 120;
  const seconds = period(f);
  if (seconds > 366 * 86400) return false;
  const sources = f.endsWith("s")
    ? [1, 5, 15]
    : [
        60,
        180,
        300,
        600,
        900,
        1800,
        3600,
        7200,
        14400,
        86400,
        ...(f.endsWith("w") ? [604800] : []),
      ];
  return sources.some((step) => seconds % step === 0 && seconds / step <= 500);
}
export function validStudies(x: unknown): x is Study[] {
  return (
    Array.isArray(x) &&
    x.length <= 20 &&
    x.every(
      (s) =>
        s &&
        studies.includes(s.name) &&
        typeof s.id === "string" &&
        [s.n, s.slow, s.smooth].every(
          (y) => Number.isInteger(y) && y >= 2 && y <= 500,
        ) &&
        Number.isFinite(s.factor) &&
        s.factor > 0 &&
        s.factor <= 100 &&
        /^#[\da-f]{6}$/i.test(s.color) &&
        typeof s.show === "boolean" &&
        (s.source === undefined || sources.includes(s.source)) &&
        (s.width === undefined ||
          (Number.isInteger(s.width) && s.width >= 1 && s.width <= 4)) &&
        (s.dash === undefined || lines.includes(s.dash)) &&
        (s.pane === undefined ||
          ["Auto", "On price", "Separate"].includes(s.pane)) &&
        (!s.visibleFrame || validFrame(s.visibleFrame)) &&
        (s.frame === "" || validFrame(s.frame)),
    )
  );
}
export function validTemplate(t: Template) {
  const b = t.body as Layout,
    style = t.body as Style;
  if (t.kind === "indicators") return validStudies(b);
  if (t.kind === "drawing")
    return (
      style &&
      /^#[\da-f]{6}$/i.test(style.color) &&
      [style.width, style.size, style.opacity].every(
        (x) => Number.isFinite(x) && x >= 0 && x <= 100,
      ) &&
      typeof style.label === "string" &&
      typeof style.levels === "string" &&
      style.levels.length < 256 &&
      (style.detail === undefined || validDetail(style.detail)) &&
      lines.includes(style.dash) &&
      style.width >= 1 &&
      style.width <= 12 &&
      style.size >= 8 &&
      style.size <= 48 &&
      style.label.length <= 1024
    );
  return (
    t.kind === "layout" &&
    b &&
    grids.includes(b.count) &&
    Array.isArray(b.cells) &&
    [8, 16].includes(b.cells.length) &&
    b.count <= b.cells.length &&
    (!b.arrangement || ["Grid", "Rows", "Columns"].includes(b.arrangement)) &&
    b.cells.every(
      (c) =>
        symbols.includes(c.symbol) &&
        validFrame(c.frame) &&
        chartTypes.includes(c.type) &&
        validStudies(c.studies),
    )
  );
}
