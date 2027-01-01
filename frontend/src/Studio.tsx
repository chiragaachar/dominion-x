import { notes } from "./toolkit";
import { Colour } from "./Colour";
import { useEffect, useState, useRef, type ReactNode } from "react";
import { GripVertical, ChevronDown, Check, Plus, X } from "lucide-react";
import {
  frames,
  style,
  type Shape,
  type Detail,
  type PositionStyle,
  validPositionStyle,
  type Style,
  type Template,
} from "./domain";
import { Picker } from "./ChartControls";
import { DrawingStyle } from "./Panels";
import { positionStyle, positionMetrics, positionNumber } from "./drawing";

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
      y: Math.max(
        0,
        Math.min(s.y, box.tall - box.height - (box.screen <= 700 ? 108 : 0)),
      ),
    };
  }
  const place = loc ? limit(loc) : null;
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
  digits,
  item,
  save,
  preview,
  close,
  maxTime,
  templates,
  manage,
}: {
  digits: number;
  item: Shape;
  save: (d: Shape, asDefault: boolean) => void;
  preview: (d: Shape) => void;
  close: () => void;
  maxTime: number;
  templates: Template[];
  manage: () => void;
}) {
  const [asDefault, setDefault] = useState(false);
  const [d, set] = useState(item),
    [tab, go] = useState("Style"),
    [menu, show] = useState(false),
    [error, warn] = useState("");
  const opt = d.detail ?? {},
    fib = d.tool === "Fib retracement" || d.tool === "Fib extension",
    rect = d.tool === "Rectangle",
    position = d.tool.endsWith("position"),
    cfg = positionStyle(d),
    metrics = positionMetrics(d),
    levels = d.levels.split(","),
    disabled = opt.disabled ?? [];
  const edit = (patch: Partial<Shape>) => {
    const next = { ...d, ...patch };
    set(next);
    if (!validation(next)) preview(next);
    warn("");
  };
  const change = (patch: Detail) => edit({ detail: { ...opt, ...patch } });
  const positionChange = (patch: Partial<PositionStyle>) =>
    change({ position: { ...cfg, ...opt.position, ...patch } });
  function validation(shape: Shape): string {
    const detail = shape.detail ?? {};
    const values = shape.levels.split(",");
    if (
      fib &&
      (values.length > 35 ||
        shape.levels.length > 255 ||
        values.some(
          (k) =>
            !k.trim() || !Number.isFinite(Number(k)) || Math.abs(+k) > 10000,
        ) ||
        values.every((_, i) => detail.disabled?.includes(i)))
    )
      return "Enter up to 35 valid levels and leave at least one visible.";
    if (
      shape.points.some(
        (p) =>
          !Number.isFinite(p.p) ||
          !Number.isFinite(p.t) ||
          p.t < 1 ||
          p.t > Math.min(maxTime, 4102444799) ||
          p.p <= 0,
      )
    )
      return "Check each timestamp and positive price.";
    if (position) {
      const [a, b, c] = shape.points,
        dir = shape.tool === "Long position" ? 1 : -1;
      if (detail.position && !validPositionStyle(detail.position))
        return "Enter a positive account size (up to 1 trillion) and risk between 0 and 100%.";
      if (
        !a ||
        !b ||
        !c ||
        (a.p - b.p) * dir <= 0 ||
        (c.p - a.p) * dir <= 0 ||
        !positionMetrics(shape)
      )
        return "Check the stop and target against entry.";
    }
    return "";
  }
  function apply() {
    const issue = validation(d);
    if (issue) return warn(issue);
    save(d, asDefault);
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
    ...(position ? ["Inputs"] : []),
    ...(["Freehand", "Brush", "Highlighter"].includes(d.tool)
      ? []
      : ["Coordinates"]),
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
                      <Colour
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
                  <Colour
                    type="color"
                    alpha={opt.fill ?? 17}
                    setAlpha={(fill) => change({ fill })}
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
            {position && (
              <>
                <div className="zoneStyles">
                  <button
                    onClick={() =>
                      positionChange({
                        targetColor: "#4a4a4a",
                        stopColor: "#e50077",
                        textColor: "#ffffff",
                        targetFill: 23,
                        stopFill: 27,
                      })
                    }
                  >
                    <i style={{ background: "#4a4a4a" }} />
                    <i style={{ background: "#e50077" }} />
                    Graphite / pink
                  </button>
                  <button
                    onClick={() =>
                      positionChange({
                        targetColor: "#d4d4d4",
                        stopColor: "#737373",
                        textColor: "#ffffff",
                        targetFill: 30,
                        stopFill: 38,
                      })
                    }
                  >
                    <i style={{ background: "#d4d4d4" }} />
                    <i style={{ background: "#737373" }} />
                    Monochrome
                  </button>
                </div>
                <div className="formGrid">
                  {(
                    [
                      ["Target colour", "targetColor"],
                      ["Stop colour", "stopColor"],
                      ["Label text colour", "textColor"],
                    ] as const
                  ).map(([label, key]) => (
                    <label key={key}>
                      {label}
                      <Colour
                        type="color"
                        aria-label={label}
                        alpha={
                          key === "targetColor" ? cfg.targetFill : cfg.stopFill
                        }
                        setAlpha={
                          key === "textColor"
                            ? undefined
                            : (v) =>
                                positionChange({
                                  [key === "targetColor"
                                    ? "targetFill"
                                    : "stopFill"]: v,
                                })
                        }
                        value={cfg[key]}
                        onChange={(e) =>
                          positionChange({ [key]: e.target.value })
                        }
                      />
                    </label>
                  ))}
                  {(
                    [
                      ["Target fill %", "targetFill"],
                      ["Stop fill %", "stopFill"],
                    ] as const
                  ).map(([label, key]) => (
                    <label key={key}>
                      {label}
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={cfg[key]}
                        onChange={(e) =>
                          positionChange({ [key]: +e.target.value })
                        }
                      />
                      {cfg[key]}%
                    </label>
                  ))}
                </div>
                <label>
                  <input
                    type="checkbox"
                    checked={cfg.alwaysShow}
                    onChange={(e) =>
                      positionChange({ alwaysShow: e.target.checked })
                    }
                  />{" "}
                  Always show statistics
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={cfg.showMetrics}
                    onChange={(e) =>
                      positionChange({ showMetrics: e.target.checked })
                    }
                  />{" "}
                  Show risk, reward and quantity
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={cfg.showPrices}
                    onChange={(e) =>
                      positionChange({ showPrices: e.target.checked })
                    }
                  />{" "}
                  Show entry, stop and target prices
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={asDefault}
                    onChange={(e) => setDefault(e.target.checked)}
                  />
                  Use these colours and risk settings for new positions
                </label>
              </>
            )}
            <DrawingStyle
              live
              s={d}
              update={edit}
              levels={d.tool.startsWith("Fib") && !fib}
            />
            {!notes.includes(d.tool) && (
              <div className="formGrid">
                <label>
                  Horizontal text
                  <select
                    value={opt.textX ?? "Left"}
                    onChange={(e) =>
                      change({ textX: e.target.value as Detail["textX"] })
                    }
                  >
                    <option>Left</option>
                    <option>Middle</option>
                    <option>Right</option>
                  </select>
                </label>
                <label>
                  Vertical text
                  <select
                    value={opt.textY ?? "Bottom"}
                    onChange={(e) =>
                      change({ textY: e.target.value as Detail["textY"] })
                    }
                  >
                    <option>Top</option>
                    <option>Middle</option>
                    <option>Bottom</option>
                  </select>
                </label>
              </div>
            )}
          </>
        ) : tab === "Inputs" && position ? (
          <>
            <div className="formGrid">
              <label>
                Account size (quote currency)
                <input
                  type="number"
                  min="0.01"
                  max="1000000000000"
                  step="any"
                  value={
                    Number.isFinite(
                      opt.position?.accountSize ?? cfg.accountSize,
                    )
                      ? (opt.position?.accountSize ?? cfg.accountSize)
                      : ""
                  }
                  onChange={(e) =>
                    positionChange({ accountSize: e.target.valueAsNumber })
                  }
                />
              </label>
              <label>
                Account risk %
                <input
                  type="number"
                  min="0.0001"
                  max="100"
                  step="any"
                  value={
                    Number.isFinite(
                      opt.position?.riskPercent ?? cfg.riskPercent,
                    )
                      ? (opt.position?.riskPercent ?? cfg.riskPercent)
                      : ""
                  }
                  onChange={(e) =>
                    positionChange({ riskPercent: e.target.valueAsNumber })
                  }
                />
              </label>
            </div>
            {metrics && (!opt.position || validPositionStyle(opt.position)) && (
              <dl className="positionSummary">
                <dt>Risk budget</dt>
                <dd>{positionNumber(metrics.riskAmount, 2)}</dd>
                <dt>Estimated quantity (units)</dt>
                <dd>{positionNumber(metrics.quantity)}</dd>
                <dt>Projected target gain</dt>
                <dd>{positionNumber(metrics.targetAmount, 2)}</dd>
                <dt>Risk / reward</dt>
                <dd>1 : {metrics.ratio.toFixed(2)}</dd>
              </dl>
            )}
            <p className="positionNote">
              Illustrative measurement in the instrument’s quote currency.
              Quantity is in base units, not broker lots. Spread, fees, leverage
              and currency conversion are excluded. P&L per unit uses loaded
              candles from the first entry touch through the end handle. A bar
              with uncertain hit order is marked ambiguous. No order is placed.
            </p>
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
                  defaultValue={Number.isFinite(p) ? p.toFixed(digits) : ""}
                  onBlur={(e) => {
                    if (Number.isFinite(p))
                      e.currentTarget.value = p.toFixed(digits);
                  }}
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
                {position
                  ? i === 0
                    ? "Start (UTC)"
                    : "End (UTC)"
                  : "UTC " + (i + 1)}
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
                        j === i || (position && i > 0 && j > 0)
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
              .filter((t) => t.kind === "drawing" && t.tool === d.tool)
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
