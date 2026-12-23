import { useState, useEffect, useRef, useCallback } from "react";
import {
  MousePointer2,
  Move,
  TrendingUp,
  Minus,
  MoveRight,
  SeparatorVertical,
  ChartNoAxesCombined,
  Square,
  Circle,
  AlignJustify,
  ChartSpline,
  Columns3,
  ArrowUpRight,
  ArrowDownRight,
  MoveVertical,
  MoveHorizontal,
  Brush,
  Pencil,
  ArrowRight,
  Type,
  Magnet,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  Ellipsis,
  Trash2,
  Redo2,
  Undo2,
  Copy,
  SlidersHorizontal,
  Settings2,
  Bell,
  Camera,
  Maximize,
  Newspaper,
  CalendarDays,
  Clock3,
  Users,
  UserRound,
  PanelRight,
  ChevronDown,
  Search,
  X,
  StepForward,
  Play,
  Pause,
  RotateCcw,
  Rewind,
  Layers3,
  ChartCandlestick,
  Grid2x2,
  LibraryBig,
  Activity,
} from "lucide-react";
import { api, db, get, User } from "./cloud";
import { reconcile, sameValue } from "./reconcile";
import { appendQuote, type QuoteWindow } from "./stream";
import Chart, { Replay } from "./Chart";
import {
  Admin,
  Alerts,
  AlertEvent,
  Sessions,
  Feed,
  StarButton,
  Settings,
  DrawingStyle,
  Indicators,
  Options,
  Templates,
} from "./Panels";
import {
  defaults,
  groups,
  names,
  Pref,
  symbols,
  tools,
  Cell,
  frames,
  stamp,
  Shape,
  Bar,
  Template,
  Study,
  Layout,
  Style,
  validFrame,
  closeAt,
  period,
} from "./domain";
const icons = [
  MousePointer2,
  Move,
  TrendingUp,
  Minus,
  MoveRight,
  SeparatorVertical,
  ChartNoAxesCombined,
  Square,
  Circle,
  AlignJustify,
  ChartSpline,
  Columns3,
  ArrowUpRight,
  ArrowDownRight,
  MoveVertical,
  MoveHorizontal,
  Brush,
  Pencil,
  ArrowRight,
  Type,
];
const allTools = ["Cursor", "Select", ...tools];
type Remote = { revision: number; body: Pref };
function useCloud(user: User, hold: boolean) {
  const paused = useRef(hold);
  paused.current = hold;
  const [p, replace] = useState<Pref>(defaults),
    [ready, mark] = useState(false),
    [status, label] = useState("Opening…"),
    [review, setReview] = useState<Remote | null>(null);
  const rev = useRef(0),
    dirty = useRef(false),
    saving = useRef(false),
    conflict = useRef(false),
    base = useRef(defaults),
    latest = useRef(defaults);
  const read = useCallback(async (): Promise<Remote | null> => {
    const { data, error } = await db!
      .from("workspaces")
      .select("revision,body")
      .eq("owner", user.id)
      .maybeSingle();
    if (error) return null;
    return {
      revision: data?.revision ?? 0,
      body: { ...defaults, ...data?.body },
    };
  }, [user.id]);

  const adopt = useCallback((remote: Remote, next: Pref) => {
    base.current = remote.body;
    rev.current = remote.revision;
    latest.current = next;
    replace(next);
    dirty.current = !sameValue(next, remote.body);
    conflict.current = false;
    setReview(null);
    mark(true);
    label(dirty.current ? "Saving…" : "Synced");
  }, []);

  const load = useCallback(
    async (force = false) => {
      if (!force && (paused.current || dirty.current || saving.current)) return;
      const revisionAtStart = rev.current;
      const remote = await read();
      if (
        paused.current ||
        rev.current !== revisionAtStart ||
        dirty.current ||
        saving.current
      )
        return;
      if (!remote) return label("Sync unavailable");
      if (force || remote.revision !== rev.current) adopt(remote, remote.body);
      else label("Synced");
    },
    [read, adopt],
  );
  useEffect(() => {
    void load(true);
    const poll = setInterval(() => load(), 12000);
    return () => clearInterval(poll);
  }, [load]);
  const update = useCallback((x: Partial<Pref>) => {
    latest.current = { ...latest.current, ...x };
    replace(latest.current);
    dirty.current = true;
    label(conflict.current ? "Review changes" : "Saving…");
  }, []);
  function resolve(prefer: "local" | "cloud") {
    if (!review || paused.current) return;
    const { merged } = reconcile(
      base.current,
      latest.current,
      review.body,
      prefer,
    );
    adopt(review, merged);
  }
  useEffect(() => {
    let alive = true;
    let deferred = false;
    async function flush() {
      if (
        !alive ||
        !dirty.current ||
        saving.current ||
        conflict.current ||
        (deferred && paused.current)
      )
        return;
      saving.current = true;
      const body = latest.current;
      try {
        const { data, error } = await (
          rev.current
            ? db!
                .from("workspaces")
                .update({ body })
                .eq("owner", user.id)
                .eq("revision", rev.current)
            : db!.from("workspaces").insert({ body })
        )
          .select("revision")
          .maybeSingle();
        if (!alive) return;
        if (error && error.code !== "23505") {
          label("Sync failed · retrying");
          return;
        }
        if (!data) {
          const remote = await read();
          if (!alive) return;
          if (!remote || !remote.revision)
            return label("Sync failed · retrying");
          if (paused.current) {
            deferred = true;
            return label("Exit replay to sync");
          }
          const { merged, conflicts } = reconcile(
            base.current,
            latest.current,
            remote.body,
          );
          if (!conflicts.length) return adopt(remote, merged);
          conflict.current = true;
          setReview(remote);
          label("Review changes");
          return;
        }
        deferred = false;
        base.current = body;
        rev.current = data.revision;
        if (latest.current === body) {
          dirty.current = false;
          label("Synced");
        }
      } finally {
        saving.current = false;
      }
    }
    const timer = setInterval(flush, 700);
    const hide = () => {
      if (document.hidden) void flush();
    };
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("beforeunload", warn);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("beforeunload", warn);
    };
  }, [user.id, read, adopt]);
  const conflicts = review
    ? reconcile(base.current, p, review.body).conflicts
    : [];
  return { p, update, ready, status, load, conflicts, review, resolve, dirty };
}
function useStream() {
  const [q, quotes] = useState<Record<string, QuoteWindow>>({}),
    [prev, previous] = useState<Record<string, number>>({}),
    [states, setStates] = useState<Record<string, string>>({}),
    [connection, set] = useState(
      api ? "Connecting" : "Market data unavailable",
    );
  useEffect(() => {
    let ws: WebSocket | undefined,
      stopped = false,
      attempt = 0,
      retry = 0,
      last = 0,
      latest: Record<string, QuoteWindow> = {},
      changed = false;
    const connect = async () => {
      if (!api || stopped) return;
      const token = (await db!.auth.getSession()).data.session?.access_token;
      if (!token || stopped) return;
      ws = new WebSocket(api.replace(/^http/, "ws") + "/stream");
      last = Date.now();
      ws.onopen = () => ws?.send(token);
      ws.onmessage = (e) => {
        if (stopped) return;
        last = Date.now();
        attempt = 0;
        const data = JSON.parse(e.data);
        if (data.states) {
          setStates(data.states);
          previous(data.previous);
          set("Connecting");
        }
        for (const x of data.quotes || []) {
          if (
            !symbols.includes(x.symbol) ||
            !Number.isFinite(x.stamp) ||
            !(x.price > 0) ||
            !Number.isFinite(x.price)
          )
            continue;
          const old = latest[x.symbol],
            next = appendQuote(old, x);
          if (next === old) continue;
          latest[x.symbol] = next;
          changed = true;
        }
      };
      ws.onclose = (e) => {
        if (stopped) return;
        setStates({});
        quotes({});
        latest = {};
        changed = false;
        set(e.code === 4403 ? "Market data unavailable" : "Reconnecting");
        retry = window.setTimeout(
          connect,
          e.code === 4403 ? 60000 : Math.min(30000, 1000 * 2 ** attempt++),
        );
      };
    };
    void connect();
    const timer = setInterval(() => {
      if (changed) {
        changed = false;
        quotes({ ...latest });
      }
      if (ws && ws.readyState < 2 && Date.now() - last > 10000) {
        set("Disconnected");
        ws.close();
      }
    }, 120);
    return () => {
      stopped = true;
      clearTimeout(retry);
      clearInterval(timer);
      ws?.close();
    };
  }, []);
  return { q, prev, states, connection };
}
export default function Terminal({
  user,
  logout,
}: {
  user: User;
  logout: () => void;
}) {
  const [i, activate] = useState(0),
    [panel, open] = useState(""),
    [more, showMore] = useState(false),
    [watch, sidebar] = useState(() => innerWidth > 900),
    [search, find] = useState(""),
    [tool, draw] = useState("Cursor"),
    [magnet, snap] = useState(false),
    [locked, lock] = useState(false),
    [hidden, hide] = useState(false),
    [selected, select] = useState(""),
    [now, time] = useState(Date.now()),
    [note, notice] = useState(""),
    [replay, play] = useState<Replay | null>(null),
    [pick, choose] = useState(false),
    [reset, reload] = useState(0),
    [events, inbox] = useState<AlertEvent[]>([]),
    [custom, input] = useState(""),
    [day, date] = useState("");
  const { p, update, ready, status, load, conflicts, review, resolve, dirty } =
      useCloud(user, !!replay || pick),
    { q, prev, states, connection } = useStream();
  const index = i < p.count ? i : 0,
    cell = p.cells[index],
    symbol = cell.symbol,
    shapes = p.draw[symbol] || [],
    visibleShapes = replay
      ? shapes.filter((d) =>
          d.points.every((pt) => pt.t <= replay.bars[replay.end - 1].time),
        )
      : shapes,
    active = visibleShapes.find((x) => x.id === selected);
  const past = useRef<Record<string, Shape[][]>>({}),
    future = useRef<Record<string, Shape[][]>>({}),
    shots = useRef<Record<number, () => void>>({});
  const toggle = (x: string) => open((v) => (v === x ? "" : x));
  function setCell(patch: Partial<Cell>) {
    if ((pick || replay) && (patch.symbol || patch.frame)) {
      notice("Exit replay to switch instruments or intervals");
      return;
    }
    update({
      cells: p.cells.map((c, j) =>
        j === index
          ? { ...c, ...patch }
          : {
              ...c,
              ...(p.syncSymbol && patch.symbol ? { symbol: patch.symbol } : {}),
              ...(p.syncFrame && patch.frame ? { frame: patch.frame } : {}),
            },
      ),
    });
    if (patch.symbol) select("");
  }
  function save(next: Shape[], push = true) {
    if (push) {
      past.current[symbol] = [
        ...(past.current[symbol] || []).slice(-39),
        shapes,
      ];
      future.current[symbol] = [];
    }
    update({ draw: { ...p.draw, [symbol]: next } });
    if (tool !== "Cursor") draw("Select");
  }
  function undo(redo = false) {
    const a = redo ? future : past,
      b = redo ? past : future,
      t = a.current[symbol]?.pop();
    if (!t) return;
    b.current[symbol] = [...(b.current[symbol] || []), shapes];
    save(t, false);
    select("");
  }
  function amend(patch: Partial<Shape>) {
    if (!active) return;
    save(shapes.map((s) => (s === active ? { ...s, ...patch } : s)));
  }
  function remove() {
    if (active && !active.locked && !locked) {
      save(shapes.filter((s) => s !== active));
      select("");
    }
  }
  function apply(t: Template) {
    if (replay) return notice("Exit replay first");
    if (t.kind === "layout") {
      const { cells, count } = t.body as Layout;
      update({ cells, count });
      activate(0);
    }
    if (t.kind === "drawing") update({ style: t.body as Style });
    if (t.kind === "indicators") setCell({ studies: t.body as Study[] });
    open("");
  }
  function selectTool(t: string) {
    draw(t);
    select("");
    hide(false);
    lock(false);
  }
  useEffect(() => {
    const timer = setInterval(() => time(Date.now()), 1000);
    const narrow = () => {
      if (innerWidth <= 900) sidebar(false);
    };
    window.addEventListener("resize", narrow);
    return () => {
      clearInterval(timer);
      window.removeEventListener("resize", narrow);
    };
  }, []);
  useEffect(() => {
    if (note) {
      const t = setTimeout(() => notice(""), 4500);
      return () => clearTimeout(t);
    }
  }, [note]);
  useEffect(() => {
    let last: number | undefined,
      alive = true;
    async function poll() {
      const { data } = await db!
        .from("notifications")
        .select("id,message,created")
        .order("id", { ascending: false })
        .limit(50);
      if (!data || !alive) return;
      if (last !== undefined)
        for (const e of data)
          if (e.id > last) {
            notice(e.message);
            if (
              typeof Notification !== "undefined" &&
              Notification.permission === "granted" &&
              document.hidden
            )
              new Notification("Dominion X", {
                body: e.message,
                tag: "dx-" + e.id,
              });
          }
      if (last !== data[0]?.id) inbox(data);
      last = data[0]?.id ?? 0;
    }
    void poll();
    const id = setInterval(poll, 12000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  function step() {
    play((v) =>
      v
        ? {
            ...v,
            end: Math.min(v.end + 1, v.bars.length),
            run: v.run && v.end + 1 < v.bars.length,
          }
        : null,
    );
  }
  useEffect(() => {
    if (replay?.run) {
      const timer = setInterval(step, 1000 / replay.speed);
      return () => clearInterval(timer);
    }
  }, [replay?.run, replay?.speed]);
  useEffect(() => {
    if (!more) return;
    const close = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest(".moreTools,.extraTools"))
        showMore(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [more]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.matches("input,textarea,select")) return;
      if (e.key === "Escape") {
        open("");
        showMore(false);
        selectTool("Cursor");
        choose(false);
      }
      if (e.key === "Delete") remove();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo(e.shiftKey);
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === " " && replay) {
        e.preventDefault();
        play({ ...replay, run: !replay.run });
      }
      if (e.key === "v") selectTool("Cursor");
      if (e.key === "t") selectTool("Trend line");
      if (e.key === "h") selectTool("Horizontal line");
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function start(r: Replay) {
    select("");
    play(r);
    choose(false);
    open("");
  }
  const requestId = useRef(0);
  const [loadingDay, setLoadingDay] = useState(false);
  useEffect(() => {
    requestId.current++;
    setLoadingDay(false);
  }, [symbol, cell.frame, day, panel, pick]);
  async function fromDay() {
    const t = Date.parse(day + "Z") / 1000,
      now = Date.now() / 1000;
    if (!Number.isFinite(t) || t >= now)
      return notice("Select a past date and time in UTC");
    const id = ++requestId.current;
    setLoadingDay(true);
    try {
      let digits: number | undefined,
        before = Math.min(
          Math.floor(now),
          Math.floor(t + period(cell.frame) * 140),
        ),
        bars: Bar[] = [];
      for (let j = 0; j < 10; j++) {
        const response = await get(
          "/history?symbol=" +
            symbol +
            "&interval=" +
            cell.frame +
            "&before=" +
            before,
        );
        if (id !== requestId.current) return;
        digits ??= response.digits;
        const part: Bar[] = response.bars;
        if (!part.length) break;
        bars = [
          ...part.filter(
            (x) => x.time < before && closeAt(x.time, cell.frame) <= now,
          ),
          ...bars,
        ];
        if (!bars.length || bars[0].time >= before) break;
        before = bars[0].time;
        if (before <= t - period(cell.frame) * 80) break;
      }
      const a = bars.findIndex((b) => b.time >= t);
      if (a < 0 || bars[a].time - t > Math.max(4 * 86400, period(cell.frame)))
        return notice("Replay history unavailable for this date");
      start({ bars, digits, start: a + 1, end: a + 1, speed: 1, run: false });
    } catch {
      if (id === requestId.current) notice("Replay history unavailable");
    } finally {
      if (id === requestId.current) setLoadingDay(false);
    }
  }
  const state = (s: string) =>
    states[s] === "Rate limited"
      ? "Market data unavailable"
      : states[s] === "Live" && (!q[s] || now - q[s].stamp > 20000)
        ? "Stale data"
        : states[s] || connection;
  if (!ready)
    return (
      <div className="center">
        {status}
        <button onClick={() => load(true)}>Retry</button>
        <button onClick={logout}>Sign out</button>
      </div>
    );
  const entry = (
    name: string,
    Icon: typeof Bell,
    action?: () => void,
    on = false,
  ) => (
    <button
      key={name}
      title={name}
      aria-label={name}
      className={on || panel === name ? "on" : ""}
      onClick={action || (() => toggle(name))}
    >
      <Icon />
    </button>
  );
  const lists = (
    <>
      <div className="panelTitle">
        <b>Watchlist</b>
        <button
          title="Collapse watchlist"
          onClick={() => {
            sidebar(false);
            open("");
          }}
        >
          <X />
        </button>
      </div>
      <div className="filter">
        <Search />
        <input
          value={search}
          onChange={(e) => find(e.target.value)}
          placeholder="Find instrument"
        />
      </div>
      <div className="watchHead">
        <span>Symbol</span>
        <span>Last</span>
        <span>Day %</span>
      </div>
      {Object.entries({ Favourites: p.stars, ...groups }).map(
        ([group, list]) => (
          <div key={group}>
            <h4>{group}</h4>
            {list
              .filter((s) =>
                (s + names[symbols.indexOf(s)])
                  .toLowerCase()
                  .includes(search.toLowerCase()),
              )
              .map((s) => {
                const price = state(s) === "Live" && !replay ? q[s] : undefined,
                  change =
                    price && prev[s] ? 100 * (price.price / prev[s] - 1) : null;
                return (
                  <div
                    className={"instrument " + (s === symbol ? "chosen" : "")}
                    key={s}
                  >
                    <StarButton
                      value={s}
                      items={p.stars}
                      change={(stars) => update({ stars })}
                    />
                    <button
                      title={names[symbols.indexOf(s)] + " · " + state(s)}
                      onClick={() => {
                        setCell({ symbol: s });
                        if (innerWidth <= 900) {
                          sidebar(false);
                          open("");
                        }
                      }}
                    >
                      <b>{s}</b>
                      <span>
                        {price ? price.price.toFixed(price.digits) : "—"}
                      </span>
                      <span
                        className={
                          change == null
                            ? ""
                            : change >= 0
                              ? "positive"
                              : "negative"
                        }
                      >
                        {change == null ? "—" : change.toFixed(2) + "%"}
                      </span>
                    </button>
                  </div>
                );
              })}
          </div>
        ),
      )}
    </>
  );
  const menu = (
    <>
      <div className="panelTitle">
        <b>{panel}</b>
        {entry("Close", X, () => open(""))}
      </div>
      <div className="content">
        {panel === "Intervals" && (
          <>
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault();
                if (!validFrame(custom))
                  return notice("Use a valid interval such as 7m or 2M");
                setCell({ frame: custom });
                open("");
              }}
            >
              <input
                placeholder="Custom · 7m"
                value={custom}
                onChange={(e) => input(e.target.value)}
              />
              <button>Apply</button>
            </form>
            <small>
              s seconds · m minutes · h hours · d days · w weeks · M months
            </small>
            <div className="frameList">
              {[...new Set([...frames, ...p.favFrames, cell.frame])].map(
                (f) => (
                  <div key={f} className="row">
                    <button
                      className={cell.frame === f ? "on" : ""}
                      onClick={() => {
                        setCell({ frame: f });
                        open("");
                      }}
                    >
                      {f}
                    </button>
                    <StarButton
                      value={f}
                      items={p.favFrames}
                      change={(favFrames) => update({ favFrames })}
                    />
                  </div>
                ),
              )}
            </div>
          </>
        )}
        {panel === "Layout" && (
          <>
            {[1, 2, 4, 8].map((count) => (
              <button
                key={count}
                className={p.count === count ? "on" : ""}
                onClick={() => {
                  update({ count });
                  activate(0);
                  open("");
                }}
              >
                {count} chart{count > 1 ? "s" : ""}
              </button>
            ))}
            <p>Configure synchronization in Settings.</p>
          </>
        )}
        {panel === "Settings" && <Settings p={p} set={update} />}
        {panel === "Drawings" && (
          <>
            <h3>{active ? active.tool : "Default style"}</h3>
            {active && (
              <div className="row">
                {entry("Lock selection", active.locked ? Unlock : Lock, () =>
                  amend({ locked: !active.locked }),
                )}
                {entry("Duplicate", Copy, () => {
                  const s = {
                    ...active,
                    id: crypto.randomUUID(),
                    points: active.points.map((pt) => ({
                      ...pt,
                      t: pt.t + period(cell.frame),
                      p: pt.p * 1.001,
                    })),
                  };
                  save([...shapes, s]);
                  select(s.id);
                })}
                {entry("Remove", Trash2, remove)}
              </div>
            )}
            {!active?.locked && !locked && (
              <DrawingStyle
                key={active?.id}
                s={active || p.style}
                update={(patch) =>
                  active
                    ? amend(patch)
                    : update({ style: { ...p.style, ...patch } })
                }
              />
            )}
            <h3>
              {symbol} · {visibleShapes.length} drawings
            </h3>
            {visibleShapes.map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  select(s.id);
                  draw("Select");
                }}
                className={s === active ? "on" : ""}
              >
                {s.tool} {s.label}
                {s.locked && <Lock />}
              </button>
            ))}
            {!replay && !!shapes.length && (
              <button
                disabled={locked}
                onClick={() => {
                  if (confirm("Delete all drawings on " + symbol + "?")) {
                    save([]);
                    select("");
                  }
                }}
              >
                Delete all drawings
              </button>
            )}
          </>
        )}
        {panel === "Indicators" && (
          <Indicators
            cell={cell}
            set={(studies) => setCell({ studies })}
            stars={p.favStudies}
            fav={(favStudies) => update({ favStudies })}
            notice={notice}
          />
        )}
        {panel === "Templates" && (
          <Templates
            p={p}
            cell={cell}
            set={update}
            apply={apply}
            style={active || p.style}
            user={user}
            notice={notice}
          />
        )}
        {panel === "Sessions" && <Sessions now={now} zone={p.zone} />}
        {panel === "Alerts" && user.can_alert && (
          <Alerts cell={cell} events={events} zone={p.zone} notice={notice} />
        )}
        {["News", "Calendar"].includes(panel) && (
          <Feed key={panel} kind={panel} zone={p.zone} />
        )}
        {panel === "Administration" && user.role === "admin" && (
          <Admin notice={notice} />
        )}
        {panel === "Workspace sync" && review && (
          <>
            <h3>Changes on another device</h3>
            {conflicts.length ? (
              <>
                <p>
                  Both devices changed these settings. Choose which version to
                  keep for the entire groups listed below.
                </p>
                <ul>
                  {conflicts.map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
                <p>
                  Changes outside these groups will be combined automatically.
                </p>
              </>
            ) : (
              <p>These changes can now be combined.</p>
            )}
            <button
              className="primary"
              onClick={() => {
                resolve("local");
                open("");
              }}
            >
              {conflicts.length
                ? "Keep this device’s changes"
                : "Combine changes"}
            </button>
            {!!conflicts.length && (
              <button
                onClick={() => {
                  resolve("cloud");
                  open("");
                }}
              >
                Use saved changes
              </button>
            )}
          </>
        )}
        {panel === "Profile" && (
          <>
            <h3>{user.email}</h3>
            <label>
              Display name
              <input
                value={p.displayName}
                maxLength={50}
                onChange={(e) => update({ displayName: e.target.value })}
              />
            </label>
            <p>
              {user.role} · {user.status}
            </p>
            <button
              className="primary"
              onClick={() => {
                if (
                  !dirty.current ||
                  confirm("Sign out and discard unsaved workspace changes?")
                )
                  logout();
              }}
            >
              Sign out
            </button>
          </>
        )}
        {panel === "Replay" && (
          <>
            <button
              className="primary"
              onClick={() => {
                choose(true);
                open("");
                draw("Cursor");
              }}
            >
              Pick a candle
            </button>
            <p>Or choose a starting date and time in UTC.</p>
            <input
              type="datetime-local"
              value={day}
              onChange={(e) => date(e.target.value)}
            />
            <button disabled={!day || loadingDay} onClick={fromDay}>
              {loadingDay ? "Loading replay…" : "Load replay"}
            </button>
          </>
        )}
      </div>
    </>
  );
  return (
    <main className={"terminal " + (p.theme === "Light" ? "light" : "")}>
      <header>
        <div className="word">
          <img src="/mark.svg" width="26" alt="" />
          DOMINION <em>X</em>
        </div>
        <button className="symbol" onClick={() => sidebar(!watch)}>
          {symbol}
          <ChevronDown />
        </button>
        <div className="favs">
          {p.favFrames.map((f) => (
            <button
              key={f}
              className={f === cell.frame ? "on" : ""}
              onClick={() => setCell({ frame: f })}
            >
              {f}
            </button>
          ))}
        </div>
        <button title="Intervals" onClick={() => toggle("Intervals")}>
          {cell.frame}
          <ChevronDown />
        </button>
        <label className="chartType">
          <ChartCandlestick />
          <select
            title="Chart type"
            value={cell.type}
            onChange={(e) => setCell({ type: e.target.value })}
          >
            <Options items={["Candles", "Line", "Heikin Ashi"]} />
          </select>
        </label>
        <button title="Indicators" onClick={() => toggle("Indicators")}>
          <Activity />
          <span>Indicators</span>
        </button>
        {!replay && (
          <button title="Replay" onClick={() => toggle("Replay")}>
            <Rewind />
            <span>Replay</span>
          </button>
        )}
        <div className="spacer" />
        {!replay && entry("Layout", Grid2x2)}
        <button
          title="More tools"
          aria-label="More tools"
          aria-expanded={more}
          className="moreTools"
          onClick={() => showMore(!more)}
        >
          <Ellipsis />
        </button>
        <div className={"extraTools" + (more ? " expanded" : "")}>
          {entry("Templates", LibraryBig, () => {
            showMore(false);
            toggle("Templates");
          })}
          {entry("Screenshot", Camera, () => {
            showMore(false);
            shots.current[index]?.();
          })}
          {entry("Fullscreen", Maximize, () => {
            showMore(false);
            if (document.fullscreenElement) void document.exitFullscreen();
            else if (document.documentElement.requestFullscreen)
              void document.documentElement.requestFullscreen();
            else notice("Use Add to Home Screen for full-screen viewing");
          })}
        </div>
      </header>
      {(replay || pick) && (
        <div className="playback">
          {replay ? (
            <>
              {entry("Restart", RotateCcw, () => {
                select("");
                play({ ...replay, end: replay.start, run: false });
              })}
              {entry(
                replay.run ? "Pause" : "Play",
                replay.run ? Pause : Play,
                () => play({ ...replay, run: !replay.run }),
              )}
              {entry("Step", StepForward, step)}
              <select
                aria-label="Speed"
                value={replay.speed}
                onChange={(e) => play({ ...replay, speed: +e.target.value })}
              >
                {[0.5, 1, 2, 5, 10, 20].map((x) => (
                  <option key={x} value={x}>
                    {x}×
                  </option>
                ))}
              </select>
              <time>
                {stamp(replay.bars[replay.end - 1].time, p.zone, true)}
              </time>
              <progress
                value={replay.end - replay.start + 1}
                max={replay.bars.length - replay.start + 1}
              />
              {replay.end - replay.start + 1} /{" "}
              {replay.bars.length - replay.start + 1}
            </>
          ) : (
            "Click the starting candle"
          )}
          <button
            onClick={() => {
              play(null);
              choose(false);
              reload((v) => v + 1);
            }}
          >
            Exit
          </button>
        </div>
      )}
      <div className="workspace">
        <nav className="tools">
          {allTools.map((t, j) =>
            entry(t, icons[j], () => selectTool(t), tool === t),
          )}
          <hr />
          {entry("Magnet", Magnet, () => snap(!magnet), magnet)}
          {entry(
            "Lock all",
            locked ? Unlock : Lock,
            () => lock(!locked),
            locked,
          )}
          {entry(
            "Hide drawings",
            hidden ? EyeOff : Eye,
            () => hide(!hidden),
            hidden,
          )}
          {entry("Drawings", SlidersHorizontal)}
          {entry("Undo", Undo2, () => undo())}
          {entry("Redo", Redo2, () => undo(true))}
        </nav>
        <div className={"charts n" + (replay || pick ? 1 : p.count)}>
          {p.cells.map(
            (c, j) =>
              j < p.count &&
              (!(replay || pick) || index === j) && (
                <Chart
                  key={[
                    j,
                    c.symbol,
                    c.frame,
                    reset,
                    replay ? "replay" : "current",
                  ].join("-")}
                  index={j}
                  active={index === j}
                  activate={() => {
                    if (j !== index) {
                      select("");
                      activate(j);
                    }
                  }}
                  p={p}
                  cell={c}
                  quote={replay ? undefined : q[c.symbol]}
                  state={state(c.symbol)}
                  now={now}
                  tool={tool}
                  hidden={hidden}
                  locked={locked}
                  magnet={magnet}
                  selected={selected}
                  select={select}
                  save={save}
                  replay={replay}
                  pick={pick}
                  onReplay={start}
                  register={(f) => (shots.current[j] = f)}
                />
              ),
          )}
        </div>
        {watch && <aside className="watch">{lists}</aside>}
        <nav className="rail">
          {entry("Watchlist", PanelRight, () => sidebar(!watch), watch)}
          {user.can_alert && entry("Alerts", Bell)}
          {entry("Calendar", CalendarDays)}
          {entry("News", Newspaper)}
          {entry("Sessions", Clock3)}
          {entry("Drawings", Layers3)}
          {entry("Settings", Settings2)}
          {user.role === "admin" && entry("Administration", Users)}
          {entry("Profile", UserRound)}
        </nav>
        {panel && <aside className="panel">{menu}</aside>}
      </div>
      <footer>
        <span className="footState">
          {replay ? "Historical replay" : state(symbol)}
        </span>
        {review ? (
          <button
            className="gold"
            onClick={() => {
              if (replay || pick)
                notice("Exit replay to review workspace changes");
              else toggle("Workspace sync");
            }}
          >
            {status}
          </button>
        ) : (
          <span>{status}</span>
        )}
        <div className="spacer" />
        <span className="powered">Powered by ICT Dominions</span>
        <button onClick={() => toggle("Sessions")}>
          {stamp(now / 1000, p.zone)} · {p.zone}
        </button>
      </footer>
      {note && (
        <div role="status" className="toast">
          {note}
        </div>
      )}
    </main>
  );
}
