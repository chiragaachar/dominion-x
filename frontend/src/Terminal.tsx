import { DrawingMenu } from "./DrawingMenu";
import { ScriptSettings } from "./ScriptSettings";
import { DraftingCompass } from "lucide-react";
import { priceDigits, priceText, alertText } from "./prices";
import { PhoneSheet, PhoneDrawings, Scrubber, usePhone } from "./Mobile";
import { toolIcon } from "./ToolIcons";
import { toolGroups } from "./toolkit";
import { Colour } from "./Colour";
import { lazy, Suspense } from "react";
import type { Tab } from "./lab/Workbench";
import { initialPaper } from "./lab/simulation";
import type { Feed as LabFeed } from "./lab/model";
import { SquareCode, Wallet } from "lucide-react";
const Workbench = lazy(() => import("./lab/Workbench"));
import { positionStyle, drawingSettings } from "./drawing";
import { Floating, DrawingEditor } from "./Studio";
import { Screener, type DailyMetrics } from "./Screener";
import { ObjectTree, AnchorEditor } from "./ObjectTree";
import { Lists, arrange } from "./Lists";
import { Opening } from "./Brand";
import { chartTypes, grids, effective } from "./appearance";
import { Preferences } from "./Preferences";
import { Templates, type Kind } from "./Templates";
import { applyLook, upgrade, layoutPatch, recentList } from "./workspace";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  Star,
  BringToFront,
  SendToBack,
  Bookmark,
  Compass,
  Share2,
  PaintBucket,
  Type,
  PencilLine,
  ChartNoAxesCombined,
  AlarmClockPlus,
  PanelsTopLeft,
  Settings as Gear,
  Ruler,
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
  Save,
  StepBack,
  Table2,
  Keyboard,
  Filter,
  Repeat2,
} from "lucide-react";
import { api, db, get, User } from "./cloud";
import { reconcile, sameValue } from "./reconcile";
import { appendQuote, type QuoteWindow } from "./stream";
import {
  Coin,
  WatchDivider,
  Picker,
  SymbolPicker,
  IntervalList,
} from "./ChartControls";
import Chart, { Replay } from "./Chart";
import {
  Admin,
  Alerts,
  useRules,
  AlertEvent,
  Sessions,
  Feed,
  StarButton,
  DrawingStyle,
  Indicators,
  Options,
} from "./Panels";
import {
  defaults,
  frames,
  groups,
  names,
  Pref,
  symbols,
  tools,
  Cell,
  stamp,
  Shape,
  Bar,
  Template,
  Look,
  Study,
  Layout,
  Style,
  validFrame,
  canonicalFrame,
  closeAt,
  period,
} from "./domain";
const allTools = ["Cursor", "Select", "Eraser", ...tools];
const toolSets = toolGroups.map((g) => Object.values(g.sections).flat());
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
      body: upgrade(data?.body),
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
    [daily, metrics] = useState<Record<string, DailyMetrics>>({}),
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
          if (data.screen) metrics(data.screen);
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
        metrics({});
        previous({});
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
  return { q, prev, daily, states, connection };
}
export default function Terminal({
  user,
  logout,
}: {
  user: User;
  logout: () => void;
}) {
  const phone = usePhone();
  const [hub, setHub] = useState(false);
  const [launched, launch] = useState(false),
    [openProgram, requestProgram] = useState<{ id: string }>(),
    [dock, setDock] = useState(false),
    [tab, setTab] = useState<Tab>("Pine editor"),
    [feed, publish] = useState<LabFeed>(),
    [replayAccount, setReplayAccount] = useState(initialPaper);
  function showLab(next: Tab) {
    open("");
    showMore(false);
    showTools(false);
    setTab(next);
    launch(true);
    setDock(true);
  }
  const [i, activate] = useState(0),
    [category, browse] = useState<Kind>("chart"),
    [panel, open] = useState(""),
    [symbolQuery, setSymbolQuery] = useState(""),
    [studyEdit, editStudy] = useState(""),
    [mobileTools, showTools] = useState(false),
    [sortBy, sort] = useState(""),
    [descending, reverse] = useState(false),
    [fly, setFly] = useState(-1),
    [collapsed, fold] = useState<string[]>(["Favourites"]),
    [more, showMore] = useState(false),
    [systemLight, system] = useState(
      () => matchMedia("(prefers-color-scheme: light)").matches,
    ),
    [inspect, inspectData] = useState(false),
    [focus, zoomChart] = useState(false),
    [watch, sidebar] = useState(() => innerWidth > 900),
    [search, find] = useState(""),
    [tool, draw] = useState("Cursor"),
    [jumpTime, setJump] = useState(""),
    [filterOpen, showFilter] = useState(false),
    [detailOpen, expandDetail] = useState(false),
    [locked, lock] = useState(false),
    [hidden, hide] = useState(false),
    [selected, selectOne] = useState(""),
    [group, setGroup] = useState<string[]>([]),
    [straight, setStraight] = useState(false),
    [control, holdControl] = useState(false),
    [shift, holdShift] = useState(false),
    [drawingPreview, previewDrawing] = useState<{
      symbol: string;
      shape: Shape;
    } | null>(null),
    [now, time] = useState(Date.now()),
    [note, notice] = useState(""),
    [replay, play] = useState<Replay | null>(null),
    [pick, choose] = useState(false),
    [reset, reload] = useState(0),
    [events, inbox] = useState<AlertEvent[]>([]),
    [custom, input] = useState(""),
    [day, date] = useState("");
  useEffect(() => {
    if (!phone) {
      setHub(false);
      showTools(false);
    }
    setFly(-1);
  }, [phone]);
  const lastReplay = useRef(0);
  useEffect(() => {
    const end = replay?.end ?? 0;
    if (end < lastReplay.current || !end) setReplayAccount(initialPaper());
    lastReplay.current = end;
  }, [replay?.end]);
  const { p, update, ready, status, load, conflicts, review, resolve, dirty } =
      useCloud(user, !!replay || pick),
    { q, prev, daily, states, connection } = useStream();
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: light)");
    const sync = () => system(media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  const design = useMemo(
    () => ({ ...p, ...effective(p, systemLight) }),
    [p, systemLight],
  );
  function select(id: string) {
    selectOne(id);
    setGroup([]);
  }
  const align = useRef<Record<number, (s: Shape) => Shape["points"]>>({});
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      holdControl(e.ctrlKey || e.metaKey);
      holdShift(e.shiftKey);
    };
    const reset = () => {
      holdControl(false);
      holdShift(false);
    };
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", reset);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", reset);
    };
  }, []);
  const book = useRules(user.can_alert, events, notice),
    magnet = p.magnetMode !== "Off";
  const watchWidth = p.watchWidth;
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
  const program = p.programs.find((pr) => pr.id === p.links[index]);
  const scriptKey = index + ":" + p.links[index];
  const options = p.scriptOptions[scriptKey] ?? {};
  const preview =
    panel === "Object settings" &&
    drawingPreview?.symbol === symbol &&
    drawingPreview.shape.id === active?.id
      ? drawingPreview.shape
      : null;
  const chartDesign = useMemo(
    () =>
      preview
        ? {
            ...design,
            draw: {
              ...design.draw,
              [symbol]: (design.draw[symbol] || []).map((shape) =>
                shape.id === preview.id ? preview : shape,
              ),
            },
          }
        : design,
    [design, preview, symbol],
  );
  const copied = useRef<{ item: Shape; symbol: string } | null>(null);
  const past = useRef<Record<string, Shape[][]>>({}),
    future = useRef<Record<string, Shape[][]>>({}),
    shots = useRef<Record<number, (action?: "copy" | "share") => void>>({});
  const ranges = useRef<Record<number, (days: number) => boolean>>({});
  useEffect(() => {
    if (fly < 0) return;
    const close = (e: PointerEvent) => {
      if (!(e.target as Element).closest(".toolset,.toolMenu")) setFly(-1);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [fly]);
  const toggle = (x: string) => {
    if (x === "Intervals") input("");
    open((v) => (v === x ? "" : x));
  };
  function openDrawingSettings() {
    previewDrawing(null);
    open("Object settings");
  }
  function symbolSearch(initial = "") {
    if (replay || pick) return notice("Exit replay to change instruments");
    setSymbolQuery(initial);
    open("Symbol search");
  }
  function showStudies(id = "") {
    editStudy(id);
    open("Indicators");
  }
  function setCell(patch: Partial<Cell>) {
    if ((pick || replay) && (patch.symbol || patch.frame)) {
      notice("Exit replay to switch instruments or intervals");
      return;
    }
    update({
      ...(patch.frame
        ? { recentFrames: recentList(p.recentFrames, patch.frame, "frame") }
        : {}),
      ...(patch.symbol
        ? { recentSymbols: recentList(p.recentSymbols, patch.symbol, "symbol") }
        : {}),
      cells: p.cells.map((c, j) =>
        j === index
          ? { ...c, ...patch }
          : j >= p.count
            ? c
            : {
                ...c,
                ...(p.syncFrame && patch.frame ? { frame: patch.frame } : {}),
                ...(p.syncSymbol && patch.symbol
                  ? { symbol: patch.symbol }
                  : {}),
              },
      ),
    });
    if (patch.symbol || patch.frame) selectTool("Cursor");
  }
  function save(next: Shape[], push = true, style?: Style) {
    if (push) {
      past.current[symbol] = [
        ...(past.current[symbol] || []).slice(-39),
        shapes,
      ];
      future.current[symbol] = [];
    }
    const edited = push && active && next.find((s) => s.id === active.id);
    let remembered: Pref["toolStyles"] | undefined;
    if (edited && active && edited !== active) {
      const settings = drawingSettings(edited, edited.tool);
      if (!sameValue(settings, drawingSettings(active, active.tool)))
        remembered = { ...p.toolStyles, [edited.tool]: settings };
      // The existing explicit position preset also applies to the other
      // direction, even if it already has its own remembered appearance.
      if (style?.detail?.position && edited.tool.endsWith("position")) {
        const other =
          edited.tool === "Long position" ? "Short position" : "Long position";
        const target = p.toolStyles[other];
        if (target)
          remembered = {
            ...(remembered ?? p.toolStyles),
            [other]: {
              ...target,
              detail: { ...target.detail, position: style.detail.position },
            },
          };
      }
    }
    update({
      ...(remembered ? { toolStyles: remembered } : {}),
      draw: { ...p.draw, [symbol]: next },
      ...(style ? { style } : {}),
    });
  }
  function undo(redo = false) {
    const a = redo ? future : past,
      b = redo ? past : future,
      t = a.current[symbol]?.pop();
    if (!t) return;
    b.current[symbol] = [...(b.current[symbol] || []), shapes];
    save(t, false);
    selectTool("Cursor");
  }
  function amend(patch: Partial<Shape>) {
    if (!active) return;
    save(shapes.map((s) => (s === active ? { ...s, ...patch } : s)));
  }
  function duplicate(item: Shape) {
    if (locked || hidden) return notice("Unlock and show drawings first");
    const copy = {
      ...item,
      locked: false,
      id: crypto.randomUUID(),
      points: item.points.map((pt) => ({
        ...pt,
        t: pt.t + (replay ? 0 : period(cell.frame)),
        p: pt.p * 1.001,
      })),
    };
    if (
      replay &&
      copy.points.some((pt) => pt.t > replay.bars[replay.end - 1].time)
    )
      return notice("Drawing is outside replay history");
    save([...shapes, copy]);
    select(copy.id);
    draw("Select");
  }
  function remove() {
    if (group.length && !locked && !hidden) {
      const ids = new Set(
        visibleShapes
          .filter((s) => !s.locked && !s.hidden && group.includes(s.id))
          .map((s) => s.id),
      );
      if (ids.size) save(shapes.filter((s) => !ids.has(s.id)));
      selectTool("Cursor");
      return;
    }
    if (active && !active.locked && !active.hidden && !locked && !hidden) {
      save(shapes.filter((s) => s !== active));
      selectTool("Cursor");
    }
  }
  function apply(t: Template | Look) {
    if (replay || pick) return notice("Exit replay first");
    if ("appearance" in t) {
      update(applyLook(p, index, t));
      open("");
      return;
    }
    if (t.kind === "layout") {
      update(layoutPatch(t.body as Layout));
      zoomChart(false);
      selectTool("Cursor");
      activate(0);
    }
    if (t.kind === "drawing") {
      if (!t.tool || (active && t.tool !== active.tool))
        return notice("Choose a matching drawing tool");
      if (active && !active.locked && !locked)
        amend({ detail: undefined, ...(t.body as Style) });
      else if (t.tool)
        update({ toolStyles: { ...p.toolStyles, [t.tool]: t.body as Style } });
    }
    if (t.kind === "indicators") setCell({ studies: t.body as Study[] });
    open("");
  }
  function selectTool(t: string) {
    setFly(-1);
    showTools(false);
    select("");
    if (t !== "Cursor" && (hidden || locked)) {
      draw("Cursor");
      notice(
        hidden ? "Show drawings to edit them" : "Unlock drawings to edit them",
      );
      return;
    }
    draw(t);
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
            notice(alertText(e.message));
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
      if ((e.target as HTMLElement)?.closest(".lab")) return;
      if (
        document.querySelector("dialog[open]") ||
        [
          "Symbol search",
          "Indicators",
          "Settings",
          "Screener",
          "Object settings",
          "Script settings",
        ].includes(panel)
      )
        return;
      if (
        e.key !== "Escape" &&
        (e.target as HTMLElement)?.closest(
          "input,textarea,select,[contenteditable=true]",
        )
      )
        return;
      if (e.key === "Escape") {
        if (panel) {
          open("");
          return;
        }
        open("");
        showMore(false);
        selectTool("Cursor");
        choose(false);
      }
      // Menus own keyboard focus. Do not mutate drawings behind a panel.
      if (panel || e.defaultPrevented || e.isComposing) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        browse("layout");
        open("Templates");
        return;
      }
      if ((e.metaKey || e.ctrlKey) && !panel) {
        if (
          e.key.toLowerCase() === "c" &&
          active &&
          !window.getSelection()?.toString()
        ) {
          e.preventDefault();
          copied.current = { item: active, symbol };
          notice("Drawing copied");
          return;
        }
        if (e.key.toLowerCase() === "v" && copied.current?.symbol === symbol) {
          e.preventDefault();
          duplicate(copied.current.item);
          return;
        }
      }
      if (!panel && e.altKey && e.shiftKey && e.code === "KeyR") {
        e.preventDefault();
        selectTool("Rectangle");
        return;
      }
      if (!panel && e.altKey && e.code === "KeyT") {
        e.preventDefault();
        selectTool("Trend line");
        return;
      }
      if (!panel && e.altKey && e.code === "KeyF") {
        e.preventDefault();
        selectTool("Fib retracement");
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        if (active || group.length) {
          e.preventDefault();
          remove();
        }
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === "y") {
        e.preventDefault();
        undo(true);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo(e.shiftKey);
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!panel && !pick && !replay && /^[1-9]$/.test(e.key)) {
        e.preventDefault();
        input(e.key);
        open("Intervals");
        return;
      }
      if (e.key === "?") {
        e.preventDefault();
        toggle("Shortcuts");
        return;
      }
      if (replay && ["ArrowLeft", "ArrowRight"].includes(e.key)) {
        e.preventDefault();
        play({
          ...replay,
          run: false,
          end: Math.max(
            replay.start,
            Math.min(
              replay.bars.length,
              replay.end + (e.key === "ArrowRight" ? 1 : -1),
            ),
          ),
        });
        return;
      }
      if (e.key === " " && replay) {
        e.preventDefault();
        play({ ...replay, run: !replay.run });
      }
      if (
        !panel &&
        !replay &&
        !pick &&
        /^[a-z]$/i.test(e.key) &&
        !["v", "t", "h"].includes(e.key.toLowerCase())
      ) {
        e.preventDefault();
        symbolSearch(e.key.toUpperCase());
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
      <Opening>
        {status}{" "}
        {status !== "Opening…" && (
          <>
            <button onClick={() => load(true)}>Retry</button>
            <button onClick={logout}>Sign out</button>
          </>
        )}
      </Opening>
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
  function watchValue(s: string) {
    if (sortBy === "Symbol") return s;
    if (replay || state(s) !== "Live") return null;
    if (sortBy === "Ask") return q[s].ask ?? null;
    if (sortBy === "Spread")
      return q[s].ask == null ? null : q[s].ask! - q[s].price;
    if (sortBy === "Last" || sortBy === "Bid") return q[s].price;
    if (!prev[s]) return null;
    return sortBy === "Chg%" ? q[s].price / prev[s] - 1 : q[s].price - prev[s];
  }
  function compare(a: string, b: string) {
    if (!sortBy) return 0;
    const x = watchValue(a),
      y = watchValue(b);
    if (x === null || y === null)
      return Number(x === null) - Number(y === null);
    return (
      (descending ? -1 : 1) *
      (typeof x === "string" ? x.localeCompare(String(y)) : x - Number(y))
    );
  }
  function dailyChange(s: string) {
    const quote = !replay && state(s) === "Live" ? q[s] : undefined;
    if (!quote || !prev[s]) return null;
    const delta = quote.price - prev[s],
      sign = delta > 0 ? "+" : "";
    return {
      tone: delta >= 0 ? "positive" : "negative",
      points: sign + priceText(s, delta),
      percent: sign + ((delta / prev[s]) * 100).toFixed(2) + "%",
    };
  }
  const detail = dailyChange(symbol);
  const customList = p.lists.find((x) => x.id === p.activeList);
  const quotesView = p.watchFields === "Quotes";
  const lists = (
    <>
      <div className="panelTitle">
        <b>Watchlist</b>
        <div className="spacer" />
        <button
          title="Filter instruments"
          aria-expanded={filterOpen}
          onClick={() => {
            if (filterOpen) find("");
            showFilter(!filterOpen);
          }}
        >
          <Search />
        </button>
        {!customList && (
          <button
            title={p.flatWatch ? "Group symbols" : "Flatten watchlist"}
            onClick={() => update({ flatWatch: !p.flatWatch })}
          >
            <Layers3 />
          </button>
        )}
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
      <Lists
        p={p}
        set={(patch) => {
          sort("");
          update(patch);
        }}
        notice={notice}
      />
      <div className={"filter" + (filterOpen ? "" : " closed")}>
        <Search />
        <input
          value={search}
          onChange={(e) => find(e.target.value)}
          placeholder="Find instrument"
        />
      </div>
      <div className="watchHead">
        {(quotesView
          ? ["Symbol", "Bid", "Ask", "Spread"]
          : ["Symbol", "Last", "Chg", "Chg%"]
        ).map((name) => (
          <button
            key={name}
            title={"Sort by " + name}
            onClick={() => {
              const same = name === sortBy;
              sort(same && descending ? "" : name);
              reverse(same && !descending);
            }}
          >
            {name}
            {name === sortBy ? (descending ? " ↓" : " ↑") : ""}
          </button>
        ))}
      </div>
      {Object.entries(
        customList
          ? { [customList.name]: customList.items }
          : p.flatWatch
            ? { "": symbols }
            : { Favourites: p.stars, ...groups },
      ).map(([group, list]) => (
        <div key={group}>
          {group && (
            <h4>
              <button
                aria-expanded={!!search || !collapsed.includes(group)}
                onClick={() =>
                  fold((a) =>
                    a.includes(group)
                      ? a.filter((g) => g !== group)
                      : [...a, group],
                  )
                }
              >
                <ChevronDown />
                {group}
              </button>
            </h4>
          )}
          {(search || !collapsed.includes(group)) &&
            list
              .filter((s) =>
                (s + names[symbols.indexOf(s)])
                  .toLowerCase()
                  .includes(search.toLowerCase()),
              )
              .sort(compare)
              .map((s) => {
                const price = state(s) === "Live" && !replay ? q[s] : undefined,
                  change = dailyChange(s);
                return (
                  <div
                    className={"instrument " + (s === symbol ? "chosen" : "")}
                    key={s}
                    draggable={!!customList && !sortBy}
                    onDragStart={(e) =>
                      e.dataTransfer.setData("watch-symbol", s)
                    }
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      if (!customList || sortBy) return;
                      const items = arrange(
                        customList.items,
                        e.dataTransfer.getData("watch-symbol"),
                        s,
                      );
                      if (items !== customList.items)
                        update({
                          lists: p.lists.map((l) =>
                            l === customList ? { ...l, items } : l,
                          ),
                        });
                    }}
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
                      <b>
                        <Coin symbol={s} />
                        {s}
                        {phone && (
                          <small>
                            {price
                              ? names[symbols.indexOf(s)]
                              : replay
                                ? "Replay"
                                : state(s)}
                          </small>
                        )}
                      </b>
                      <span>{price ? priceText(s, price.price) : "—"}</span>
                      {quotesView ? (
                        <>
                          <span>
                            {price?.ask != null ? priceText(s, price.ask) : "—"}
                          </span>
                          <span>
                            {price?.ask != null
                              ? priceText(s, price.ask - price.price)
                              : "—"}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className={change?.tone}>
                            {change?.points ?? "—"}
                          </span>
                          <span className={change?.tone}>
                            {change?.percent ?? "—"}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
        </div>
      ))}
    </>
  );
  const intervalQuery = custom
    .trim()
    .replace(/[SHDW]$/, (unit) => unit.toLowerCase());
  const menu = (
    <>
      <div className="panelTitle">
        <b>{panel}</b>
        {entry("Close", X, () => open(""))}
      </div>
      <div className="content">
        {panel === "Shortcuts" && <ShortcutReference />}
        {panel === "Intervals" && (
          <>
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault();
                const value = intervalQuery;
                const f = /^\d+$/.test(value) ? value + "m" : value;
                if (!validFrame(f))
                  return notice("Use a valid interval such as 7m or 2M");
                setCell({ frame: canonicalFrame(f) });
                input("");
                open("");
              }}
            >
              <input
                autoFocus
                aria-label="Search or enter interval"
                placeholder="Search or enter 7m"
                value={custom}
                onChange={(e) => input(e.target.value)}
              />
              <button>Apply</button>
            </form>
            <small>
              s seconds · m minutes · h hours · d days · w weeks · M months
            </small>
            {!!p.recentFrames.length && !custom && (
              <div className="recentFrames">
                {p.recentFrames.map((f) => (
                  <button
                    key={f}
                    title={"Recent " + f}
                    onClick={() => {
                      setCell({ frame: f });
                      open("");
                    }}
                  >
                    {f}
                  </button>
                ))}
              </div>
            )}
            <p>
              Tick intervals need a complete tick history and are unavailable.
            </p>
            <IntervalList
              query={intervalQuery}
              current={cell.frame}
              stars={p.favFrames}
              fav={(favFrames) => update({ favFrames })}
              choose={(frame) => {
                setCell({ frame });
                input("");
                open("");
              }}
            />
          </>
        )}
        {panel === "Layout" && (
          <>
            {grids.map((count) => (
              <button
                key={count}
                className={p.count === count ? "on" : ""}
                onClick={() => {
                  update({ count });
                  zoomChart(false);
                  selectTool("Cursor");
                  activate(0);
                  open("");
                }}
              >
                <span
                  className={"layoutIcon n" + count}
                  style={{
                    gridTemplateColumns:
                      "repeat(" + columns(count, "Grid") + ",1fr)",
                  }}
                >
                  {Array.from({ length: count }, (_, n) => (
                    <i key={n} />
                  ))}
                </span>
                {count} chart{count > 1 ? "s" : ""}
              </button>
            ))}
            <label className="arrange">
              Arrangement
              <select
                aria-label="Arrangement"
                value={p.arrangement}
                onChange={(e) => update({ arrangement: e.target.value })}
              >
                <Options items={["Grid", "Rows", "Columns"]} />
              </select>
            </label>
            <p>Sync across charts</p>
            {(
              [
                ["syncSymbol", "Symbol"],
                ["syncFrame", "Interval"],
                ["syncCross", "Crosshair"],
                ["syncTime", "Time range"],
              ] as const
            ).map(([key, name]) => (
              <label className="arrange" key={key}>
                {name}
                <input
                  type="checkbox"
                  checked={p[key]}
                  onChange={(event) => update({ [key]: event.target.checked })}
                />
              </label>
            ))}
            <p>
              Symbol and interval changes apply to the current grid. Large grids
              use more memory.
            </p>
          </>
        )}

        {panel === "Drawings" && (
          <>
            <h3>{active ? active.tool : "Default style"}</h3>
            {active && !locked && (
              <div className="row">
                {entry("Lock selection", active.locked ? Unlock : Lock, () =>
                  amend({ locked: !active.locked }),
                )}
                {entry("Duplicate", Copy, () => duplicate(active))}
                {!active.locked && entry("Remove", Trash2, remove)}
              </div>
            )}
            {active && !active.locked && !locked && (
              <AnchorEditor
                digits={priceDigits(symbol)}
                key={active.id + JSON.stringify(active.points.slice(0, 3))}
                s={active}
                edit={amend}
                maxTime={replay ? replay.bars[replay.end - 1].time : Infinity}
              />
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
            {active && p.toolStyles[active.tool] && (
              <button
                onClick={() => {
                  const toolStyles = { ...p.toolStyles };
                  delete toolStyles[active.tool];
                  update({ toolStyles });
                }}
              >
                Forget saved style for {active.tool}
              </button>
            )}
            <h3>
              {symbol} · {visibleShapes.length} drawings
            </h3>
            <ObjectTree
              key={symbol + index}
              shapes={shapes}
              visible={visibleShapes}
              save={save}
              selected={active}
              select={(id) => {
                select(id);
                draw("Select");
              }}
              studies={cell.studies}
              update={(studies) => setCell({ studies })}
              edit={showStudies}
              locked={locked}
              frame={cell.frame}
            />
            {!replay && shapes.some((s) => !s.locked) && (
              <button
                disabled={locked}
                onClick={() => {
                  if (
                    confirm("Delete all unlocked drawings on " + symbol + "?")
                  ) {
                    save(shapes.filter((s) => s.locked));
                    select("");
                  }
                }}
              >
                Delete unlocked drawings
              </button>
            )}
          </>
        )}
        {panel === "Templates" && (
          <Templates
            initial={category}
            drawingTool={active?.tool ?? tool}
            key={category}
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
          <Alerts
            book={book}
            cell={cell}
            events={events}
            zone={p.zone}
            notice={notice}
          />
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
  function fullscreen() {
    showMore(false);
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (document.documentElement.requestFullscreen)
      void document.documentElement
        .requestFullscreen()
        .catch(() => notice("Use Add to Home Screen for full-screen viewing"));
    else notice("Use Add to Home Screen for full-screen viewing");
  }
  const backToChart = () => {
    open("");
    sidebar(false);
    setDock(false);
    setHub(false);
    showTools(false);
  };
  const openHub = () => {
    backToChart();
    setHub(true);
  };
  const hubAction = (title: string, icon: typeof Bell, fn?: () => void) =>
    entry(title, icon, () => {
      setHub(false);
      if (fn) fn();
      else open(title);
    });
  const pickStyle = () => {
    browse("chart");
    open("Templates");
  };
  const capture = () => shots.current[index]?.();
  return (
    <main className={"terminal " + (design.theme === "Light" ? "light" : "")}>
      {phone ? (
        <>
          <header className="chartActions" aria-label="Chart actions">
            <Scrubber
              symbol
              title="Symbol search"
              value={symbol}
              items={
                customList?.items.length
                  ? [...customList.items].sort(compare)
                  : p.flatWatch
                    ? [...symbols].sort(compare)
                    : Object.values(groups).flatMap((group) =>
                        [...group].sort(compare),
                      )
              }
              choose={(symbol) => setCell({ symbol })}
              open={() => symbolSearch()}
            />
            <Scrubber
              title="Intervals"
              value={cell.frame}
              items={p.favFrames.length ? p.favFrames : frames}
              choose={(frame) => setCell({ frame })}
              open={() => toggle("Intervals")}
            />
            <button
              title="Drawing tools"
              aria-label="Drawing tools"
              aria-expanded={mobileTools}
              className={tool !== "Cursor" ? "on" : ""}
              onClick={() => {
                backToChart();
                showTools(true);
              }}
            >
              <PencilLine />
            </button>
            {entry("Indicators", ChartNoAxesCombined, () => showStudies())}
            {entry("More tools", Ellipsis, openHub)}
            <div className="phoneHistory">
              {entry("Undo", Undo2, () => undo())}
              {entry("Redo", Redo2, () => undo(true))}
              {entry("Fullscreen", Maximize, fullscreen)}
              {entry("Image options", Share2, () => {
                backToChart();
                open("Image options");
              })}
            </div>
          </header>
          <nav className="rail phoneTabs" aria-label="Workspace">
            {entry(
              "Watchlist",
              Bookmark,
              () => {
                backToChart();
                sidebar(!watch);
              },
              watch,
            )}
            {entry(
              "Chart",
              ChartCandlestick,
              backToChart,
              !watch && !panel && !dock && !hub,
            )}
            {entry("Explore", Compass, openHub, hub)}
            <button
              title="Script and strategy tools"
              aria-label="Script and strategy tools"
              className={dock ? "on" : ""}
              onClick={() => {
                backToChart();
                if (!dock) showLab("Pine editor");
              }}
            >
              <SquareCode />
              Scripts
            </button>
            {entry("Profile", UserRound, () => {
              backToChart();
              if (panel !== "Profile") open("Profile");
            })}
          </nav>
          {hub && (
            <PhoneSheet title="Analysis hub" close={() => setHub(false)}>
              <div className="sheetBody">
                <div className="tileGrid hubGrid">
                  {!replay && !pick && hubAction("Layout", Grid2x2)}
                  {hubAction("Save layout", Save, () => {
                    browse("layout");
                    open("Templates");
                  })}
                  {hubAction("Chart settings", Gear, () => open("Settings"))}
                  {hubAction("Templates", LibraryBig, pickStyle)}
                  {hubAction("Screenshot", Camera, capture)}
                  {hubAction("Full screen", Maximize, fullscreen)}
                </div>
                <h3>Tools</h3>
                <div className="tileGrid hubGrid">
                  {hubAction("Add indicators", ChartNoAxesCombined, () =>
                    showStudies(),
                  )}
                  {user.can_alert && hubAction("Alerts", Bell)}
                  {!replay && !pick && hubAction("Replay", Rewind)}
                  <label className="typeTile">
                    <ChartCandlestick />
                    Chart type
                    <select
                      title="Chart type"
                      value={cell.type}
                      onChange={(e) => {
                        setCell({ type: e.target.value });
                        setHub(false);
                      }}
                    >
                      <Options items={chartTypes} />
                    </select>
                  </label>
                  {hubAction("Object tree", Layers3, () => open("Drawings"))}
                  {hubAction("Go to date", CalendarDays)}
                  {hubAction("Data window", Table2, () =>
                    inspectData(!inspect),
                  )}
                  {hubAction("Paper trading", Wallet, () =>
                    showLab("Paper trading"),
                  )}
                  {hubAction("Pine editor", SquareCode, () =>
                    showLab("Pine editor"),
                  )}
                </div>
                <h3>Markets</h3>
                <div className="tileGrid hubGrid">
                  {!replay && !pick && hubAction("Screener", Filter)}
                  {hubAction("Calendar", CalendarDays)}
                  {hubAction("News", Newspaper)}
                  {hubAction("Sessions", Clock3)}
                  {hubAction("Shortcuts", Keyboard)}
                  {user.role === "admin" && hubAction("Administration", Users)}
                </div>
                <p className="syncInfo">
                  {status} · {p.zone}
                </p>
              </div>
            </PhoneSheet>
          )}
          {mobileTools && (
            <PhoneDrawings
              {...{ p, update, tool, locked, hidden }}
              choose={selectTool}
              close={() => showTools(false)}
              toggleLock={() => {
                selectTool("Cursor");
                lock(!locked);
              }}
              toggleHidden={() => {
                selectTool("Cursor");
                hide(!hidden);
              }}
              tree={() => {
                showTools(false);
                open("Drawings");
              }}
              remove={
                active && !active.locked && !locked
                  ? () => {
                      showTools(false);
                      remove();
                    }
                  : undefined
              }
            />
          )}
        </>
      ) : (
        <header>
          <div className="word" title="Dominion X">
            <img src="/mark.svg" width="26" alt="" />
            DOMINION <em>X</em>
          </div>
          <button
            className="symbol"
            title="Symbol search"
            onClick={() => symbolSearch()}
          >
            <Search />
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
                {(
                  { "1d": "D", "1w": "W", "1M": "M" } as Record<string, string>
                )[f] ?? f}
              </button>
            ))}
          </div>
          <button title="Intervals" onClick={() => toggle("Intervals")}>
            <span
              className={
                p.favFrames.includes(cell.frame)
                  ? "duplicateFrame"
                  : "uniqueFrame"
              }
            >
              {cell.frame}
            </span>
            <ChevronDown />
          </button>
          <label className="chartType">
            <ChartCandlestick />
            <select
              title="Chart type"
              value={cell.type}
              onChange={(e) => setCell({ type: e.target.value })}
            >
              <Options items={chartTypes} />
            </select>
          </label>
          <button title="Indicators" onClick={() => showStudies()}>
            <ChartNoAxesCombined />
            <span>Indicators</span>
          </button>
          {user.can_alert && (
            <button className="topAlert" onClick={() => toggle("Alerts")}>
              <AlarmClockPlus />
              Alert
            </button>
          )}
          {!replay && (
            <button title="Replay" onClick={() => toggle("Replay")}>
              <Rewind />
              <span>Replay</span>
            </button>
          )}
          <div className="historyTools">
            {entry("Undo", Undo2, () => undo())}
            {entry("Redo", Redo2, () => undo(true))}
          </div>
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
            {entry("Shortcuts", Keyboard, () => {
              showMore(false);
              toggle("Shortcuts");
            })}
            {entry("Chart settings", Gear, () => {
              showMore(false);
              toggle("Settings");
            })}
            {entry("Save layout", Save, () => {
              browse("layout");
              open("Templates");
              showMore(false);
            })}
            {entry("Templates", LibraryBig, () => {
              browse("chart");
              showMore(false);
              toggle("Templates");
            })}
            {entry("Screenshot", Camera, () => {
              showMore(false);
              shots.current[index]?.();
            })}
            {entry("Fullscreen", Maximize, fullscreen)}
          </div>
        </header>
      )}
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
              <button
                title="Previous candle"
                disabled={replay.end === replay.start}
                onClick={() =>
                  play({ ...replay, run: false, end: replay.end - 1 })
                }
              >
                <StepBack />
              </button>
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
        {!phone && (
          <nav aria-label="Drawing toolbar" className="tools">
            {toolSets.map((ids, k) => {
              const j = ids.includes(tool) ? tool : ids[0];
              return (
                <div className="toolset" key={k}>
                  {entry(j, toolIcon(j), () => selectTool(j), tool === j)}
                  {ids.length > 1 && (
                    <button
                      className="expandTools"
                      aria-label={toolGroups[k].name + " tools"}
                      aria-expanded={fly === k}
                      onClick={() => setFly(fly === k ? -1 : k)}
                    >
                      <ChevronDown />
                    </button>
                  )}
                </div>
              );
            })}
            <hr />
            {entry(
              "Measure",
              Ruler,
              () => selectTool("Measure"),
              tool === "Measure",
            )}
            <div className="toolset">
              {entry(
                "Magnet",
                Magnet,
                () => update({ magnetMode: magnet ? "Off" : "Weak" }),
                magnet || control,
              )}
              <button
                className="expandTools"
                aria-label="Magnet options"
                aria-expanded={fly === 8}
                onClick={() => setFly(fly === 8 ? -1 : 8)}
              >
                <ChevronDown />
              </button>
            </div>
            {entry(
              "Stay in drawing mode",
              Repeat2,
              () => update({ keepDrawing: !p.keepDrawing }),
              p.keepDrawing,
            )}
            {entry(
              "Lock all",
              locked ? Unlock : Lock,
              () => {
                selectTool("Cursor");
                lock(!locked);
              },
              locked,
            )}
            {entry(
              "Hide drawings",
              hidden ? EyeOff : Eye,
              () => {
                selectTool("Cursor");
                hide(!hidden);
              },
              hidden,
            )}
            {entry("Drawings", SlidersHorizontal)}
            <button
              title="Remove selection"
              disabled={(!group.length && (!active || active.locked)) || locked}
              onClick={remove}
            >
              <Trash2 />
            </button>
            <div className="starToggle">
              {entry(
                "Show favorite tools",
                Star,
                () => update({ showFavorites: !p.showFavorites }),
                p.showFavorites,
              )}
            </div>
            <div className="mobileHistory">
              {entry("Undo drawing", Undo2, () => undo())}
              {entry("Redo drawing", Redo2, () => undo(true))}
            </div>
          </nav>
        )}
        {!phone && fly >= 0 && (
          <div
            className="toolMenu"
            style={{
              top:
                "min(" +
                (fly * 35 + 4) +
                "px, max(0px, 100% - " +
                (fly === 8
                  ? 136
                  : toolSets[fly].length * 38 +
                    Object.keys(toolGroups[fly].sections).length * 32 +
                    18) +
                "px))",
            }}
          >
            {fly === 8
              ? ["Weak", "Strong", "Off"].map((mode) => (
                  <button
                    key={mode}
                    className={p.magnetMode === mode ? "on" : ""}
                    onClick={() => {
                      update({ magnetMode: mode });
                      setFly(-1);
                    }}
                  >
                    <Magnet />
                    {mode === "Off" ? "Off" : mode + " magnet"}
                  </button>
                ))
              : toolSets[fly].map((j) => {
                  const Icon = toolIcon(j);
                  const heading = Object.entries(toolGroups[fly].sections).find(
                    ([, items]) => items[0] === j,
                  )?.[0];
                  return (
                    <div key={j}>
                      {heading && <h4>{heading}</h4>}
                      <div className="toolOption">
                        <button
                          className={j === tool ? "on" : ""}
                          onClick={() => selectTool(j)}
                        >
                          <Icon />
                          <span>{j}</span>
                          <kbd>
                            {
                              (
                                {
                                  "Trend line": "Alt T",
                                  Rectangle: "Alt ⇧ R",
                                  "Fib retracement": "Alt F",
                                } as Record<string, string>
                              )[j]
                            }
                          </kbd>
                        </button>
                        {fly > 0 && (
                          <StarButton
                            items={p.favoriteTools}
                            value={j}
                            change={(favoriteTools) =>
                              update({ favoriteTools })
                            }
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
          </div>
        )}
        {!(phone && watch) &&
          !panel &&
          !pick &&
          !hidden &&
          !locked &&
          (p.showFavorites ? (
            <Floating
              name="Favorite drawing tools"
              spot={phone ? p.phoneFavoriteSpot : p.favoriteSpot}
              save={(favoriteSpot) =>
                update(
                  phone
                    ? { phoneFavoriteSpot: favoriteSpot }
                    : { favoriteSpot },
                )
              }
            >
              {["Cursor", ...p.favoriteTools]
                .filter((v) => allTools.includes(v) || v === "Measure")
                .map((v) =>
                  entry(
                    "Favorite tool · " + v,
                    v === "Measure" ? Ruler : toolIcon(v),
                    () => selectTool(v),
                    tool === v,
                  ),
                )}
            </Floating>
          ) : (
            <button
              className="favoriteTools restoreFavorites"
              title="Restore favorite drawing tools"
              aria-label="Restore favorite drawing tools"
              onClick={() => update({ showFavorites: true })}
            >
              <Star size={18} />
              Favorites
            </button>
          ))}
        {!!group.length && !panel && (
          <div
            className="groupSelection"
            role="toolbar"
            aria-label="Selected drawings"
          >
            <span>{group.length} selected</span>
            <button title="Delete selected drawings" onClick={remove}>
              <Trash2 />
            </button>
            <button
              title="Clear selection"
              onClick={() => selectTool("Cursor")}
            >
              <X />
            </button>
          </div>
        )}
        {active &&
          !(phone && watch) &&
          !active.hidden &&
          (!active.frame || active.frame === cell.frame) &&
          !hidden &&
          !panel &&
          !pick && (
            <Floating
              name="Selected drawing"
              editor
              spot={phone ? p.phoneEditorSpot : p.editorSpot}
              save={(editorSpot) =>
                update(phone ? { phoneEditorSpot: editorSpot } : { editorSpot })
              }
            >
              <DrawingMenu
                key={active.id}
                shape={active}
                p={p}
                save={update}
                disabled={locked || active.locked}
                apply={(style) =>
                  amend({
                    ...style,
                    detail: style.detail,
                    ...(active.label && !style.label
                      ? { label: active.label }
                      : {}),
                  })
                }
              />
              {active.tool === "Trend line" && (
                <button
                  title="Straight trend line (Shift)"
                  aria-pressed={straight || shift}
                  className={straight || shift ? "on" : ""}
                  disabled={locked || active.locked}
                  onClick={() => {
                    if (!straight && align.current[index])
                      amend({ points: align.current[index](active) });
                    setStraight(!straight);
                  }}
                >
                  <DraftingCompass />
                </button>
              )}
              <label
                className="inkPicker"
                title="Drawing colour"
                style={{ "--sample": active.color } as React.CSSProperties}
              >
                <PencilLine />
                <Colour
                  type="color"
                  aria-label="Drawing colour"
                  disabled={locked || active.locked}
                  alpha={active.opacity}
                  setAlpha={(opacity) => amend({ opacity })}
                  value={active.color}
                  onChange={(e) => amend({ color: e.target.value })}
                />
              </label>
              {active.tool.endsWith("position") &&
                (["textColor", "targetColor", "stopColor"] as const).map(
                  (key) => (
                    <label
                      key={key}
                      className="inkPicker"
                      style={
                        {
                          "--sample": positionStyle(active)[key],
                        } as React.CSSProperties
                      }
                      title={
                        key === "textColor"
                          ? "Position text colour"
                          : key === "targetColor"
                            ? "Position target colour"
                            : "Position stop colour"
                      }
                    >
                      {key === "textColor" ? (
                        <Type />
                      ) : (
                        <PaintBucket
                          className={key === "stopColor" ? "stopBucket" : ""}
                        />
                      )}
                      <Colour
                        type="color"
                        aria-label={
                          key === "textColor"
                            ? "Position text colour"
                            : key === "targetColor"
                              ? "Position target colour"
                              : "Position stop colour"
                        }
                        disabled={locked || active.locked}
                        alpha={
                          key === "targetColor"
                            ? positionStyle(active).targetFill
                            : positionStyle(active).stopFill
                        }
                        setAlpha={
                          key === "textColor"
                            ? undefined
                            : (v) =>
                                amend({
                                  detail: {
                                    ...active.detail,
                                    position: {
                                      ...positionStyle(active),
                                      [key === "targetColor"
                                        ? "targetFill"
                                        : "stopFill"]: v,
                                    },
                                  },
                                })
                        }
                        value={positionStyle(active)[key]}
                        onChange={(e) =>
                          amend({
                            detail: {
                              ...active.detail,
                              position: {
                                ...positionStyle(active),
                                [key]: e.target.value,
                              },
                            },
                          })
                        }
                      />
                    </label>
                  ),
                )}
              {!active.tool.endsWith("position") && (
                <>
                  <select
                    aria-label="Drawing thickness"
                    disabled={locked || active.locked}
                    value={active.width}
                    onChange={(e) => amend({ width: +e.target.value })}
                  >
                    {Array.from({ length: 12 }, (_, k) => (
                      <option key={k} value={k + 1}>
                        {k + 1}px
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Drawing line style"
                    disabled={locked || active.locked}
                    value={active.dash}
                    onChange={(e) => amend({ dash: e.target.value })}
                  >
                    <Options items={["Solid", "Dashed", "Dotted"]} />
                  </select>
                </>
              )}
              <button
                title="Drawing settings"
                disabled={locked || active.locked}
                onClick={openDrawingSettings}
              >
                <Gear />
              </button>
              <button
                title="Toggle drawing lock"
                disabled={locked}
                onClick={() => amend({ locked: !active.locked })}
              >
                {active.locked ? <Unlock /> : <Lock />}
              </button>
              <button
                title="Delete drawing"
                disabled={active.locked || locked}
                onClick={remove}
              >
                <Trash2 />
              </button>
              {phone
                ? entry("Drawing actions", Ellipsis, () =>
                    open("Drawing actions"),
                  )
                : entry("Duplicate drawing", Copy, () => duplicate(active))}
              {entry("Deselect drawing", X, () => selectTool("Cursor"))}
            </Floating>
          )}
        <div
          className={"charts n" + (replay || pick || focus ? 1 : p.count)}
          style={
            {
              "--cols": columns(
                replay || pick || focus ? 1 : p.count,
                p.arrangement,
              ),
            } as React.CSSProperties
          }
        >
          {p.cells.map(
            (c, j) =>
              j < p.count &&
              (!(replay || pick || focus) || index === j) && (
                <Chart
                  key={[
                    j,
                    c.symbol,
                    c.frame,
                    reset,
                    replay ? "replay" : "current",
                  ].join("-")}
                  index={j}
                  phone={phone}
                  publish={launched && !replay ? publish : undefined}
                  openLab={() => {
                    activate(j);
                    requestProgram({ id: p.links[j] });
                    showLab("Pine editor");
                  }}
                  active={index === j}
                  activate={() => {
                    if (j !== index) {
                      select("");
                      activate(j);
                    }
                  }}
                  p={chartDesign}
                  previous={prev[c.symbol]}
                  inspect={inspect}
                  dismissInspector={() => inspectData(false)}
                  notify={notice}
                  focusedPane={focus}
                  maximize={
                    p.count > 1 && !replay && !pick
                      ? () => zoomChart(!focus)
                      : undefined
                  }
                  cell={c}
                  onStudies={(studies) =>
                    update({
                      cells: p.cells.map((v, k) =>
                        k === j ? { ...v, studies } : v,
                      ),
                    })
                  }
                  editStudy={showStudies}
                  settings={() => open("Settings")}
                  searchSymbol={() => {
                    if (j !== index) {
                      select("");
                      activate(j);
                    }
                    symbolSearch();
                  }}
                  quote={replay ? undefined : q[c.symbol]}
                  state={state(c.symbol)}
                  now={now}
                  tool={tool}
                  hidden={hidden}
                  locked={locked}
                  magnet={magnet || control}
                  group={group}
                  selectGroup={(ids) => {
                    selectOne("");
                    setGroup(ids);
                    draw("Cursor");
                  }}
                  straight={straight}
                  bindStraight={(fn) => {
                    align.current[j] = fn;
                  }}
                  folded={p.foldedStudies[j]}
                  collapse={(v) =>
                    update({ foldedStudies: { ...p.foldedStudies, [j]: v } })
                  }
                  scriptSettings={() => {
                    activate(j);
                    open("Script settings");
                  }}
                  setScriptVisible={(visible) => {
                    const key = j + ":" + p.links[j];
                    update({
                      scriptOptions: {
                        ...p.scriptOptions,
                        [key]: { ...p.scriptOptions[key], hidden: !visible },
                      },
                    });
                  }}
                  detach={() => {
                    const links = { ...p.links };
                    delete links[j];
                    update({ links });
                  }}
                  book={user.can_alert && !replay && !pick ? book : undefined}
                  openTree={() => open("Drawings")}
                  editObject={(id) => {
                    select(id);
                    draw("Select");
                    openDrawingSettings();
                  }}
                  openTemplates={() => {
                    browse("chart");
                    open("Templates");
                  }}
                  paste={
                    copied.current?.symbol === c.symbol
                      ? () => {
                          if (copied.current) duplicate(copied.current.item);
                        }
                      : undefined
                  }
                  selected={selected}
                  select={(id) => {
                    if (id && p.keepDrawing && tools.includes(tool)) {
                      select("");
                      return;
                    }
                    select(id);
                    draw(id ? "Select" : "Cursor");
                  }}
                  save={save}
                  replay={replay}
                  pick={pick}
                  onReplay={start}
                  bindRange={(fn) => {
                    ranges.current[j] = fn;
                  }}
                  register={(f) => (shots.current[j] = f)}
                />
              ),
          )}
        </div>
        {watch && (
          <aside
            className="watch"
            style={
              { "--sidebar-width": watchWidth + "px" } as React.CSSProperties
            }
          >
            <WatchDivider
              width={watchWidth}
              resize={(watchWidth) => update({ watchWidth })}
            />
            <div className="watchRows">{lists}</div>
            <section
              className={"symbolDetail" + (detailOpen ? " expanded" : "")}
            >
              <button
                className="detailToggle"
                onClick={() => expandDetail(!detailOpen)}
                aria-expanded={detailOpen}
              >
                <Coin symbol={symbol} />
                <b>{symbol}</b>
                <ChevronDown />
              </button>
              <b>{symbol}</b>
              <div>{names[symbols.indexOf(symbol)]} · Exness</div>
              <strong>
                {!replay && state(symbol) === "Live"
                  ? q[symbol]
                    ? priceText(symbol, q[symbol].price)
                    : "—"
                  : "—"}
              </strong>
              {detail && (
                <div className={detail.tone}>
                  {detail.points} ({detail.percent}) today
                </div>
              )}
              {!replay && state(symbol) === "Live" && q[symbol] && (
                <div className="quotes">
                  <span>
                    Bid <b>{priceText(symbol, q[symbol].price)}</b>
                  </span>
                  <span>
                    Ask{" "}
                    <b>
                      {q[symbol].ask != null
                        ? priceText(symbol, q[symbol].ask!)
                        : "—"}
                    </b>
                  </span>
                  <span>
                    Spread{" "}
                    <b>
                      {typeof q[symbol].ask === "number"
                        ? priceText(symbol, q[symbol].ask! - q[symbol].price)
                        : "—"}
                    </b>
                  </span>
                  <small>
                    Updated {stamp(q[symbol].stamp / 1000, p.zone)} ·{" "}
                    {Math.max(0, Math.floor((now - q[symbol].stamp) / 1000))}s
                    ago
                  </small>
                </div>
              )}
              <span>{replay ? "Replay" : state(symbol)}</span>
            </section>
          </aside>
        )}
        {!phone && (
          <nav className="rail">
            {entry(
              "Watchlist",
              PanelsTopLeft,
              () => {
                open("");
                sidebar(!watch);
              },
              watch,
            )}
            {entry(
              "Script and strategy tools",
              SquareCode,
              () =>
                dock && tab !== "Paper trading"
                  ? setDock(false)
                  : showLab("Pine editor"),
              dock && tab !== "Paper trading",
            )}
            {entry(
              "Paper trading",
              Wallet,
              () =>
                dock && tab === "Paper trading"
                  ? setDock(false)
                  : showLab("Paper trading"),
              dock && tab === "Paper trading",
            )}
            {user.can_alert && entry("Alerts", Bell)}
            {!replay && !pick && entry("Screener", Filter)}
            {entry("Calendar", CalendarDays)}
            {entry("News", Newspaper)}
            {entry("Sessions", Clock3)}
            {entry(
              "Data window",
              Table2,
              () => {
                open("");
                sidebar(false);
                inspectData(!inspect);
              },
              inspect,
            )}
            {entry("Drawings", Layers3)}
            {entry("Settings", Settings2)}
            {user.role === "admin" && entry("Administration", Users)}
            {entry("Profile", UserRound)}
          </nav>
        )}
        {panel === "Drawing actions" && active ? (
          <PhoneSheet title={active.name || active.tool} close={() => open("")}>
            <div className="sheetBody imageChoices">
              <button
                onClick={() => {
                  browse("drawing");
                  open("Templates");
                }}
              >
                <LibraryBig />
                Drawing templates
              </button>
              <button onClick={() => open("Drawings")}>
                <Layers3 />
                Object tree
              </button>
              {!locked && (
                <>
                  {!active.locked && (
                    <>
                      <button onClick={openDrawingSettings}>
                        <Gear />
                        Settings and visibility
                      </button>
                      {shapes.at(-1) !== active && (
                        <button
                          onClick={() => {
                            save([
                              ...shapes.filter((d) => d !== active),
                              active,
                            ]);
                            open("");
                          }}
                        >
                          <BringToFront />
                          Bring to front
                        </button>
                      )}
                      {shapes[0] !== active && (
                        <button
                          onClick={() => {
                            save([
                              active,
                              ...shapes.filter((d) => d !== active),
                            ]);
                            open("");
                          }}
                        >
                          <SendToBack />
                          Send to back
                        </button>
                      )}
                    </>
                  )}
                  <button
                    onClick={() => {
                      duplicate(active);
                      open("");
                    }}
                  >
                    <Copy />
                    Duplicate drawing
                  </button>
                  <button
                    onClick={() => {
                      amend({ locked: !active.locked });
                      open("");
                    }}
                  >
                    {active.locked ? <Unlock /> : <Lock />}
                    {active.locked ? "Unlock" : "Lock"}
                  </button>
                  {!active.locked && (
                    <>
                      <button
                        onClick={() => {
                          amend({ hidden: true });
                          selectTool("Cursor");
                          open("");
                        }}
                      >
                        <EyeOff />
                        Hide drawing
                      </button>
                      <button
                        onClick={() => {
                          remove();
                          open("");
                        }}
                      >
                        <Trash2 />
                        Remove drawing
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          </PhoneSheet>
        ) : panel === "Image options" ? (
          <PhoneSheet title="Chart image" close={() => open("")}>
            <div className="sheetBody imageChoices">
              <button
                onClick={() => {
                  open("");
                  capture();
                }}
              >
                <Camera />
                Save chart image
              </button>
              {typeof ClipboardItem !== "undefined" &&
                typeof navigator.clipboard?.write === "function" && (
                  <button
                    onClick={() => {
                      open("");
                      shots.current[index]?.("copy");
                    }}
                  >
                    <Copy />
                    Copy chart image
                  </button>
                )}
              {typeof navigator.share === "function" && (
                <button
                  onClick={() => {
                    open("");
                    shots.current[index]?.("share");
                  }}
                >
                  <Share2 />
                  Share chart image
                </button>
              )}
            </div>
          </PhoneSheet>
        ) : panel === "Go to date" ? (
          <Picker title="Go to date" close={() => open("")}>
            <form
              className="jumpForm"
              onSubmit={(event) => {
                event.preventDefault();
                const t = Date.parse(jumpTime + "Z") / 1000;
                if (t > 1 && ranges.current[index]?.(-t)) open("");
                else
                  event.currentTarget.querySelector("output")!.textContent =
                    "Outside loaded history. Scroll left to load earlier candles.";
              }}
            >
              <label>
                Loaded bars · UTC
                <input
                  type="datetime-local"
                  required
                  value={jumpTime}
                  onChange={(event) => setJump(event.target.value)}
                />
              </label>
              <output />
              <button className="primary">Go to date</button>
            </form>
          </Picker>
        ) : panel === "Object settings" && active ? (
          <DrawingEditor
            digits={priceDigits(symbol)}
            key={active.id}
            item={active}
            preview={(shape) => previewDrawing({ symbol, shape })}
            maxTime={replay ? replay.bars[replay.end - 1].time : Infinity}
            save={(item, asDefault) =>
              save(
                shapes.map((s) => (s === active ? item : s)),
                true,
                asDefault
                  ? {
                      ...p.style,
                      detail: {
                        ...p.style.detail,
                        position: positionStyle(item),
                      },
                    }
                  : undefined,
              )
            }
            close={() => {
              previewDrawing(null);
              open("");
            }}
            templates={p.templates}
            manage={() => {
              browse("drawing");
              open("Templates");
            }}
          />
        ) : panel === "Screener" ? (
          <Picker title="Screener" close={() => open("")}>
            <Screener
              p={p}
              set={update}
              state={state}
              daily={daily}
              quotes={q}
              previous={prev}
              choose={(symbol) => {
                setCell({ symbol });
                open("");
                if (innerWidth <= 900) sidebar(false);
              }}
            />
          </Picker>
        ) : panel === "Settings" ? (
          <Picker title="Chart settings" close={() => open("")}>
            <Preferences
              p={p}
              set={update}
              templates={() => {
                browse("chart");
                open("Templates");
              }}
              close={() => open("")}
            />
          </Picker>
        ) : panel === "Symbol search" ? (
          <Picker title="Symbol search" close={() => open("")}>
            <SymbolPicker
              initial={symbolQuery}
              current={symbol}
              select={(symbol) => {
                setCell({ symbol });
                open("");
                if (innerWidth <= 900) sidebar(false);
              }}
            />
          </Picker>
        ) : panel === "Script settings" && program ? (
          <Picker title={program.title} close={() => open("")}>
            <ScriptSettings
              program={program}
              initial={options}
              close={() => open("")}
              save={(value) => {
                update({
                  scriptOptions: { ...p.scriptOptions, [scriptKey]: value },
                });
                open("");
              }}
            />
          </Picker>
        ) : panel === "Indicators" ? (
          <Picker
            title={
              cell.studies.find((s) => s.id === studyEdit)?.name ?? "Indicators"
            }
            close={() => open("")}
          >
            <Indicators
              close={() => open("")}
              preferences={p.studyDefaults}
              remember={(studyDefaults) => {
                update({ studyDefaults });
                notice("Indicator default saved");
              }}
              cell={cell}
              initialEdit={studyEdit}
              set={(studies) => setCell({ studies })}
              stars={p.favStudies}
              fav={(favStudies) => update({ favStudies })}
              notice={notice}
            />
          </Picker>
        ) : (
          panel && (
            <>
              {(panel === "Intervals" || panel === "Layout") && (
                <div className="dismissMenu" onClick={() => open("")} />
              )}
              <aside
                className={
                  "panel " +
                  (panel === "Intervals"
                    ? "intervalPicker"
                    : panel === "Layout"
                      ? "layoutPicker"
                      : "")
                }
              >
                {menu}
              </aside>
            </>
          )
        )}
      </div>
      {launched && (
        <div className="labHost" hidden={!dock}>
          <Suspense fallback={<div className="labNotice">Loading editor…</div>}>
            <Workbench
              tab={tab}
              openProgram={openProgram}
              go={setTab}
              close={() => setDock(false)}
              p={p}
              update={update}
              feed={
                replay
                  ? {
                      key: [index, symbol, cell.frame, "replay"].join(":"),
                      bars: replay.bars.slice(0, replay.end),
                    }
                  : feed
              }
              index={index}
              quote={q[symbol]}
              live={state(symbol) === "Live" && !pick}
              replay={!!replay}
              replayAccount={replayAccount}
              saveReplay={setReplayAccount}
              now={now}
            />
          </Suspense>
        </div>
      )}
      <footer className={review || status.includes("fail") ? "attention" : ""}>
        <div className="ranges">
          {[1, 5, 30, 90, 180, -1, 365, 1825, 0].map((d, k) => (
            <button
              key={d}
              title={
                d === -1
                  ? "Year to date · UTC"
                  : d
                    ? "Show last " + d + " days of loaded history"
                    : "Fit loaded history"
              }
              onClick={() => {
                if (!ranges.current[index]?.(d))
                  notice("Load more history by scrolling left");
              }}
            >
              {["1D", "5D", "1M", "3M", "6M", "YTD", "1Y", "5Y", "All"][k]}
            </button>
          ))}
          <button title="Go to date" onClick={() => open("Go to date")}>
            <CalendarDays />
          </button>
        </div>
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
        {!dock && (
          <div className="labLinks">
            {(
              [
                "Pine editor",
                "Strategy Builder",
                "Strategy Tester",
                "Paper trading",
              ] as Tab[]
            ).map((t) => (
              <button key={t} onClick={() => showLab(t)}>
                {t}
              </button>
            ))}
          </div>
        )}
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

function columns(n: number, arrangement: string) {
  return arrangement === "Rows"
    ? 1
    : arrangement === "Columns"
      ? n
      : n === 3
        ? 3
        : n === 8
          ? 4
          : Math.ceil(Math.sqrt(n));
}
function ShortcutReference() {
  const [q, filter] = useState("");
  const pairs = [
    ["A–Z except V, T, H", "Search symbols"],
    ["1–9", "Enter interval · minutes by default"],
    ["V", "Cursor"],
    ["T / Alt T", "Trend line"],
    ["Alt Shift R", "Rectangle"],
    ["Alt F", "Fib retracement"],
    ["Alt R", "Reset chart view"],
    ["Alt H", "Horizontal line at cursor"],
    ["Alt A", "Add a price alert at cursor"],
    ["Shift + drag", "Measure temporarily"],
    ["H", "Horizontal line"],
    ["Delete / Backspace", "Remove selection"],
    ["Ctrl + drag", "Select multiple drawings from empty space"],
    ["Hold Ctrl", "Snap drawing points to candles"],
    ["Hold Shift", "Constrain trend line to 45° increments"],
    ["Ctrl / ⌘ C, V", "Copy and paste a drawing on this symbol"],
    ["Ctrl / ⌘ Z", "Undo"],
    ["Ctrl / ⌘ Shift Z or Ctrl Y", "Redo"],
    ["Ctrl / ⌘ S", "Save a layout or template"],
    ["Space", "Play or pause replay"],
    ["← / →", "Previous / next replay candle"],
    ["?", "Show shortcuts"],
    ["Esc", "Dismiss or cancel"],
  ];
  return (
    <>
      <input
        aria-label="Find shortcut"
        placeholder="Find shortcut"
        value={q}
        onChange={(e) => filter(e.target.value)}
      />
      {pairs
        .filter((pair) =>
          pair.join(" ").toLowerCase().includes(q.toLowerCase()),
        )
        .map(([key, label]) => (
          <p key={key}>
            <kbd>{key}</kbd> {label}
          </p>
        ))}
    </>
  );
}
