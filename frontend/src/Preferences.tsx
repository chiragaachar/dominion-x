import { useMemo, useState } from "react";
import {
  Settings2,
  ChartCandlestick,
  AlignLeft,
  ChartNoAxesCombined,
  Grid2x2,
  RefreshCw,
} from "lucide-react";
import {
  appearanceOf,
  choices,
  limits,
  palette,
  factory,
  type Appearance,
} from "./appearance";
import { type Pref } from "./domain";
type Key = keyof Appearance;
const sections: [string, typeof Settings2, [Key, string][]][] = [
  [
    "Symbol",
    ChartCandlestick,
    [
      ["theme", "Theme"],
      ["source", "Line price source"],
      ["bodies", "Candle bodies"],
      ["borders", "Candle borders"],
      ["up", "Bullish body"],
      ["down", "Bearish body"],
      ["border", "Bullish border"],
      ["downBorder", "Bearish border"],
      ["wicks", "Candle wicks"],
      ["countdown", "Countdown"],
      ["wick", "Bullish wick"],
      ["downWick", "Bearish wick"],
      ["lineColor", "Line colour"],
      ["lineWidth", "Line width"],
      ["lineStyle", "Line style"],
      ["pricePrecision", "Decimals · −1 auto"],
      ["lastPrice", "Last price line"],
      ["showQuotes", "Live bid and ask"],
      ["priceStyle", "Price line style"],
      ["priceWidth", "Price line width"],
      ["previousClose", "Previous UTC close"],
      ["showExtremes", "Visible high and low"],
    ],
  ],
  [
    "Status line",
    AlignLeft,
    [
      ["statusLine", "Status line"],
      ["showSymbol", "Symbol"],
      ["showVenue", "Interval and source"],
      ["showOHLC", "OHLC"],
      ["showMove", "Bar change and %"],
      ["showVolume", "Tick volume"],
      ["studyNames", "Indicator titles"],
      ["studyArgs", "Parameters"],
      ["studyValues", "Indicator values"],
    ],
  ],
  [
    "Scales",
    ChartNoAxesCombined,
    [
      ["mode", "Scale"],
      ["scaleSide", "Price scale side"],
      ["axisSize", "Font size"],
      ["axisColor", "Label colour"],
      ["marginTop", "Top margin %"],
      ["marginBottom", "Bottom margin %"],
      ["priceLabels", "Last value"],
      ["studyLabels", "Study labels"],
      ["scaleBorder", "Axis borders"],
      ["axisBorder", "Border colour"],
      ["scaleVisible", "Price scale"],
      ["invert", "Invert price scale"],
      ["scaleLock", "Lock scale dragging"],
      ["showTime", "Time scale"],
      ["showSeconds", "Seconds on time axis"],
    ],
  ],
  [
    "Canvas",
    Grid2x2,
    [
      ["bg", "Background"],
      ["gridColor", "Grid colour"],
      ["grid", "Grid"],
      ["separators", "UTC day separators"],
      ["gridVertical", "Vertical lines"],
      ["gridHorizontal", "Horizontal lines"],
      ["crosshair", "Crosshair"],
      ["crossColor", "Crosshair colour"],
      ["crossStyle", "Crosshair style"],
      ["crossWidth", "Crosshair width"],
      ["crossLabels", "Crosshair labels"],
      ["navigation", "Navigation controls"],
      ["watermark", "Symbol watermark"],
      ["watermarkOpacity", "Opacity %"],
      ["rightSpace", "Future bars"],
      ["brandSnapshot", "Brand screenshots"],
    ],
  ],
  ["Synchronization", RefreshCw, []],
];
export function Preferences({
  p,
  set,
  close,
}: {
  p: Pref;
  set: (next: Partial<Pref>) => void;
  close: () => void;
}) {
  const [tab, go] = useState(0),
    [draft, edit] = useState(() => appearanceOf(p)),
    [zone, timeZone] = useState(p.zone),
    [sync, switchSync] = useState({
      syncTime: p.syncTime,
      syncCross: p.syncCross,
      syncFrame: p.syncFrame,
      syncSymbol: p.syncSymbol,
    }),
    [message, say] = useState("");
  const zones = useMemo(
    () => [
      ...new Set([
        p.zone,
        "UTC",
        "Asia/Kolkata",
        ...Intl.supportedValuesOf("timeZone"),
      ]),
    ],
    [p.zone],
  );
  function change(k: Key, val: boolean | string | number) {
    say("");
    edit((d) => ({
      ...d,
      ...(k === "theme" ? palette(val === "Light") : {}),
      [k]: val,
      ...(["border", "downBorder"].includes(k) ? { customBorder: true } : {}),
      ...(["wick", "downWick"].includes(k) ? { customWick: true } : {}),
    }));
  }
  function apply(save = false) {
    if (!draft.bodies && !draft.borders && !draft.wicks) {
      say("Keep at least one candle component visible.");
      return false;
    }
    set({
      ...draft,
      zone,
      ...sync,
      ...(save ? { savedAppearance: draft } : {}),
    });
    say(save ? "Saved as your default" : "Applied");
    return true;
  }
  return (
    <div className="prefShell">
      <nav aria-label="Chart settings categories">
        {sections.map(([title, Icon], i) => (
          <button
            key={title}
            className={tab === i ? "on" : ""}
            onClick={() => go(i)}
          >
            <Icon />
            {title}
          </button>
        ))}
      </nav>
      <div className="prefScroll" key={tab}>
        <h3>{sections[tab][0]}</h3>
        <div className="prefGrid">
          {sections[tab][2].map(([k, title]) => {
            const val = draft[k],
              list = choices[k],
              range = limits[k];
            return (
              <label key={k}>
                <span>{title}</span>
                {list ? (
                  <select
                    aria-label={title}
                    value={String(val)}
                    onChange={(e) => change(k, e.target.value)}
                  >
                    {list.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                ) : range ? (
                  <>
                    <input
                      aria-label={title}
                      type="range"
                      min={range[0]}
                      max={range[1]}
                      value={Number(val)}
                      onChange={(e) => change(k, +e.target.value)}
                    />
                    <output>{val === -1 ? "Auto" : val}</output>
                  </>
                ) : typeof val === "boolean" ? (
                  <input
                    type="checkbox"
                    checked={val}
                    onChange={() => change(k, !val)}
                  />
                ) : (
                  <input
                    type="color"
                    aria-label={title}
                    value={String(val)}
                    onChange={(e) => change(k, e.target.value)}
                  />
                )}
              </label>
            );
          })}
          {tab === 4 &&
            (Object.keys(sync) as (keyof typeof sync)[]).map((k, i) => (
              <label key={k}>
                {["Time range", "Crosshair", "Interval", "Instrument"][i]}
                <input
                  type="checkbox"
                  checked={sync[k]}
                  onChange={() => switchSync({ ...sync, [k]: !sync[k] })}
                />
              </label>
            ))}
        </div>
        {tab === 0 && (
          <p>
            Line charts use the chosen source. Quotes and previous close require
            available Exness fields. These lines stay hidden during replay.
          </p>
        )}
        {tab === 2 && (
          <label className="zonePref">
            Time zone
            <select value={zone} onChange={(e) => timeZone(e.target.value)}>
              {zones.map((z) => (
                <option key={z}>{z}</option>
              ))}
            </select>
          </label>
        )}
        {tab === 4 && (
          <p>
            These switches link panes in the layout. Drawings are shared by
            symbol. Appearance applies to the workspace.
          </p>
        )}
        <p>
          <a
            href="https://www.tradingview.com/"
            target="_blank"
            rel="noreferrer"
          >
            Lightweight Charts™ by TradingView
          </a>{" "}
          · Apache 2.0
        </p>
      </div>
      <div className="prefFoot">
        <span role="status">{message}</span>
        <button
          onClick={() => {
            edit(p.savedAppearance ?? factory);
            say("Default loaded · Apply to keep");
          }}
        >
          Reset to default
        </button>
        <button
          onClick={() => {
            edit(factory);
            say("Factory appearance loaded · Apply to keep");
          }}
        >
          Restore factory settings
        </button>
        <button onClick={() => apply(true)}>Save as default</button>
        <div className="spacer" />
        <button onClick={close}>Cancel</button>
        <button onClick={() => apply()}>Apply</button>
        <button
          className="primary"
          onClick={() => {
            if (apply()) close();
          }}
        >
          OK
        </button>
      </div>
    </div>
  );
}
