import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Search, X, Check } from "lucide-react";
import { groups, names, symbols, frames } from "./domain";
import { StarButton } from "./Panels";

export function Coin({ symbol: s }: { symbol: string }) {
  return (
    <i className={"coin " + s} aria-hidden="true">
      {s.startsWith("XA") ? (
        <svg viewBox="0 0 24 24" fill="currentColor" stroke="none">
          {s === "XAGUSD" ? (
            <path d="M3 14l3-6h13l2 6H3zM3 15h18v2H3z" />
          ) : (
            <path d="M10 5h4l2 6H8l2-6zM5 12h4l2 6H2l3-6zm10 0h4l3 6h-9l2-6z" />
          )}
          {s === "XAUUSD247" && <circle cx="19" cy="5" r="2" />}
        </svg>
      ) : s === "ETHUSD" ? (
        <svg viewBox="0 0 24 24" fill="currentColor" stroke="none">
          <path d="M12 1 5 12l7 4 7-4zM5 14l7 9 7-9-7 4z" />
        </svg>
      ) : s === "BTCUSD" ? (
        "₿"
      ) : (
        <>
          <span>{s.slice(0, 2)}</span>
          <span>{s.slice(3, 5)}</span>
        </>
      )}
    </i>
  );
}

export function Picker({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const drag = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);
  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    node.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
    const reset = () => {
      node.style.transform = "";
      drag.current = null;
    };
    window.addEventListener("resize", reset);
    return () => {
      window.removeEventListener("resize", reset);
      node.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="picker"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="pickerBody">
        <div
          className="panelTitle"
          style={{ cursor: "move", touchAction: "none", userSelect: "none" }}
          onPointerDown={(e) => {
            if (e.button !== 0 || (e.target as Element).closest("button"))
              return;
            const node = ref.current!;
            const rect = node.getBoundingClientRect();
            drag.current = {
              x: e.clientX,
              y: e.clientY,
              left: rect.left,
              top: rect.top,
            };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const start = drag.current;
            const node = ref.current;
            if (
              !start ||
              !node ||
              !e.currentTarget.hasPointerCapture(e.pointerId)
            )
              return;
            const rect = node.getBoundingClientRect();
            const matrix = new DOMMatrixReadOnly(
              getComputedStyle(node).transform,
            );
            const left = Math.max(
              0,
              Math.min(
                Math.max(0, window.innerWidth - rect.width),
                start.left + e.clientX - start.x,
              ),
            );
            const top = Math.max(
              0,
              Math.min(
                Math.max(0, window.innerHeight - rect.height),
                start.top + e.clientY - start.y,
              ),
            );
            node.style.transform =
              "translate(" +
              (matrix.m41 + left - rect.left) +
              "px, " +
              (matrix.m42 + top - rect.top) +
              "px)";
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
        >
          <b>{title}</b>
          <button title="Close" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function SymbolPicker({
  initial,
  current,
  select,
}: {
  initial: string;
  current: string;
  select: (s: string) => void;
}) {
  const [query, search] = useState(initial),
    [group, filter] = useState("All"),
    [index, mark] = useState(0);
  const choices =
    group === "All" ? symbols : groups[group as keyof typeof groups];
  const rows = choices.filter((s) =>
    (s + names[symbols.indexOf(s)])
      .replace(/[^a-zA-Z0-9]/g, "")
      .toLowerCase()
      .includes(query.replace(/[^a-zA-Z0-9]/g, "").toLowerCase()),
  );
  const list = useRef<HTMLDivElement>(null);
  function move(delta: number) {
    if (!rows.length) return;
    const next = (index + delta + rows.length) % rows.length;
    mark(next);
    list.current?.children[next]?.scrollIntoView({ block: "nearest" });
  }
  return (
    <>
      <div className="pickerSearch">
        <Search />
        <input
          type="search"
          value={query}
          aria-label="Search symbols"
          placeholder="Search symbols"
          onChange={(e) => {
            search(e.target.value);
            mark(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              move(e.key === "ArrowDown" ? 1 : -1);
            }
            if (e.key === "Enter" && rows[index]) select(rows[index]);
          }}
        />
      </div>
      <div className="assetFilters">
        {["All", ...Object.keys(groups)].map((g) => (
          <button
            key={g}
            aria-pressed={group === g}
            onClick={() => {
              filter(g);
              mark(0);
            }}
          >
            {g}
          </button>
        ))}
      </div>
      <div className="symbolRows" ref={list}>
        {rows.map((s, i) => (
          <button
            key={s}
            className={i === index ? "highlight" : ""}
            onClick={() => select(s)}
          >
            <b>
              <Coin symbol={s} />
              {s}
            </b>
            <span>{names[symbols.indexOf(s)]}</span>
            {s === current && <Check aria-label="Current instrument" />}
            <small>Exness</small>
          </button>
        ))}
        {!rows.length && <p>No matching instruments</p>}
      </div>
    </>
  );
}

const units = {
  s: "second",
  m: "minute",
  h: "hour",
  d: "day",
  w: "week",
  M: "month",
};
export function IntervalList({
  query,
  current,
  stars,
  choose,
  fav,
}: {
  current: string;
  query: string;
  stars: string[];
  choose: (s: string) => void;
  fav: (s: string[]) => void;
}) {
  const all = [...new Set([...frames, ...stars, current])].filter(
    (f) =>
      !query ||
      f.startsWith(query) ||
      (
        parseInt(f) +
        " " +
        units[f.slice(-1) as keyof typeof units] +
        "s"
      ).includes(query.toLowerCase()),
  );
  return (
    <div className="intervalList">
      {Object.entries(units)
        .filter(([unit]) => all.some((f) => f.endsWith(unit)))
        .map(([unit, name]) => (
          <details open key={unit}>
            <summary>
              <ChevronDown />
              {name}s
            </summary>
            {all
              .filter((f) => f.endsWith(unit))
              .sort((a, b) => parseInt(a) - parseInt(b))
              .map((f) => (
                <div
                  key={f}
                  className={current === f ? "selectedInterval" : ""}
                >
                  <button onClick={() => choose(f)}>
                    {parseInt(f)} {name}
                    {parseInt(f) === 1 ? "" : "s"}
                  </button>
                  <StarButton value={f} items={stars} change={fav} />
                </div>
              ))}
          </details>
        ))}
    </div>
  );
}

export function WatchDivider({
  width,
  resize,
}: {
  width: number;
  resize: (width: number) => void;
}) {
  const origin = useRef({ x: 0, width });
  function adjust(next: number) {
    resize(Math.min(540, Math.max(278, Math.round(next))));
  }
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label="Watchlist width"
      title="Drag to resize the watchlist · Double-click to reset"
      aria-orientation="vertical"
      aria-valuenow={width}
      aria-valuemin={278}
      aria-valuemax={540}
      className="watchDivider"
      onDoubleClick={() => resize(333)}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        origin.current = { x: event.clientX, width };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          adjust(origin.current.width + origin.current.x - event.clientX);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          adjust(width + (event.key === "ArrowLeft" ? 16 : -16));
        }
        if (event.key === "Enter") resize(333);
      }}
    />
  );
}
