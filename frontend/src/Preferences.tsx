import { Colour } from "./Colour";
import { useMemo, useState } from "react";
import {
  Settings2,
  ChartCandlestick,
  AlignLeft,
  ChartNoAxesCombined,
  Grid2x2,
  RefreshCw,
  Bell,
  CalendarDays,
  ChevronDown,
} from "lucide-react";
import {
  studioGray,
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
      ["previousColor", "Color bars based on previous close"],
      ["bodies", "Body"],
      ["borders", "Borders"],
      ["wicks", "Wick"],
      ["pricePrecision", "Precision"],
      ["theme", "Theme"],
      ["source", "Line price source"],
      ["lineColor", "Line colour"],
      ["lineStyle", "Line style"],
      ["lineWidth", "Line width"],
    ],
  ],
  [
    "Status line",
    AlignLeft,
    [
      ["statusLine", "Status line"],
      ["symbolIcon", "Logo"],
      ["showSymbol", "Title"],
      ["longTitle", "Show instrument name"],
      ["showVenue", "Interval and source"],
      ["showOHLC", "Chart values"],
      ["showMove", "Bar change and %"],
      ["showVolume", "Tick volume"],
      ["bidCards", "Bid and ask boxes"],
      ["studyNames", "Indicator titles"],
      ["studyArgs", "Inputs"],
      ["studyValues", "Values"],
      ["indicatorOpacity", "Background opacity %"],
    ],
  ],
  [
    "Scales and lines",
    ChartNoAxesCombined,
    [
      ["scaleSide", "Price scale side"],
      ["mode", "Scale"],
      ["scaleVisible", "Price scale"],
      ["scaleLock", "Lock scale dragging"],
      ["invert", "Invert price scale"],
      ["pricePlus", "Plus button"],
      ["countdown", "Countdown to bar close"],
      ["priceLabels", "Last value"],
      ["lastPrice", "Last price line"],
      ["priceStyle", "Price line style"],
      ["priceWidth", "Price line width"],
      ["previousClose", "Previous UTC close"],
      ["studyLabels", "Indicator labels"],
      ["showExtremes", "High and low"],
      ["showQuotes", "Bid and ask lines"],
      ["showTime", "Time scale"],
      ["showSeconds", "Seconds on time axis"],
    ],
  ],
  [
    "Canvas",
    Grid2x2,
    [
      ["bg", "Background"],
      ["grid", "Grid"],
      ["gridColor", "Grid colour"],
      ["gridVertical", "Vertical grid lines"],
      ["gridHorizontal", "Horizontal grid lines"],
      ["crosshair", "Crosshair"],
      ["crossColor", "Crosshair colour"],
      ["crossStyle", "Crosshair style"],
      ["crossWidth", "Crosshair width"],
      ["crossLabels", "Crosshair labels"],
      ["watermark", "Symbol watermark"],
      ["watermarkFrame", "Include interval"],
      ["watermarkOpacity", "Opacity %"],
      ["axisColor", "Label colour"],
      ["axisSize", "Font size"],
      ["scaleBorder", "Axis borders"],
      ["axisBorder", "Border colour"],
      ["navigation", "Navigation controls"],
      ["marginTop", "Top margin %"],
      ["marginBottom", "Bottom margin %"],
      ["rightSpace", "Future bars"],
      ["brandSnapshot", "Brand screenshots"],
    ],
  ],
  [
    "Alerts",
    Bell,
    [
      ["alertLines", "Alert lines"],
      ["activeAlerts", "Only active alerts"],
    ],
  ],
  ["Events", CalendarDays, [["separators", "Session breaks at UTC midnight"]]],
  ["Synchronization", RefreshCw, []],
];
const groups: Partial<Record<Key, string>> = {
  previousColor: "Candles",
  pricePrecision: "Data modification",
  source: "Line and area",
  statusLine: "Instrument",
  studyNames: "Indicators",
  scaleSide: "Price scale",
  countdown: "Labels and lines",
  showTime: "Time scale",
  bg: "Chart basic styles",
  axisColor: "Scales",
  navigation: "Buttons",
  marginTop: "Margins",
  alertLines: "Chart alerts",
  separators: "Sessions",
};
const pairs: Partial<Record<Key, [Key, string][]>> = {
  bodies: [
    ["up", "Bullish body"],
    ["down", "Bearish body"],
  ],
  borders: [
    ["border", "Bullish border"],
    ["downBorder", "Bearish border"],
  ],
  wicks: [
    ["wick", "Bullish wick"],
    ["downWick", "Bearish wick"],
  ],
};
export function Preferences({
  p,
  set,
  close,
  templates,
}: {
  templates: () => void;
  p: Pref;
  set: (next: Partial<Pref>) => void;
  close: () => void;
}) {
  const [menu, toggle] = useState(false),
    [tab, go] = useState(0),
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
    <div
      className="prefShell"
      onClick={(e) => {
        if (!(e.target as Element).closest(".prefFoot")) toggle(false);
      }}
    >
      <nav aria-label="Chart settings categories">
        {sections.map(([title, Icon], i) => (
          <button
            key={title}
            aria-label={i === 2 ? "Scales" : title}
            className={tab === i ? "on" : ""}
            onClick={() => go(i)}
          >
            <Icon />
            {i === 2 ? (
              <>
                <span>
                  <span>Scales</span> and lines
                </span>
              </>
            ) : (
              title
            )}
          </button>
        ))}
      </nav>
      <div className="prefScroll" key={tab}>
        {tab === 3 && (
          <div className="canvasChoices">
            <button onClick={() => edit({ ...draft, ...studioGray })}>
              Studio grey
            </button>
            <button onClick={() => edit({ ...draft, ...palette(false) })}>
              Black
            </button>
            <button onClick={() => edit({ ...draft, ...palette(true) })}>
              White
            </button>
          </div>
        )}
        <div className="prefGrid">
          {sections[tab][2].map(([k, title]) => {
            const val = draft[k],
              list = choices[k],
              range = limits[k];
            return (
              <div key={k}>
                {groups[k] && <h4>{groups[k]}</h4>}
                <div className="settingRow">
                  <label>
                    <span>{title}</span>
                    {k === "pricePrecision" ? (
                      <select
                        aria-label="Precision"
                        value={Number(val)}
                        onChange={(e) => change(k, +e.target.value)}
                      >
                        <option value={-1}>Default</option>
                        {Array.from({ length: 11 }, (_, i) => (
                          <option key={i} value={i}>
                            {i} decimals
                          </option>
                        ))}
                      </select>
                    ) : list ? (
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
                      <Colour
                        type="color"
                        aria-label={title}
                        value={String(val)}
                        onChange={(e) => change(k, e.target.value)}
                      />
                    )}
                  </label>
                  {pairs[k]?.map(([key, name]) => (
                    <Colour
                      key={key}
                      title={name}
                      aria-label={name}
                      type="color"
                      alpha={Number(draft[(key + "Alpha") as Key])}
                      setAlpha={(v) => change((key + "Alpha") as Key, v)}
                      value={String(draft[key])}
                      onChange={(e) => change(key, e.target.value)}
                    />
                  ))}
                </div>
                {k === "pricePrecision" && (
                  <>
                    <label className="zonePref">
                      Time zone
                      <select
                        value={zone}
                        onChange={(e) => timeZone(e.target.value)}
                      >
                        {zones.map((z) => (
                          <option key={z}>{z}</option>
                        ))}
                      </select>
                    </label>
                    <p>
                      The price axis shows up to three decimals. Precision
                      controls candle readouts.
                    </p>
                  </>
                )}
              </div>
            );
          })}
          {tab === 6 &&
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
        {tab === 4 && (
          <p>
            Price alert lines are hidden during replay. Delivery requires an
            authorized market feed.
          </p>
        )}
        {tab === 6 && (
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
          · Apache 2.0 ·{" "}
          <a href="/component-licenses.txt" target="_blank" rel="noreferrer">
            Licenses
          </a>
        </p>
      </div>
      <div className="prefFoot">
        <span role="status">{message}</span>
        <button aria-expanded={menu} onClick={() => toggle(!menu)}>
          Template
          <ChevronDown />
        </button>
        {menu && (
          <div className="studioMenu" onClick={() => toggle(false)}>
            <button
              onClick={() => {
                if (apply()) templates();
              }}
            >
              Save as…
            </button>
            {p.looks.map((look) => (
              <button
                key={look.title}
                onClick={() => {
                  edit(appearanceOf(look.appearance));
                  say("Appearance loaded · Apply to keep");
                }}
              >
                {look.title}
              </button>
            ))}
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
          </div>
        )}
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
