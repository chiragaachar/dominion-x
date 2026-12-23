import { useState, useEffect, useCallback } from "react";
import {
  Star,
  Trash2,
  Eye,
  EyeOff,
  Download,
  Upload,
  Share2,
  Search,
  Activity,
  Layers,
  BarChart3,
  ChartSpline,
  Waves,
  TrendingUp,
} from "lucide-react";
import { db, get, User, recent } from "./cloud";
import {
  Pref,
  Study,
  studies,
  frames,
  Cell,
  Template,
  Style,
  validStudies,
  validTemplate,
  symbols,
  stamp,
  sessions,
  duration,
} from "./domain";
export type Notice = (s: string) => void;
export function toggle(a: string[], v: string) {
  return a.includes(v) ? a.filter((x) => x !== v) : [...a, v];
}
export function Options({ items }: { items: string[] }) {
  return items.map((v) => <option key={v}>{v}</option>);
}
export function StarButton({
  items,
  value,
  change,
}: {
  items: string[];
  value: string;
  change: (a: string[]) => void;
}) {
  return (
    <button
      aria-label={"Favorite " + value}
      className={items.includes(value) ? "gold" : ""}
      onClick={() => change(toggle(items, value))}
    >
      <Star size={14} fill={items.includes(value) ? "currentColor" : "none"} />
    </button>
  );
}
export function Numeric({
  label,
  v,
  change,
  min = 2,
  max = 500,
  step = 1,
}: {
  label: string;
  v: number;
  change: (x: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        defaultValue={v}
        min={min}
        max={max}
        step={step}
        onBlur={(e) => {
          const a = e.target;
          if (a.value && a.checkValidity()) change(+a.value);
          else a.value = String(v);
        }}
      />
    </label>
  );
}
const categories = [
  { title: "All indicators", icon: Activity, items: studies },
  { title: "Moving averages", icon: ChartSpline, items: studies.slice(0, 7) },
  { title: "Momentum", icon: Activity, items: studies.slice(7, 16) },
  { title: "Volatility", icon: Waves, items: studies.slice(16, 21) },
  { title: "Trend", icon: TrendingUp, items: studies.slice(21, 26) },
  { title: "Volume", icon: BarChart3, items: studies.slice(26) },
];
const studyTitles: Record<string, string> = {
  SMA: "Simple Moving Average",
  EMA: "Exponential Moving Average",
  WMA: "Weighted Moving Average",
  HMA: "Hull Moving Average",
  DEMA: "Double Exponential Moving Average",
  TEMA: "Triple Exponential Moving Average",
  SMMA: "Smoothed Moving Average",
  RSI: "Relative Strength Index",
  MACD: "Moving Average Convergence Divergence",
  ROC: "Rate of Change",
  CCI: "Commodity Channel Index",
  ATR: "Average True Range",
  ADX: "Average Directional Index",
  DMI: "Directional Movement Index",
  VWAP: "Volume Weighted Average Price",
  OBV: "On Balance Volume",
  MFI: "Money Flow Index",
};
export function Indicators({
  initialEdit,
  cell,
  set,
  stars,
  fav,
  notice,
}: {
  initialEdit: string;
  cell: Cell;
  set: (s: Study[]) => void;
  stars: string[];
  fav: (a: string[]) => void;
  notice: Notice;
}) {
  const [q, search] = useState(""),
    [edit, choose] = useState(initialEdit),
    [category, pick] = useState(initialEdit ? "On chart" : "All indicators");
  const current = cell.studies;
  const tabs = [
    { title: "Favourites", icon: Star, items: stars },
    { title: "On chart", icon: Layers, items: [] },
    ...categories,
  ];
  const matches = (name: string) =>
    (name + " " + (studyTitles[name] || ""))
      .toLowerCase()
      .includes(q.trim().toLowerCase());
  const results = tabs.find((t) => t.title === category)!.items.filter(matches);
  const active =
    category === "On chart"
      ? current.filter((s) => matches(s.name))
      : current.filter((s) => s.id === edit);

  function update(s: Study, a: Partial<Study>) {
    set(current.map((x) => (x.id === s.id ? { ...s, ...a } : x)));
  }
  function add(name: string) {
    if (current.length >= 20) return notice("Up to 20 studies per chart");
    const s = {
      id: crypto.randomUUID(),
      name,
      n:
        name === "MACD"
          ? 12
          : name === "Ichimoku Cloud"
            ? 9
            : name === "Bollinger Bands"
              ? 20
              : 14,
      slow: 26,
      smooth: name === "MACD" ? 9 : 3,
      factor: name === "Supertrend" ? 3 : 2,
      frame: "",
      show: true,
      color: ["#efb566", "#9e8dff", "#5caeff", "#ed88af"][current.length % 4],
    };
    set([...current, s]);
    choose(s.id);
  }
  return (
    <>
      <div className="pickerSearch">
        <Search />
        <input
          type="search"
          placeholder="Search indicators"
          aria-label="Search indicators"
          value={q}
          onChange={(e) => {
            search(e.target.value);
            choose("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && results.length) add(results[0]);
          }}
        />
      </div>
      <div className="studyGrid">
        <div className="studyTabs">
          {tabs.map(({ title, icon: Icon }) => (
            <button
              key={title}
              aria-pressed={category === title}
              onClick={() => {
                pick(title);
                choose("");
                search("");
              }}
            >
              <Icon />
              {title}
              {title === "On chart" && " (" + current.length + ")"}
            </button>
          ))}
          <div className="studyIO">
            <button
              onClick={() => {
                const a = document.createElement("a");
                a.href = URL.createObjectURL(
                  new Blob([JSON.stringify(current)], {
                    type: "application/json",
                  }),
                );
                a.download = "indicators.json";
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 1000);
              }}
            >
              <Download />
              Export
            </button>
            <label className="file">
              <Upload />
              Import
              <input
                type="file"
                hidden
                accept=".json"
                onChange={async (e) => {
                  try {
                    const f = e.target.files?.[0];
                    if (!f || f.size > 32000) throw Error();
                    const v = JSON.parse(await f.text());
                    if (!validStudies(v)) throw Error();
                    set(v.map((s) => ({ ...s, id: crypto.randomUUID() })));
                    pick("On chart");
                    choose("");
                    search("");
                  } catch {
                    notice("Invalid settings file");
                  }
                }}
              />
            </label>
          </div>
        </div>
        <div className="content studyResults" key={category + edit}>
          <h4>{category === "On chart" ? "On chart" : "Indicator"}</h4>
          {active.map((s) => (
            <section key={s.id}>
              <div className="row">
                <button
                  style={{ color: s.color }}
                  onClick={() => choose(edit === s.id ? "" : s.id)}
                >
                  {s.name} · {s.n}
                </button>
                <button
                  title="Visibility"
                  onClick={() => update(s, { show: !s.show })}
                >
                  {s.show ? <Eye /> : <EyeOff />}
                </button>
                <button
                  title="Remove"
                  onClick={() => set(current.filter((x) => x.id !== s.id))}
                >
                  <Trash2 />
                </button>
              </div>
              {edit === s.id && (
                <div className="formGrid">
                  {!["Volume", "OBV", "VWAP", "Parabolic SAR"].includes(
                    s.name,
                  ) && (
                    <Numeric
                      label="Period"
                      v={s.n}
                      change={(n) => update(s, { n })}
                    />
                  )}
                  {["MACD", "Ichimoku Cloud"].includes(s.name) && (
                    <Numeric
                      label="Slow"
                      v={s.slow}
                      change={(slow) => update(s, { slow })}
                    />
                  )}
                  {["MACD", "Stochastic", "Stochastic RSI"].includes(
                    s.name,
                  ) && (
                    <Numeric
                      label="Smoothing"
                      v={s.smooth}
                      change={(smooth) => update(s, { smooth })}
                    />
                  )}
                  {[
                    "Bollinger Bands",
                    "Supertrend",
                    "Keltner Channels",
                  ].includes(s.name) && (
                    <Numeric
                      label="Multiplier"
                      v={s.factor}
                      min={0.1}
                      max={100}
                      step={0.1}
                      change={(factor) => update(s, { factor })}
                    />
                  )}
                  <label>
                    Interval
                    <select
                      value={s.frame}
                      onChange={(e) => update(s, { frame: e.target.value })}
                    >
                      <option value="">Chart</option>
                      <Options items={frames} />
                    </select>
                  </label>
                  <label>
                    Colour
                    <input
                      type="color"
                      value={s.color}
                      onChange={(e) => update(s, { color: e.target.value })}
                    />
                  </label>
                </div>
              )}
            </section>
          ))}
          {results.map((x) => (
            <div className="studyResult" key={x}>
              <StarButton items={stars} value={x} change={fav} />
              <button onClick={() => add(x)}>
                <span>{x}</span>
                {studyTitles[x] && <small>{studyTitles[x]}</small>}
                {studies.indexOf(x) >= 26 && <em>Tick volume</em>}
              </button>
            </div>
          ))}
          {!results.length && !active.length && (
            <p>
              {q
                ? "No matching indicators"
                : category === "Favourites"
                  ? "Star an indicator to keep it here."
                  : "No indicators on this chart."}
            </p>
          )}
        </div>
      </div>
    </>
  );
}
export function DrawingStyle({
  s,
  update,
}: {
  s: Style;
  update: (x: Partial<Style>) => void;
}) {
  return (
    <div className="formGrid">
      <label>
        Colour
        <input
          type="color"
          value={s.color}
          onChange={(e) => update({ color: e.target.value })}
        />
      </label>
      <label>
        Line
        <select
          value={s.dash}
          onChange={(e) => update({ dash: e.target.value })}
        >
          <Options items={["Solid", "Dashed", "Dotted"]} />
        </select>
      </label>
      <Numeric
        label="Width"
        min={1}
        max={12}
        v={s.width}
        change={(width) => update({ width })}
      />
      <Numeric
        label="Opacity %"
        min={1}
        max={100}
        v={s.opacity}
        change={(opacity) => update({ opacity })}
      />
      <Numeric
        label="Text size"
        min={8}
        max={48}
        v={s.size}
        change={(size) => update({ size })}
      />
      <label>
        Label
        <input
          maxLength={120}
          value={s.label}
          onChange={(e) => update({ label: e.target.value })}
        />
      </label>
      <label className="wide">
        Fibonacci levels
        <input
          value={s.levels}
          maxLength={255}
          onChange={(e) => update({ levels: e.target.value })}
        />
      </label>
    </div>
  );
}
export function Settings({
  p,
  set,
}: {
  p: Pref;
  set: (v: Partial<Pref>) => void;
}) {
  const [zones, change] = useState(["UTC", "Asia/Kolkata", p.zone]);
  useEffect(() => {
    void recent("tz-v1").then((list) => {
      const z = list.length
        ? list
        : ["UTC", "Asia/Kolkata", ...Intl.supportedValuesOf("timeZone")];
      change([...new Set(z)]);
      if (!list) void recent("tz-v1", z);
    });
  }, []);
  return (
    <>
      <div className="formGrid">
        <label>
          Theme
          <select
            value={p.theme}
            onChange={(e) => {
              const theme = e.target.value;
              set({
                theme,
                bg: theme === "Dark" ? "#131722" : "#ffffff",
                gridColor: theme === "Dark" ? "#232733" : "#eaf0f4",
              });
            }}
          >
            <Options items={["Dark", "Light"]} />
          </select>
        </label>
        <label>
          Scale
          <select
            value={p.mode}
            onChange={(e) => set({ mode: e.target.value })}
          >
            <Options items={["Linear", "Log", "Percentage"]} />
          </select>
        </label>
        <label className="wide">
          Time zone
          <select
            value={p.zone}
            onChange={(e) => set({ zone: e.target.value })}
          >
            <Options items={[...new Set(zones)]} />
          </select>
        </label>
        {(["up", "down", "wick", "border", "bg", "gridColor"] as const).map(
          (k, i) => (
            <label key={k}>
              {
                ["Bullish", "Bearish", "Wick", "Border", "Background", "Grid"][
                  i
                ]
              }
              <input
                type="color"
                value={p[k]}
                onChange={(e) =>
                  set({
                    [k]: e.target.value,
                    ...(k === "wick"
                      ? { customWick: true }
                      : k === "border"
                        ? { customBorder: true }
                        : {}),
                  })
                }
              />
            </label>
          ),
        )}
      </div>
      {(
        [
          "grid",
          "separators",
          "customWick",
          "customBorder",
          "syncTime",
          "syncCross",
          "syncFrame",
          "syncSymbol",
        ] as const
      ).map((k, i) => (
        <label className="check" key={k}>
          <input
            type="checkbox"
            checked={p[k]}
            onChange={() => set({ [k]: !p[k] })}
          />
          {
            [
              "Grid",
              "UTC day separators",
              "Use custom wick",
              "Use custom border",
              "Sync time range",
              "Sync crosshair",
              "Sync interval",
              "Sync instrument",
            ][i]
          }
        </label>
      ))}
      <h3>Shortcuts</h3>
      <p>
        V Cursor · T Trend line · H Horizontal line · Delete Remove · Ctrl Z
        Undo · Ctrl Shift Z Redo · Esc Close · Space Play or pause replay
      </p>
      <p>
        <a href="https://www.tradingview.com/" target="_blank" rel="noreferrer">
          Lightweight Charts™ by TradingView
        </a>{" "}
        · Apache 2.0
      </p>
    </>
  );
}
type Shared = Template & { id: string; owner: string };
export function Templates({
  p,
  set,
  cell,
  user,
  notice,
  apply,
  style,
}: {
  p: Pref;
  set: (x: Partial<Pref>) => void;
  cell: Cell;
  user: User;
  notice: Notice;
  apply: (v: Template) => void;
  style: Style;
}) {
  const [kind, choose] = useState<Template["kind"]>("layout"),
    [title, name] = useState(""),
    [list, refresh] = useState<Shared[]>([]);
  const load = useCallback(async () => {
    const res = await db!
      .from("shares")
      .select("*")
      .order("created", { ascending: false })
      .limit(100);
    if (res.error) notice("Cannot load shared items");
    else
      refresh(
        res.data.filter((t) => {
          try {
            return validTemplate(t);
          } catch {
            return false;
          }
        }),
      );
  }, [notice]);
  useEffect(() => {
    void load();
  }, [load]);
  function save() {
    const { width, opacity, color, dash, size, levels, label } = style;
    const body =
      kind === "layout"
        ? { cells: p.cells, count: p.count }
        : kind === "drawing"
          ? { width, opacity, color, dash, size, levels, label }
          : cell.studies;
    set({ templates: [...p.templates, { title: title.trim(), kind, body }] });
    name("");
  }
  return (
    <>
      <select
        value={kind}
        onChange={(e) => choose(e.target.value as Template["kind"])}
      >
        <option value="layout">Chart layout</option>
        <option value="indicators">Indicator configuration</option>
        <option value="drawing">Drawing style</option>
      </select>
      <div className="row">
        <input
          value={title}
          placeholder="Template name"
          maxLength={64}
          onChange={(e) => name(e.target.value)}
        />
        <button disabled={!title.trim()} onClick={save}>
          Save
        </button>
      </div>
      <h3>Private</h3>
      {p.templates.map((t, i) => (
        <div className="row" key={i}>
          <button onClick={() => apply(t)}>
            {t.title} · {t.kind}
          </button>
          {user.can_share && (
            <button
              title="Share"
              onClick={async () => {
                if (
                  confirm(
                    "Share this " +
                      t.kind +
                      " template, including its settings and labels, with all approved members?",
                  )
                ) {
                  const { error } = await db!
                    .from("shares")
                    .insert({ kind: t.kind, title: t.title, body: t.body });
                  if (error) notice("Sharing failed");
                  else await load();
                }
              }}
            >
              <Share2 />
            </button>
          )}
          <button
            title="Delete"
            onClick={() =>
              set({ templates: p.templates.filter((_, j) => j !== i) })
            }
          >
            <Trash2 />
          </button>
        </div>
      ))}
      <h3>Community</h3>
      {!list.length && <p>No shared templates.</p>}
      {list.map((t) => (
        <div key={t.id} className="row">
          <button onClick={() => apply(t)}>
            {t.title} · {t.kind}
          </button>
          {user.id === t.owner && (
            <button
              onClick={async () => {
                const { error } = await db!
                  .from("shares")
                  .delete()
                  .eq("id", t.id);
                if (error) notice("Removal failed");
                else await load();
              }}
            >
              Unshare
            </button>
          )}
        </div>
      ))}
    </>
  );
}
type Rule = {
  id?: string;
  symbol: string;
  frame: string;
  source: string;
  direction: string;
  period: number;
  level: number;
  recurring: boolean;
  enabled: boolean;
};
export type AlertEvent = { id: number; message: string; created: string };
export function Alerts({
  cell,
  events,
  notice,
  zone,
}: {
  cell: Cell;
  events: AlertEvent[];
  notice: Notice;
  zone: string;
}) {
  const empty = {
    symbol: cell.symbol,
    frame: cell.frame,
    source: "Price",
    direction: "above",
    period: 14,
    level: 0,
    enabled: true,
    recurring: false,
  };
  const [r, edit] = useState<Rule>(empty),
    [rules, refresh] = useState<Rule[]>([]);
  const load = useCallback(async () => {
    const { data, error } = await db!
      .from("alerts")
      .select(
        "id,symbol,frame,source,period,direction,level,recurring,enabled",
      );
    if (error) notice("Cannot read alerts");
    else refresh(data);
  }, [notice]);
  useEffect(() => {
    void load();
  }, [events, load]);
  async function save(rule: Rule, remove = false) {
    const { id, ...a } = rule;
    const { error } = await (id
      ? (remove
          ? db!.from("alerts").delete()
          : db!.from("alerts").update(a)
        ).eq("id", id)
      : db!.from("alerts").insert(a));
    if (error) notice("Alert change failed");
    else {
      edit(empty);
      await load();
    }
  }
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save(r);
        }}
      >
        <div className="formGrid">
          <label>
            Instrument
            <select
              value={r.symbol}
              onChange={(e) => edit({ ...r, symbol: e.target.value })}
            >
              <Options items={symbols} />
            </select>
          </label>
          <label>
            Source
            <select
              value={r.source}
              onChange={(e) =>
                edit({ ...r, source: e.target.value, direction: "above" })
              }
            >
              <Options
                items={["Price", "SMA", "EMA", "RSI", "ROC", "Momentum"]}
              />
            </select>
          </label>
          {r.source !== "Price" && (
            <>
              <label>
                Interval
                <select
                  value={r.frame}
                  onChange={(e) => edit({ ...r, frame: e.target.value })}
                >
                  <Options items={[...new Set([...frames, r.frame])]} />
                </select>
              </label>
              <label>
                Period
                <input
                  type="number"
                  min={2}
                  max={250}
                  value={r.period}
                  onChange={(e) => edit({ ...r, period: +e.target.value })}
                />
              </label>
            </>
          )}
          <label>
            Condition
            <select
              value={r.direction}
              onChange={(e) => edit({ ...r, direction: e.target.value })}
            >
              <Options
                items={
                  r.source === "Price"
                    ? ["above", "below", "touch"]
                    : ["above", "below", "crossOver", "crossUnder"]
                }
              />
            </select>
          </label>
          <label>
            Level
            <input
              type="number"
              required
              step="any"
              value={r.level}
              onChange={(e) => edit({ ...r, level: +e.target.value })}
            />
          </label>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={r.recurring}
            onChange={() => edit({ ...r, recurring: !r.recurring })}
          />
          Recurring
        </label>
        <button className="primary">
          {r.id ? "Update alert" : "Create alert"}
        </button>
      </form>
      {typeof Notification !== "undefined" && (
        <button
          onClick={async () =>
            notice(
              "Notifications · " + (await Notification.requestPermission()),
            )
          }
        >
          Browser notifications
        </button>
      )}
      {rules.map((x) => (
        <div className="row" key={x.id}>
          <input
            type="checkbox"
            checked={x.enabled}
            onChange={() => save({ ...x, enabled: !x.enabled })}
          />
          <button onClick={() => edit(x)}>
            {x.symbol} · {x.source} {x.direction} {x.level}
          </button>
          <button title="Delete alert" onClick={() => save(x, true)}>
            <Trash2 />
          </button>
        </div>
      ))}
      <h3>History</h3>
      {!events.length && <p>No notifications.</p>}
      {events.map((e) => (
        <section key={e.id}>
          {e.message}
          <small>{stamp(Date.parse(e.created) / 1000, zone, true)}</small>
        </section>
      ))}
    </>
  );
}
export function Sessions({ now, zone }: { now: number; zone: string }) {
  const list = sessions(now);
  return (
    <>
      <p>Indicative FX hours · {zone}</p>
      {list.map((x) => (
        <section key={x.name}>
          <div className="between">
            <b>{x.name}</b>
            <span className={x.on ? "positive" : ""}>
              {x.on ? "Open" : "Closed"}
            </span>
          </div>
          <small>
            {x.on ? "Closes" : "Opens"} {stamp(x.change / 1000, zone, true)} ·{" "}
            {duration((x.change - now) / 1000)}
          </small>
        </section>
      ))}
      {list.filter((x) => x.on).length > 1 && (
        <p>
          Overlap ·{" "}
          {list
            .filter((x) => x.on)
            .map((x) => x.name)
            .join(" + ")}
        </p>
      )}
      <p>Broker holidays and instrument schedules can differ.</p>
    </>
  );
}
type Item = {
  at: string;
  title: string;
  url: string;
  symbol: string;
  source: string;
  currency: string;
  impact: number;
  previous: string;
  forecast: string;
  actual: string;
};
function dayOf(d: Date, zone: string) {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  return ["year", "month", "day"]
    .map((k) => p.find((x) => x.type === k)?.value)
    .join("-");
}
export function Feed({ kind, zone }: { kind: string; zone: string }) {
  const cal = kind === "Calendar",
    [day, setDay] = useState(dayOf(new Date(), zone)),
    [data, refresh] = useState<Item[]>([]),
    [status, setStatus] = useState("Loading…"),
    [filter, choose] = useState(""),
    [impact, level] = useState("");
  useEffect(() => {
    let alive = true;
    refresh([]);
    setStatus("Loading…");
    get("/feed/" + kind.toLowerCase() + "?day=" + day)
      .then((a) => {
        if (alive) {
          refresh(a);
          setStatus("No matching entries.");
        }
      })
      .catch(() => {
        if (alive) setStatus(kind + " unavailable");
      });
    return () => {
      alive = false;
    };
  }, [day, kind]);
  const rows = data.filter((a) =>
    cal
      ? dayOf(new Date(a.at), zone) === day &&
        (!filter || a.currency === filter) &&
        (!impact || +impact === a.impact)
      : !filter || a.symbol === filter || a.title.includes(filter),
  );
  return (
    <>
      {cal && (
        <input
          type="date"
          value={day}
          onChange={(e) => setDay(e.target.value)}
        />
      )}
      <div className="row">
        <select value={filter} onChange={(e) => choose(e.target.value)}>
          <option value="">All {cal ? "currencies" : "instruments"}</option>
          <Options
            items={cal ? [...new Set(data.map((a) => a.currency))] : symbols}
          />
        </select>
        {cal && (
          <select value={impact} onChange={(e) => level(e.target.value)}>
            <option value="">All impact</option>
            <option value="1">Low</option>
            <option value="2">Medium</option>
            <option value="3">High</option>
          </select>
        )}
      </div>
      {!rows.length && <p>{status}</p>}
      {rows.map((a, i) => (
        <section key={i}>
          <small>
            {stamp(Date.parse(a.at) / 1000, zone, true)} ·{" "}
            {cal ? a.currency : a.source}
          </small>
          {cal ? (
            <>
              <b>
                {a.title} · {["", "Low", "Medium", "High"][a.impact]}
              </b>
              <p>
                Previous {a.previous || "—"} · Forecast {a.forecast || "—"} ·
                Actual {a.actual || "—"}
              </p>
            </>
          ) : (
            <a href={a.url} target="_blank" rel="noreferrer">
              {a.title} ↗
            </a>
          )}
        </section>
      ))}
    </>
  );
}
type Health = {
  backend: string;
  upstream: string;
  distribution: boolean;
  checkedAt: number;
  freshCount: number;
  connections: number;
  symbols: Record<string, string>;
  states: Record<string, string>;
  received: Record<string, number>;
  historySymbols: string[];
  reconnects: number;
  gaps: number;
  alertErrors: number;
  alertQueue: number;
  notificationQueue: number;
};
function Monitor({ health: r }: { health: Health }) {
  const checked = new Date(r.checkedAt);
  return (
    <section className="monitor">
      <div className="between">
        <b>
          Backend <span className="positive">{r.backend}</span>
        </b>
        <span>{r.connections} connected</span>
      </div>
      <small>Checked at {checked.toISOString().slice(11, 19)} UTC</small>
      <div className="between">
        Market feed{" "}
        <b className={r.upstream === "Live" ? "positive" : "gold"}>
          {r.upstream}
        </b>
      </div>
      <div className="between">
        Community data <b>{r.distribution ? "Enabled" : "Off"}</b>
      </div>
      <div className="healthStats">
        <div>
          <b>
            {Object.keys(r.symbols).length}/{symbols.length}
          </b>
          Resolved
        </div>
        <div>
          <b>
            {r.freshCount}/{symbols.length}
          </b>
          Live now
        </div>
        <div>
          <b>
            {r.historySymbols.length}/{symbols.length}
          </b>
          History seen
        </div>
      </div>
      <details>
        <summary>Instrument status</summary>
        <table>
          <thead>
            <tr>
              <th>Symbol</th>
              <th>State</th>
              <th>Last tick</th>
              <th>OHLC</th>
            </tr>
          </thead>
          <tbody>
            {symbols.map((s) => {
              const age = r.received[s]
                ? Math.max(0, Math.floor((r.checkedAt - r.received[s]) / 1000))
                : null;
              const state = r.states[s] || "Market data unavailable";
              return (
                <tr key={s}>
                  <th>{s}</th>
                  <td className={state === "Live" ? "positive" : ""}>
                    {state === "Market data unavailable"
                      ? "Unavailable"
                      : state}
                  </td>
                  <td>
                    {age === null
                      ? "—"
                      : age < 60
                        ? age + "s"
                        : age < 3600
                          ? Math.floor(age / 60) + "m"
                          : Math.floor(age / 3600) + "h"}
                  </td>
                  <td>{r.historySymbols.includes(s) ? "Seen" : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <small>
          Tick age at the last check. History shows which instruments returned
          candles since the backend started.
        </small>
        <div className="between">
          Reconnects <b>{r.reconnects}</b>
        </div>
        <div className="between">
          Tick gaps over 60s <b>{r.gaps}</b>
        </div>
        <div className="between">
          Alert errors <b>{r.alertErrors}</b>
        </div>
        <div className="between">
          Ticks awaiting evaluation <b>{r.alertQueue}</b>
        </div>
        <div className="between">
          Pending notifications <b>{r.notificationQueue}</b>
        </div>
      </details>
    </section>
  );
}
export function Admin({ notice }: { notice: Notice }) {
  const [list, refresh] = useState<User[]>([]),
    [health, report] = useState<Health | null>(),
    [filter, setFilter] = useState("All"),
    [query, search] = useState(""),
    [busy, setBusy] = useState(false),
    [failure, failed] = useState(false);
  const load = useCallback(async () => {
    setBusy(true);
    try {
      const users = db!
        .from("profiles")
        .select("*")
        .order("registered", { ascending: false });
      const info = get("/admin/health")
        .then((r: Health) => {
          if (
            !r.states ||
            !Array.isArray(r.historySymbols) ||
            !Number.isFinite(r.checkedAt)
          )
            return null;
          return r;
        })
        .catch(() => null);
      const [{ data, error }, result] = await Promise.all([users, info]);
      failed(!!error);
      if (!error) refresh(data);
      report(result);
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function change(
    id: string,
    x: Partial<Pick<User, "status" | "can_alert" | "can_share">>,
  ) {
    if (busy) return;
    setBusy(true);
    const { data, error } = await db!
      .from("profiles")
      .update(x)
      .eq("id", id)
      .eq("role", "member")
      .select();
    if (error || data?.length !== 1) {
      notice("Permission update failed");
      setBusy(false);
    } else await load();
  }
  const matches = list.filter(
    (u) =>
      (filter === "All" || u.status === filter) &&
      u.email.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <div className="between">
        <b>Service status</b>
        <button className="accent" disabled={busy} onClick={load}>
          {busy ? "Checking…" : "Refresh"}
        </button>
      </div>
      {health ? (
        <Monitor health={health} />
      ) : (
        <p>
          {health === undefined ? "Checking backend…" : "Health unavailable"}
        </p>
      )}
      <h3>Membership</h3>
      {failure ? (
        <p>Could not load members. Refresh to try again.</p>
      ) : (
        health !== undefined && (
          <>
            <div className="between">
              <b>{list.length} registered</b>
              <span>
                {list.filter((u) => u.status === "approved").length} approved
              </span>
              <span className="gold">
                {list.filter((u) => u.status === "pending").length} pending
              </span>
            </div>
            <div className="memberSearch">
              <input
                type="search"
                aria-label="Find member"
                placeholder="Search by email"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <select
                aria-label="Membership status"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                {["All", "pending", "approved", "rejected", "suspended"].map(
                  (v) => (
                    <option key={v} value={v}>
                      {v[0].toUpperCase() + v.slice(1)}
                    </option>
                  ),
                )}
              </select>
            </div>
            {!matches.length && <p>No matching members</p>}
            {matches.map((u) => (
              <section key={u.id}>
                <b>{u.email}</b>
                <small>
                  {u.role} · {u.status} · {u.registered.slice(0, 10)}
                </small>
                {u.role === "member" && (
                  <>
                    <div className="row">
                      {["approved", "rejected", "suspended"].map((s, i) => (
                        <button
                          disabled={busy || u.status === s}
                          onClick={() => change(u.id, { status: s })}
                          key={s}
                        >
                          {
                            [
                              u.status === "suspended" ? "Restore" : "Approve",
                              "Reject",
                              "Suspend",
                            ][i]
                          }
                        </button>
                      ))}
                    </div>
                    {(["can_share", "can_alert"] as const).map((k) => (
                      <label className="check" key={k}>
                        <input
                          type="checkbox"
                          disabled={busy}
                          checked={u[k]}
                          onChange={() => change(u.id, { [k]: !u[k] })}
                        />
                        {k === "can_share" ? "Sharing" : "Alerts"}
                      </label>
                    ))}
                  </>
                )}
              </section>
            ))}
          </>
        )
      )}
    </>
  );
}
