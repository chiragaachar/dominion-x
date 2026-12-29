import { StudyTabs } from "./ScriptSettings";
import { priceText, alertText } from "./prices";
import { Colour } from "./Colour";
import { studyGuide } from "./studyGuide";
import { sources, lines } from "./appearance";
import {
  extraMA,
  extraMomentum,
  extraVolatility,
  volumeStudies,
  usesSource,
  fixedPeriod,
} from "./domain";
import { useState, useEffect, useCallback, useRef } from "react";
import {
  Star,
  Trash2,
  Eye,
  EyeOff,
  Download,
  Upload,
  Search,
  Activity,
  Layers,
  BarChart3,
  ChartSpline,
  Waves,
  TrendingUp,
} from "lucide-react";
import { db, get, User } from "./cloud";
import {
  Pref,
  Study,
  studies,
  frames,
  Cell,
  Style,
  validStudies,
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
  live = false,
}: {
  label: string;
  v: number;
  change: (x: number) => void;
  min?: number;
  max?: number;
  step?: number;
  live?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label>
      {label}
      <input
        type="number"
        defaultValue={live ? undefined : v}
        value={live ? (draft ?? String(v)) : undefined}
        min={min}
        max={max}
        step={step}
        onChange={
          live
            ? (e) => {
                const a = e.target;
                setDraft(a.value);
                if (a.value && a.checkValidity()) change(+a.value);
              }
            : undefined
        }
        onBlur={(e) => {
          if (live) {
            setDraft(null);
            return;
          }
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
  {
    title: "Moving averages",
    icon: ChartSpline,
    items: [...studies.slice(0, 7), ...extraMA],
  },
  {
    title: "Momentum",
    icon: Activity,
    items: [...studies.slice(7, 15), ...extraMomentum],
  },
  {
    title: "Volatility",
    icon: Waves,
    items: [...studies.slice(15, 20), ...extraVolatility],
  },
  { title: "Trend", icon: TrendingUp, items: studies.slice(20, 26) },
  { title: "Volume", icon: BarChart3, items: volumeStudies },
];
const studyTitles: Record<string, string> = {
  ALMA: "Arnaud Legoux Moving Average",
  RMA: "Relative Moving Average",
  KAMA: "Kaufman Adaptive Moving Average",
  VWMA: "Volume Weighted Moving Average",
  PPO: "Percentage Price Oscillator",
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
  close,
  initialEdit,
  preferences,
  remember,
  cell,
  set,
  stars,
  fav,
  notice,
}: {
  initialEdit: string;
  close: () => void;
  preferences: Record<string, Study>;
  remember: (x: Record<string, Study>) => void;
  cell: Cell;
  set: (s: Study[]) => void;
  stars: string[];
  fav: (a: string[]) => void;
  notice: Notice;
}) {
  const [q, search] = useState(""),
    [tab, view] = useState("Inputs"),
    [edit, changeEdit] = useState(initialEdit),
    [category, pick] = useState(initialEdit ? "On chart" : "All indicators");
  function choose(id: string) {
    changeEdit(id);
    view("Inputs");
  }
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

  const [pending, editPending] = useState<Study | undefined>(() =>
    current.find((v) => v.id === initialEdit),
  );
  function form(s: Study) {
    return (
      <div className="formGrid" key={tab + s.id}>
        {tab === "Inputs" ? (
          <>
            {!fixedPeriod.includes(s.name) && (
              <Numeric
                live
                label="Period"
                v={s.n}
                change={(n) => update(s, { n })}
              />
            )}
            {[
              "MACD",
              "Ichimoku Cloud",
              "PPO",
              "True Strength Index",
              "Chaikin Volatility",
              "Volume Oscillator",
            ].includes(s.name) && (
              <Numeric
                live
                label="Slow"
                v={s.slow}
                change={(slow) => update(s, { slow })}
              />
            )}
            {["MACD", "PPO", "Stochastic", "Stochastic RSI"].includes(
              s.name,
            ) && (
              <Numeric
                live
                label="Smoothing"
                v={s.smooth}
                change={(smooth) => update(s, { smooth })}
              />
            )}
            {[
              "Bollinger Bands",
              "Supertrend",
              "Keltner Channels",
              "Bollinger %B",
              "Bollinger Band Width",
              "Chandelier Exit",
              "Moving Average Envelopes",
            ].includes(s.name) && (
              <Numeric
                live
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
            {usesSource.includes(s.name) && (
              <label>
                Source
                <select
                  aria-label="Indicator source"
                  value={s.source ?? "Close"}
                  onChange={(e) => update(s, { source: e.target.value })}
                >
                  <Options items={sources} />
                </select>
              </label>
            )}
          </>
        ) : tab === "Style" ? (
          <>
            <label>
              Colour
              <Colour
                type="color"
                value={s.color}
                onChange={(e) => update(s, { color: e.target.value })}
              />
            </label>
            <label>
              Pane
              <select
                aria-label="Indicator pane"
                value={s.pane ?? "Auto"}
                onChange={(e) => update(s, { pane: e.target.value })}
              >
                <Options items={["Auto", "On price", "Separate"]} />
              </select>
            </label>
            {![
              "Volume",
              "Awesome Oscillator",
              "Accelerator Oscillator",
              "Parabolic SAR",
            ].includes(s.name) && (
              <>
                <label>
                  Width
                  <select
                    aria-label="Study width"
                    value={s.width ?? 1}
                    onChange={(e) => update(s, { width: +e.target.value })}
                  >
                    <Options items={["1", "2", "3", "4"]} />
                  </select>
                </label>
                <label>
                  Line style
                  <select
                    value={s.dash ?? "Solid"}
                    onChange={(e) => update(s, { dash: e.target.value })}
                  >
                    <Options items={lines} />
                  </select>
                </label>
              </>
            )}
          </>
        ) : (
          <>
            <label>
              Visible on
              <select
                value={s.visibleFrame ?? ""}
                onChange={(e) => update(s, { visibleFrame: e.target.value })}
              >
                <option value="">Every interval</option>
                <Options items={frames} />
              </select>
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={s.show}
                onChange={() => update(s, { show: !s.show })}
              />
              Show indicator
            </label>
          </>
        )}
      </div>
    );
  }
  function update(s: Study, a: Partial<Study>) {
    if (pending) {
      editPending({ ...s, ...a });
      return;
    }
    set(current.map((x) => (x.id === s.id ? { ...s, ...a } : x)));
  }
  function original(name: string) {
    return {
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
      color: ["#999999", "#686868", "#b5b5b5", "#828282"][current.length % 4],
    };
  }
  function add(name: string) {
    if (current.length >= 20) return notice("Up to 20 studies per chart");
    const s = {
      ...original(name),
      ...preferences[name],
      id: crypto.randomUUID(),
      name,
    };
    set([...current, s]);
    choose(s.id);
  }
  if (pending)
    return (
      <section className="indicatorEditor">
        <StudyTabs tab={tab} view={view} />
        <div className="editorScroll studyResults">
          <h4>
            {tab === "Inputs"
              ? "Calculation"
              : tab === "Style"
                ? "Appearance"
                : "Intervals"}
          </h4>
          {form(pending)}
          {tab === "Inputs" && (
            <p className="studyExplanation">{studyGuide[pending.name]}</p>
          )}
          <div className="defaultsRow">
            <button
              onClick={() =>
                remember({ ...preferences, [pending.name]: pending })
              }
            >
              Save as default
            </button>
            <button
              onClick={() =>
                editPending({
                  ...(preferences[pending.name] ?? original(pending.name)),
                  id: pending.id,
                })
              }
            >
              Reset to default
            </button>
          </div>
        </div>
        <div className="editorFooter">
          <span className="spacer" />
          <button onClick={close}>Cancel</button>
          <button
            className="primary"
            onClick={() => {
              set(current.map((v) => (v.id === pending.id ? pending : v)));
              close();
            }}
          >
            Ok
          </button>
        </div>
      </section>
    );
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
                <button onClick={() => choose(edit === s.id ? "" : s.id)}>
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
                <>
                  <p className="studyExplanation">
                    {studyGuide[s.name]}{" "}
                    {volumeStudies.includes(s.name) &&
                      "Requires reported tick volume."}
                  </p>
                  <StudyTabs tab={tab} view={view} />
                  {form(s)}
                  <div className="row">
                    <button
                      onClick={() => remember({ ...preferences, [s.name]: s })}
                    >
                      Save as default
                    </button>
                    <button
                      onClick={() => {
                        set(
                          current.map((v) =>
                            v.id === s.id
                              ? {
                                  ...(preferences[s.name] ?? original(s.name)),
                                  id: s.id,
                                }
                              : v,
                          ),
                        );
                        choose("");
                      }}
                    >
                      Reset to default
                    </button>
                  </div>
                </>
              )}
            </section>
          ))}
          {results.map((x) => (
            <div className="studyResult" key={x}>
              <StarButton items={stars} value={x} change={fav} />
              <button onClick={() => add(x)}>
                <span>{x}</span>
                {studyTitles[x] && <small>{studyTitles[x]}</small>}
                {volumeStudies.includes(x) && <em>Tick volume</em>}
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
  levels = true,
  live = false,
  s,
  update,
}: {
  levels?: boolean;
  live?: boolean;
  s: Style;
  update: (x: Partial<Style>) => void;
}) {
  return (
    <div className="formGrid">
      <label>
        Colour
        <Colour
          type="color"
          alpha={s.opacity}
          setAlpha={(opacity) => update({ opacity })}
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
        live={live}
        label="Width"
        min={1}
        max={12}
        v={s.width}
        change={(width) => update({ width })}
      />
      <Numeric
        live={live}
        label="Opacity %"
        min={1}
        max={100}
        v={s.opacity}
        change={(opacity) => update({ opacity })}
      />
      <Numeric
        live={live}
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
      {levels && (
        <label className="wide">
          Fibonacci levels
          <input
            value={s.levels}
            maxLength={255}
            onChange={(e) => update({ levels: e.target.value })}
          />
        </label>
      )}
    </div>
  );
}
export type Rule = {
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
export function useRules(
  allowed: boolean,
  events: AlertEvent[],
  notice: Notice,
) {
  const [rules, refresh] = useState<Rule[]>([]);
  const [health, setHealth] = useState<{
    worker: string;
    states: Record<string, string>;
  } | null>(null);
  useEffect(() => {
    if (!allowed) return;
    let running = false,
      alive = true;
    async function poll() {
      if (running) return;
      running = true;
      try {
        const result = await get("/alerts/status");
        if (alive)
          setHealth(
            typeof result.worker === "string" && result.states ? result : null,
          );
      } catch {
        if (alive) setHealth(null);
      } finally {
        running = false;
      }
    }
    void poll();
    const timer = setInterval(poll, 15000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [allowed]);
  function statusFor(symbol: string) {
    if (!health) return "Monitoring status unavailable";
    if (health.worker !== "Monitoring")
      return "Alert worker · " + health.worker;
    const state = health.states[symbol];
    if (state === "Live") return "Server monitoring active";
    if (state === "Market closed") return "Waiting for market to open";
    return "Waiting for live prices" + (state ? " · " + state : "");
  }
  const version = useRef(0);
  const load = useCallback(async () => {
    if (!allowed) return;
    const request = ++version.current;
    const { data, error } = await db!
      .from("alerts")
      .select(
        "id,symbol,frame,source,period,direction,level,recurring,enabled",
      );
    if (request !== version.current) return;
    if (error) notice("Cannot read alerts");
    else refresh(data || []);
  }, [allowed, notice]);
  useEffect(() => {
    void load();
  }, [load, events]);
  const busy = useRef(false);
  async function change(rule: Rule, remove = false) {
    if (!allowed || busy.current || (!rule.id && remove)) return false;
    busy.current = true;
    try {
      const { id, ...a } = rule;
      const req = id
        ? (remove
            ? db!.from("alerts").delete()
            : db!.from("alerts").update(a)
          ).eq("id", id)
        : db!.from("alerts").insert(a);
      const { data, error } = await req.select("id").single();
      if (error || !data) {
        notice("Alert change failed");
        return false;
      }
      await load();
      return true;
    } finally {
      busy.current = false;
    }
  }
  return { rules, change, statusFor };
}
export function Alerts({
  book,
  cell,
  events,
  notice,
  zone,
}: {
  cell: Cell;
  book: ReturnType<typeof useRules>;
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
  const [r, edit] = useState<Rule>(empty);
  const { rules, change } = book;
  async function save(rule: Rule, remove = false) {
    if (await change(rule, remove)) {
      edit(empty);
      if (!remove) notice("Alert saved · " + book.statusFor(rule.symbol));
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
              value={
                r.source === "Price" ? priceText(r.symbol, r.level) : r.level
              }
              onBlur={(e) => {
                if (r.source === "Price")
                  e.currentTarget.value = priceText(r.symbol, r.level);
              }}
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
      <p role="status">{book.statusFor(r.symbol)}</p>
      <p>
        Alerts run on the server while this app is closed. Triggered alerts are
        saved in History. Device notifications require an open or backgrounded
        app and notification permission.
      </p>
      {typeof Notification !== "undefined" && (
        <button
          onClick={async () =>
            notice(
              "Notifications · " + (await Notification.requestPermission()),
            )
          }
        >
          Enable device notifications while app is open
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
            {x.symbol} · {x.source} {x.direction}{" "}
            {x.source === "Price" ? priceText(x.symbol, x.level) : x.level}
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
          {alertText(e.message)}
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
