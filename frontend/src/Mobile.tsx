import { useEffect, useRef, useState, type ReactNode } from "react";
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

// A tap opens the searchable picker. Scrubbing vertically previews choices
// without firing history requests for every instrument crossed.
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
  const start = useRef<{ y: number; idx: number; moved: boolean } | null>(null);
  const [preview, show] = useState<number | null>(null);
  const values = Array.from(
    new Set([...(items.includes(value) ? [] : [value]), ...items]),
  );
  const suppress = useRef(false);
  return (
    <>
      <button
        className={"scrub " + (symbol ? "instrumentPick" : "intervalPick")}
        title={title}
        aria-label={title}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          suppress.current = false;
          start.current = {
            y: e.clientY,
            idx: values.indexOf(value),
            moved: false,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const a = start.current;
          if (!a || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const delta = a.y - e.clientY;
          if (!a.moved && Math.abs(delta) < 10) return;
          a.moved = true;
          show(
            Math.min(
              values.length - 1,
              Math.max(0, a.idx + Math.round(delta / 30)),
            ),
          );
        }}
        onPointerCancel={() => {
          start.current = null;
          show(null);
        }}
        onPointerUp={() => {
          suppress.current = !!start.current?.moved;
          if (preview !== null && values[preview] !== value)
            choose(values[preview]);
          start.current = null;
          show(null);
        }}
        onClick={(e) => {
          if (!suppress.current || !e.detail) open();
          suppress.current = false;
        }}
      >
        <span>{value}</span>
      </button>
      {preview !== null && (
        <div className="wheelPreview" role="status">
          {[-2, -1, 0, 1, 2].map((offset) => {
            const v = values[preview + offset];
            return (
              <div key={offset} className={offset === 0 ? "here" : ""}>
                {v && symbol && <Coin symbol={v} />}
                {v}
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
