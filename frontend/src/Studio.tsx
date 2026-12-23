import { useEffect, useState, useRef, type ReactNode } from "react";
import { GripVertical, ChevronDown, Check, Plus, X } from "lucide-react";
import {
  frames,
  style,
  type Shape,
  type Detail,
  type Style,
  type Template,
} from "./domain";
import { Picker } from "./ChartControls";
import { DrawingStyle } from "./Panels";

type Spot = { x: number; y: number };
export function Floating({
  name,
  spot,
  save,
  children,
  editor = false,
}: {
  name: string;
  spot: Spot | null;
  save: (p: Spot | null) => void;
  children: ReactNode;
  editor?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null),
    drag = useRef<Spot | null>(null);
  const [current, move] = useState<Spot | null>(null);
  const [box, measure] = useState({ width: 0, height: 0, screen: 0, tall: 0 });
  useEffect(() => {
    const node = ref.current!;
    function update() {
      measure({
        width: node.offsetWidth,
        height: node.offsetHeight,
        screen: innerWidth,
        tall: innerHeight,
      });
    }
    const observer = new ResizeObserver(update);
    observer.observe(node);
    window.addEventListener("resize", update);
    update();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);
  const loc = current ?? spot;
  function limit(s: Spot) {
    return {
      x: Math.max(0, Math.min(s.x, box.screen - box.width)),
      y: Math.max(0, Math.min(s.y, box.tall - box.height)),
    };
  }
  const place = loc && box.screen > 700 ? limit(loc) : null;
  return (
    <div
      ref={ref}
      className={(editor ? "drawingBar" : "favoriteTools") + " floating"}
      role="toolbar"
      aria-label={name}
      style={
        place
          ? {
              position: "fixed",
              left: place.x,
              top: place.y,
              transform: "none",
              bottom: "auto",
            }
          : undefined
      }
    >
      <button
        className="grip"
        title={"Move " + name + " · double-click to reset"}
        aria-label={editor ? "Move editing toolbar" : "Move favorites toolbar"}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          const r = ref.current!.getBoundingClientRect();
          drag.current = { x: e.clientX - r.x, y: e.clientY - r.y };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (drag.current)
            move({
              x: e.clientX - drag.current.x,
              y: e.clientY - drag.current.y,
            });
        }}
        onPointerUp={() => {
          if (current) save(limit(current));
          move(null);
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
          move(null);
        }}
        onDoubleClick={() => save(null)}
        onKeyDown={(e) => {
          if (e.key === "Home") {
            save(null);
            return;
          }
          if (!e.key.startsWith("Arrow")) return;
          e.preventDefault();
          const r = ref.current!.getBoundingClientRect();
          save(
            limit({
              x:
                r.x +
                (e.key === "ArrowLeft" ? -12 : e.key === "ArrowRight" ? 12 : 0),
              y:
                r.y +
                (e.key === "ArrowUp" ? -12 : e.key === "ArrowDown" ? 12 : 0),
            }),
          );
        }}
      >
        <GripVertical />
      </button>
      {children}
    </div>
  );
}
export function DrawingEditor({
  item,
  save,
  close,
  maxTime,
  templates,
  manage,
}: {
  item: Shape;
  save: (d: Shape) => void;
  close: () => void;
  maxTime: number;
  templates: Template[];
  manage: () => void;
}) {
  const [d, set] = useState(item),
    [tab, go] = useState("Style"),
    [menu, show] = useState(false),
    [error, warn] = useState("");
  const opt = d.detail ?? {},
    fib = d.tool === "Fib retracement" || d.tool === "Fib extension",
    rect = d.tool === "Rectangle",
    levels = d.levels.split(","),
    disabled = opt.disabled ?? [];
  const edit = (patch: Partial<Shape>) => {
    set({ ...d, ...patch });
    warn("");
  };
  const change = (patch: Detail) => edit({ detail: { ...opt, ...patch } });
  function apply() {
    if (
      fib &&
      (levels.length > 35 ||
        d.levels.length > 255 ||
        levels.some(
          (k) =>
            !k.trim() || !Number.isFinite(Number(k)) || Math.abs(+k) > 10000,
        ) ||
        levels.every((_, i) => disabled.includes(i)))
    )
      return warn(
        "Enter up to 35 valid levels and leave at least one visible.",
      );
    if (
      d.points.some(
        (p) =>
          !Number.isFinite(p.p) ||
          !Number.isFinite(p.t) ||
          p.t < 1 ||
          p.t > Math.min(maxTime, 4102444799) ||
          p.p <= 0,
      )
    )
      return warn("Check each timestamp and positive price.");
    if (d.tool.endsWith("position")) {
      const [a, b, c] = d.points,
        dir = d.tool === "Long position" ? 1 : -1;
      if ((a.p - b.p) * dir <= 0 || (c.p - a.p) * dir <= 0)
        return warn("Check the stop and target against entry.");
    }
    save(d);
    close();
    return true;
  }
  function toggle(
    k: "reverse" | "trend" | "prices" | "percent" | "labels" | "midline",
    name: string,
    initial = false,
  ) {
    return (
      <label>
        <input
          type="checkbox"
          checked={opt[k] ?? initial}
          onChange={(e) => change({ [k]: e.target.checked })}
        />
        {name}
      </label>
    );
  }
  const colors = levels.map((_, i) => opt.levelColors?.[i] ?? d.color);
  const tabs = [
    "Style",
    ...(["Freehand", "Brush"].includes(d.tool) ? [] : ["Coordinates"]),
    "Visibility",
  ];
  return (
    <Picker title={d.tool} close={close}>
      <div className="objectTabs">
        {tabs.map((t) => (
          <button
            key={t}
            className={tab === t ? "chosen" : ""}
            onClick={() => {
              go(t);
              show(false);
            }}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="objectEditor" key={tab} onClick={() => show(false)}>
        {tab === "Style" ? (
          <>
            {fib && (
              <>
                {toggle("trend", "Trend line", true)}
                <label>
                  Extend lines
                  <select
                    value={opt.extension ?? "None"}
                    onChange={(e) =>
                      change({
                        extension: e.target.value as Detail["extension"],
                      })
                    }
                  >
                    {["None", "Left", "Right", "Both"].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <div className="fibLevels">
                  {levels.map((k, i) => (
                    <div key={i}>
                      <input
                        aria-label={"Show level " + (i + 1)}
                        type="checkbox"
                        checked={!disabled.includes(i)}
                        onChange={(e) =>
                          change({
                            disabled: e.target.checked
                              ? disabled.filter((x) => x !== i)
                              : [...disabled, i],
                          })
                        }
                      />
                      <input
                        aria-label={"Level " + (i + 1)}
                        inputMode="decimal"
                        maxLength={15}
                        value={k}
                        onChange={(e) =>
                          edit({
                            levels: levels
                              .map((l, j) =>
                                i === j ? e.target.value.replace(/,/g, ".") : l,
                              )
                              .join(","),
                          })
                        }
                      />
                      <input
                        aria-label={"Level colour " + (i + 1)}
                        type="color"
                        value={colors[i]}
                        onChange={(e) =>
                          change({
                            levelColors: colors.map((c, j) =>
                              i === j ? e.target.value : c,
                            ),
                          })
                        }
                      />
                      <button
                        title={"Remove level " + (i + 1)}
                        disabled={levels.length < 2}
                        onClick={() =>
                          edit({
                            levels: levels.filter((_, j) => i !== j).join(","),
                            detail: {
                              ...opt,
                              levelColors: colors.filter((_, j) => j !== i),
                              disabled: disabled
                                .filter((j) => j !== i)
                                .map((j) => (j > i ? j - 1 : j)),
                            },
                          })
                        }
                      >
                        <X />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="between">
                  <button
                    disabled={levels.length >= 35}
                    onClick={() => edit({ levels: d.levels + ",0" })}
                  >
                    <Plus />
                    Add level
                  </button>
                  <button onClick={() => change({ levelColors: undefined })}>
                    Use one colour
                  </button>
                </div>
                {toggle("reverse", "Reverse")}
                {toggle("prices", "Prices")}
                {toggle("labels", "Levels", true)}
                {toggle("percent", "Levels as percentages")}
                <label>
                  Labels
                  <select
                    value={opt.align ?? "Left"}
                    onChange={(e) =>
                      change({ align: e.target.value as Detail["align"] })
                    }
                  >
                    {["Left", "Center", "Right"].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
            {rect && (
              <>
                {toggle("midline", "Middle line", true)}
                <label>
                  Background colour
                  <input
                    type="color"
                    value={opt.fillColor ?? d.color}
                    onChange={(e) => change({ fillColor: e.target.value })}
                  />
                </label>
              </>
            )}
            {(rect || fib) && (
              <label>
                Background
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={opt.fill ?? (rect ? 17 : 0)}
                  onChange={(e) => change({ fill: +e.target.value })}
                />
                {opt.fill ?? (rect ? 17 : 0)}%
              </label>
            )}
            <DrawingStyle
              s={d}
              update={edit}
              levels={d.tool.startsWith("Fib") && !fib}
            />
          </>
        ) : tab === "Coordinates" ? (
          d.points.map(({ p, t }, i) => (
            <div className="objectPoint" key={i}>
              <label>
                {d.tool.endsWith("position")
                  ? ["Entry", "Stop", "Target"][i]
                  : "Price " + (i + 1)}
                <input
                  type="number"
                  step="any"
                  value={Number.isFinite(p) ? p : ""}
                  onChange={(e) =>
                    edit({
                      points: d.points.map((q, j) =>
                        j === i ? { ...q, p: e.target.valueAsNumber } : q,
                      ),
                    })
                  }
                />
              </label>
              <label>
                UTC {i + 1}
                <input
                  type="datetime-local"
                  step="1"
                  value={
                    Number.isFinite(t)
                      ? new Date(t * 1000).toISOString().slice(0, 19)
                      : ""
                  }
                  onChange={(e) =>
                    edit({
                      points: d.points.map((q, j) =>
                        j === i
                          ? { ...q, t: e.target.valueAsNumber / 1000 }
                          : q,
                      ),
                    })
                  }
                />
              </label>
            </div>
          ))
        ) : (
          <label>
            Visible on
            <select
              value={d.frame ?? ""}
              onChange={(e) => edit({ frame: e.target.value })}
            >
              <option value="">All intervals</option>
              {[...new Set([...frames, ...(d.frame ? [d.frame] : [])])].map(
                (f) => (
                  <option key={f}>{f}</option>
                ),
              )}
            </select>
          </label>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="prefFoot">
        <button aria-expanded={menu} onClick={() => show(!menu)}>
          Template
          <ChevronDown />
        </button>
        {menu && (
          <div className="studioMenu">
            <button
              onClick={() => {
                edit({ ...style, detail: undefined });
                show(false);
              }}
            >
              Apply defaults
            </button>
            {templates
              .filter((t) => t.kind === "drawing")
              .map((t) => (
                <button
                  key={t.title}
                  onClick={() => {
                    edit({ detail: undefined, ...(t.body as Style) });
                    show(false);
                  }}
                >
                  {t.title}
                </button>
              ))}
            <button
              onClick={() => {
                if (apply()) manage();
              }}
            >
              Save as…
            </button>
          </div>
        )}
        <div className="spacer" />
        <button onClick={close}>Cancel</button>
        <button className="primary" onClick={apply}>
          <Check />
          OK
        </button>
      </div>
    </Picker>
  );
}
