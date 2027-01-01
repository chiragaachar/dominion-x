import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Eye,
  EyeOff,
  Lock,
  Magnet,
  Repeat2,
  Ruler,
  Search,
  SlidersHorizontal,
  Trash2,
  Unlock,
  X,
  type LucideIcon,
} from "lucide-react";
import { toolGroups } from "./toolkit";
import { toolIcon } from "./ToolIcons";
import { StarButton } from "./Panels";
import { Coin } from "./ChartControls";
import type { Pref } from "./domain";

export function usePhone() {
  const query = "(max-width: 700px)";
  const [phone, set] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const sync = () => set(media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  return phone;
}

type WheelState = { items: string[]; position: number };
type WheelDrag = WheelState & {
  id: number;
  initial: number;
  y: number;
  prev: number;
  time: number;
  speed: number;
  moved: boolean;
};
function wheelItem(values: string[], index: number) {
  return values[((index % values.length) + values.length) % values.length];
}
function intervalName(value: string) {
  const n = parseInt(value);
  const units: Record<string, string> = {
    s: "second",
    m: "minute",
    h: "hour",
    d: "day",
    w: "week",
    M: "month",
  };
  const unit = units[value.slice(-1)];
  return unit ? n + " " + unit + (n === 1 ? "" : "s") : value;
}

// Snapshot watchlist order for the gesture. A moving live sort must not
// change the symbol under the selection line while the finger is down.
export function Scrubber({
  title,
  items,
  value,
  choose,
  open,
  symbol = false,
}: {
  title: string;
  items: string[];
  value: string;
  choose: (v: string) => void;
  open: () => void;
  symbol?: boolean;
}) {
  const drag = useRef<WheelDrag | null>(null);
  const [preview, show] = useState<WheelState | null>(null);
  const animation = useRef(0);
  const hide = useRef<number | undefined>(undefined);
  const suppress = useRef(false);
  const commit = useRef(choose);
  commit.current = choose;
  const stop = useCallback(() => {
    cancelAnimationFrame(animation.current);
    window.clearTimeout(hide.current);
  }, []);
  const cancel = useCallback(() => {
    stop();
    drag.current = null;
    show(null);
  }, [stop]);
  useEffect(() => {
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("blur", cancel);
      stop();
    };
  }, [cancel, stop]);
  const lastRow = useRef(0);
  function previewRow(a: WheelDrag, position: number) {
    const row = Math.round(position);
    if (row !== lastRow.current && a.items.length > 1) {
      lastRow.current = row;
      navigator.vibrate?.(8);
    }
    show({ items: a.items, position });
  }
  function track(e: React.PointerEvent) {
    const a = drag.current;
    if (!a || a.id !== e.pointerId) return;
    const delta = a.y - e.clientY;
    if (!a.moved && Math.abs(delta) < 8) return;
    a.moved = true;
    const elapsed = Math.max(1, e.timeStamp - a.time);
    if (a.prev !== e.clientY) {
      a.speed =
        elapsed > 100
          ? 0
          : a.speed * 0.55 + ((a.prev - e.clientY) / elapsed) * 0.45;
      a.time = e.timeStamp;
      a.prev = e.clientY;
    }
    a.position = a.initial + delta / 32;
    previewRow(a, a.position);
  }
  function settle(e: React.PointerEvent) {
    const a = drag.current;
    if (!a || a.id !== e.pointerId) return;
    track(e);
    drag.current = null;
    suppress.current = a.moved;
    if (!a.moved) {
      show(null);
      return;
    }
    const momentum =
      e.timeStamp - a.time < 75 && Math.abs(a.y - e.clientY) > 45
        ? Math.sign(a.speed) *
          Math.min(3, Math.max(0, Math.abs(a.speed) - 0.35) * 1.6)
        : 0;
    const target = Math.round(a.position + momentum);
    const started = performance.now();
    const duration = matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 0
      : 120 + Math.abs(momentum) * 60;
    const tick = (now: number) => {
      const t = duration
        ? Math.max(0, Math.min(1, (now - started) / duration))
        : 1;
      previewRow(a, target + (a.position - target) * (1 - t) ** 3);
      if (t < 1) {
        animation.current = requestAnimationFrame(tick);
        return;
      }
      const next = wheelItem(a.items, target);
      if (next !== value) commit.current(next);
      hide.current = window.setTimeout(() => show(null), 360);
    };
    animation.current = requestAnimationFrame(tick);
  }
  const row = preview ? Math.round(preview.position) : 0;
  const offset = preview ? row - preview.position : 0;
  return (
    <>
      <button
        className={"scrub " + (symbol ? "instrumentPick" : "intervalPick")}
        title={title}
        aria-label={title}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          stop();
          suppress.current = false;
          const list =
            preview?.items ??
            Array.from(
              new Set(items.includes(value) ? items : [value, ...items]),
            );
          const initial = preview?.position ?? list.indexOf(value);
          lastRow.current = Math.round(initial);
          drag.current = {
            items: list,
            initial,
            position: initial,
            id: e.pointerId,
            y: e.clientY,
            prev: e.clientY,
            time: e.timeStamp,
            speed: 0,
            moved: false,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={track}
        onPointerUp={settle}
        onPointerCancel={cancel}
        onLostPointerCapture={(e) => {
          if (drag.current?.id === e.pointerId) cancel();
        }}
        onClick={(e) => {
          if (!suppress.current || !e.detail) {
            cancel();
            open();
          }
          suppress.current = false;
        }}
      >
        {preview ? (
          <span className="rollingValue" aria-hidden="true">
            {[-1, 0, 1].map((i) => (
              <b
                key={row + i}
                style={{ transform: "translateY(" + (i + offset) * 22 + "px)" }}
              >
                {wheelItem(preview.items, row + i)}
              </b>
            ))}
          </span>
        ) : (
          <span>{value}</span>
        )}
      </button>
      {preview && (
        <div
          className="wheelPreview"
          role="status"
          aria-label={wheelItem(preview.items, row)}
        >
          {[-4, -3, -2, -1, 0, 1, 2, 3, 4].map((i) => {
            const v = wheelItem(preview.items, row + i);
            const d = i + offset;
            return (
              <div
                key={row + i}
                className={i === 0 ? "here" : ""}
                aria-hidden="true"
                style={{
                  transform:
                    "translateY(" +
                    32 * d +
                    "px) scale(" +
                    (1 - Math.min(0.17, Math.abs(d) * 0.06)) +
                    ")",
                  opacity: Math.max(0, 1 - Math.abs(d) * 0.29),
                }}
              >
                {symbol ? (
                  <>
                    <Coin symbol={v} />
                    {v}
                  </>
                ) : (
                  intervalName(v)
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

export function PhoneSheet({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const origin = useRef<number | null>(null);
  const [offset, set] = useState(0);
  const [tall, expand] = useState(false);
  useEffect(() => {
    const sheet = ref.current!;
    sheet.showModal();
    return () => sheet.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={"phoneSheet" + (tall ? " tall" : "")}
      aria-label={title}
      style={{ transform: "translateY(" + offset + "px)" }}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (
          e.target === ref.current &&
          e.clientY < ref.current!.getBoundingClientRect().top
        )
          close();
      }}
    >
      <div
        className="sheetHead"
        onPointerDown={(e) => {
          if ((e.target as Element).closest("button:not(.sheetGrip)")) return;
          origin.current = e.clientY;
          (e.target as Element).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (
            origin.current !== null &&
            (e.target as Element).hasPointerCapture(e.pointerId)
          )
            set(Math.max(0, e.clientY - origin.current));
        }}
        onPointerUp={(e) => {
          if (
            origin.current === null ||
            !(e.target as Element).hasPointerCapture(e.pointerId) ||
            (e.target as Element).closest("button:not(.sheetGrip)")
          )
            return;
          const delta = e.clientY - origin.current;
          origin.current = Math.abs(delta) > 8 ? null : 0;
          set(0);
          if (delta > 140 || (!tall && delta > 70)) close();
          else if (Math.abs(delta) > 24) expand(delta < 0);
        }}
        onPointerCancel={() => {
          origin.current = null;
          set(0);
        }}
      >
        <button
          className="sheetGrip"
          aria-label={tall ? "Reduce sheet" : "Expand sheet"}
          onClick={(e) => {
            if (!e.detail || origin.current === 0) expand(!tall);
          }}
        />
        <h2>{title}</h2>
        <button aria-label={"Close " + title} onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}

const groups = [
  "Tools",
  "Trend tools",
  "Gann and Fibonacci",
  "Patterns",
  "Forecasting and measurement",
  "Geometric shapes",
  "Annotation",
  "Symbols",
];
const sections = toolGroups.flatMap(({ name, sections }, index) =>
  Object.entries(sections).map(([heading, items]) => ({
    name,
    index,
    heading,
    items,
  })),
);
sections[0] = {
  ...sections[0],
  heading: "Tools",
  items: ["Measure", ...sections[0].items],
};

export function PhoneDrawings({
  p,
  update,
  close,
  choose,
  tool,
  locked,
  hidden,
  toggleLock,
  toggleHidden,
  tree,
  remove,
}: {
  p: Pref;
  update: (patch: Partial<Pref>) => void;
  close: () => void;
  choose: (v: string) => void;
  tool: string;
  locked: boolean;
  hidden: boolean;
  toggleLock: () => void;
  toggleHidden: () => void;
  tree: () => void;
  remove?: () => void;
}) {
  const [tab, set] = useState(-1);
  const [search, find] = useState("");
  const query = search.toLowerCase().trim();
  const scroll = useRef<HTMLDivElement>(null);
  const filtered = sections
    .map((g) => ({
      ...g,
      items: g.items.filter((v) =>
        query
          ? v.toLowerCase().includes(query)
          : tab === -1
            ? p.favoriteTools.includes(v)
            : g.index === tab,
      ),
    }))
    .filter((g) => g.items.length > 0);
  const action = (
    label: string,
    Icon: LucideIcon,
    onClick: () => void,
    active = false,
  ) => (
    <button key={label} onClick={onClick} aria-pressed={active}>
      <Icon />
      {label}
    </button>
  );
  return (
    <PhoneSheet title="Drawings" close={close}>
      <label className="sheetSearch">
        <Search />
        <input
          type="search"
          aria-label="Search drawings"
          placeholder="Search"
          value={search}
          onChange={(e) => {
            find(e.target.value);
            scroll.current?.scrollTo(0, 0);
          }}
        />
      </label>
      <div className="sheetTabs">
        {["Favorites", ...groups].map((name, k) => (
          <button
            key={name}
            aria-label={k ? toolGroups[k - 1].name + " tools" : name}
            aria-pressed={!query && tab === k - 1}
            onClick={(e) => {
              set(k - 1);
              find("");
              scroll.current?.scrollTo(0, 0);
              e.currentTarget.scrollIntoView({
                inline: "center",
                block: "nearest",
              });
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="sheetBody phoneGrid toolMenu" ref={scroll}>
        {filtered.map((g) => (
          <section key={g.heading}>
            <h3>{g.heading}</h3>
            <div className="tileGrid">
              {g.items.map((v) => (
                <div key={v} className="toolTile">
                  {action(
                    v,
                    v === "Measure" ? Ruler : toolIcon(v),
                    () => choose(v),
                    tool === v,
                  )}
                  {v !== "Cursor" && (
                    <StarButton
                      items={p.favoriteTools}
                      value={v}
                      change={(favoriteTools) => update({ favoriteTools })}
                    />
                  )}
                </div>
              ))}
              {!query && tab === 0 && (
                <>
                  {action(
                    "Magnet · " + p.magnetMode,
                    Magnet,
                    () =>
                      update({
                        magnetMode:
                          p.magnetMode === "Off"
                            ? "Weak"
                            : p.magnetMode === "Weak"
                              ? "Strong"
                              : "Off",
                      }),
                    p.magnetMode !== "Off",
                  )}
                  {action(
                    "Keep drawing",
                    Repeat2,
                    () => update({ keepDrawing: !p.keepDrawing }),
                    p.keepDrawing,
                  )}
                  {action(
                    locked ? "Unlock all" : "Lock all",
                    locked ? Unlock : Lock,
                    toggleLock,
                    locked,
                  )}
                  {action(
                    hidden ? "Show drawings" : "Hide drawings",
                    hidden ? EyeOff : Eye,
                    toggleHidden,
                    hidden,
                  )}
                  {action("Object tree", SlidersHorizontal, tree)}
                  {remove && action("Remove selection", Trash2, remove)}
                </>
              )}
            </div>
          </section>
        ))}
        {!filtered.length && (
          <p>
            {query
              ? "No matching tools"
              : "Star a tool in any category to add it here."}
          </p>
        )}
      </div>
      <label className="sheetFoot">
        Show favorites on chart
        <input
          type="checkbox"
          role="switch"
          checked={p.showFavorites}
          onChange={() => update({ showFavorites: !p.showFavorites })}
        />
      </label>
    </PhoneSheet>
  );
}
