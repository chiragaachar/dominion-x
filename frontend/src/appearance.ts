// A whitelist shared by the settings editor, snapshots and schema migration.
export const chartTypes = [
  "Candles",
  "Hollow candles",
  "Heikin Ashi",
  "OHLC bars",
  "HLC bars",
  "High-low",
  "Line",
  "Line with markers",
  "Step line",
  "Area",
  "Baseline",
];
export const grids = [1, 2, 3, 4, 6, 8, 9, 12, 16];
export const sources = ["Close", "Open", "High", "Low", "HL2", "HLC3", "OHLC4"];
export function sourceValue(
  b: { open: number; high: number; low: number; close: number },
  source?: string,
) {
  switch (source) {
    case "Open":
      return b.open;
    case "High":
      return b.high;
    case "Low":
      return b.low;
    case "HL2":
      return (b.high + b.low) / 2;
    case "HLC3":
      return (b.high + b.low + b.close) / 3;
    case "OHLC4":
      return (b.open + b.high + b.low + b.close) / 4;
    default:
      return b.close;
  }
}
export function palette(light: boolean) {
  const fg = light ? "#000000" : "#ffffff";
  return {
    upAlpha: 100,
    downAlpha: 100,
    borderAlpha: 100,
    downBorderAlpha: 100,
    wickAlpha: 100,
    downWickAlpha: 100,
    bg: light ? "#ffffff" : "#000000",
    gridColor: light ? "#ededed" : "#171717",
    up: "#ffffff",
    down: "#000000",
    border: fg,
    downBorder: light ? fg : "#c8c8c8",
    wick: fg,
    downWick: fg,
    axisColor: light ? "#525252" : "#a0a0a0",
    crossColor: light ? "#525252" : "#a0a0a0",
    lineColor: fg,
    axisBorder: light ? "#d4d4d4" : "#292929",
  };
}
export const factory = {
  theme: "Dark",
  ...palette(false),
  grid: true,
  separators: false,
  mode: "Linear",
  customWick: true,
  customBorder: true,
  bodies: true,
  borders: true,
  wicks: true,
  source: "Close",
  lastPrice: true,
  previousColor: false,
  pricePlus: true,
  alertLines: true,
  activeAlerts: true,
  bidCards: true,
  longTitle: true,
  watermarkFrame: true,
  symbolIcon: true,
  indicatorOpacity: 65,
  showQuotes: false,
  previousClose: false,
  countdown: true,
  priceStyle: "Dotted",
  priceWidth: 1,
  pricePrecision: -1,
  statusLine: true,
  showSymbol: true,
  showVenue: true,
  showOHLC: true,
  showMove: true,
  showVolume: false,
  studyNames: true,
  studyArgs: true,
  studyValues: false,
  scaleSide: "Right",
  axisSize: 11,
  marginTop: 10,
  marginBottom: 12,
  priceLabels: true,
  studyLabels: false,
  invert: false,
  scaleBorder: false,
  scaleVisible: true,
  scaleLock: false,
  showTime: true,
  showSeconds: true,
  gridVertical: true,
  gridHorizontal: true,
  crosshair: "Free",
  crossStyle: "Dashed",
  crossWidth: 1,
  crossLabels: true,
  watermark: false,
  watermarkOpacity: 9,
  navigation: true,
  rightSpace: 6,
  lineWidth: 2,
  lineStyle: "Solid",
  brandSnapshot: true,
  showExtremes: false,
};
export type Appearance = typeof factory;
export const lines = ["Solid", "Dashed", "Dotted"];
export const choices: Partial<Record<keyof Appearance, string[]>> = {
  theme: ["Dark", "Light", "System"],
  mode: ["Linear", "Log", "Percentage", "Indexed to 100"],
  scaleSide: ["Right", "Left"],
  priceStyle: lines,
  crossStyle: lines,
  lineStyle: lines,
  source: sources,
  crosshair: ["Free", "Magnet", "Hidden"],
};
export const limits: Partial<Record<keyof Appearance, [number, number]>> = {
  upAlpha: [0, 100],
  downAlpha: [0, 100],
  borderAlpha: [0, 100],
  downBorderAlpha: [0, 100],
  wickAlpha: [0, 100],
  downWickAlpha: [0, 100],
  indicatorOpacity: [0, 100],
  marginTop: [0, 40],
  marginBottom: [0, 40],
  axisSize: [9, 18],
  priceWidth: [1, 4],
  crossWidth: [1, 4],
  lineWidth: [1, 4],
  rightSpace: [0, 60],
  watermarkOpacity: [1, 50],
  pricePrecision: [-1, 10],
};
export function appearanceOf(value: unknown, strict = false): Appearance {
  const out = { ...factory };
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    if (strict) throw Error("Invalid chart settings");
    return out;
  }
  for (const k of Object.keys(out) as (keyof Appearance)[]) {
    if (!Object.hasOwn(value, k)) continue;
    const v = (value as Appearance)[k],
      range = limits[k],
      set = choices[k];
    if (
      typeof v === typeof out[k] &&
      (set
        ? set.includes(String(v))
        : range
          ? Number.isInteger(v) &&
            Number(v) >= range[0] &&
            Number(v) <= range[1]
          : typeof v === "string"
            ? /^#[\da-f]{6}$/i.test(v)
            : typeof v === "boolean")
    ) {
      Object.assign(out, { [k]: v });
    } else if (strict) throw Error("Invalid " + k);
  }
  return out;
}
export function effective(settings: Appearance, systemLight: boolean) {
  if (settings.theme !== "System") return settings;
  const old = palette(false),
    next = palette(systemLight);
  // The system profile stores the dark palette plus explicit overrides.
  for (const k of Object.keys(old) as (keyof typeof old)[])
    if (settings[k] !== old[k]) Object.assign(next, { [k]: settings[k] });
  return { ...settings, ...next, theme: systemLight ? "Light" : "Dark" };
}
export function lineStyle(v: string) {
  return v === "Solid" ? 0 : v === "Dotted" ? 1 : 2;
}

export const studioGray = {
  ...palette(true),
  bg: "#b7b7b7",
  gridColor: "#a4a4a4",
  axisColor: "#171717",
  crossColor: "#202020",
  axisBorder: "#a0a0a0",
  watermark: true,
  watermarkOpacity: 10,
  rightSpace: 28,
  grid: true,
};

// Only shorten the visible price scale. Never quantize a tick, drawing, or alert to this string.
export function axisPrice(price: number, precision: number) {
  const digits = Math.max(0, Math.min(3, precision));
  const label = price.toFixed(digits);
  return digits === 3 && label.endsWith("0") ? label.slice(0, -1) : label;
}
