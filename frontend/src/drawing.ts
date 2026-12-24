import {
  Shape,
  Point,
  Style,
  Bar,
  positionDefaults,
  validPositionStyle,
} from "./domain";
export type XY = { x: number; y: number };
export const dist = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y);
export function segment(p: XY, a: XY, b: XY) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    k = Math.max(
      0,
      Math.min(
        1,
        ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1),
      ),
    );
  return dist(p, { x: a.x + k * dx, y: a.y + k * dy });
}
export function snap(p: number, b: Bar) {
  return [b.open, b.high, b.low, b.close].reduce((a, v) =>
    Math.abs(p - v) < Math.abs(p - a) ? v : a,
  );
}
export function rr(a: Point, b: Point, c: Point) {
  return Math.abs(c.p - a.p) / Math.abs(b.p - a.p);
}
// Position drawings are quote-currency measurements, not broker orders.
export function positionStyle(d: Shape) {
  const v = d.detail?.position;
  return { ...positionDefaults, ...(validPositionStyle(v) ? v : {}) };
}
export function positionMetrics(d: Shape) {
  const [entry, stop, target] = d.points;
  if (
    !entry ||
    !stop ||
    !target ||
    ![entry, stop, target].every((p) => Number.isFinite(p.p) && p.p > 0)
  )
    return null;
  const direction = d.tool === "Long position" ? 1 : -1;
  const risk = (entry.p - stop.p) * direction;
  const reward = (target.p - entry.p) * direction;
  if (risk <= 0 || reward <= 0) return null;
  const { accountSize, riskPercent } = positionStyle(d);
  const riskAmount = (accountSize * riskPercent) / 100;
  const quantity = riskAmount / risk;
  const ratio = reward / risk;
  const targetAmount = quantity * reward;
  if (![quantity, ratio, targetAmount].every(Number.isFinite)) return null;
  return {
    risk,
    reward,
    riskAmount,
    quantity,
    ratio,
    targetAmount,
    riskChange: (risk / entry.p) * 100,
    rewardChange: (reward / entry.p) * 100,
  };
}
export function resizePosition(
  points: Point[],
  handle: number,
  q: Point,
): Point[] {
  const [a, b, c] = points;
  if (handle === 1) return [a, q, { ...c, t: q.t }];
  if (handle === 2) return [a, { ...b, t: q.t }, q];
  return points;
}
export function positionNumber(n: number, digits = 4) {
  return n.toLocaleString("en-US", {
    maximumFractionDigits: digits,
    useGrouping: true,
  });
}
// Handle order is anchor-relative, so crossing an opposite edge never swaps the dragged corner.
export function handles(a: XY, b: XY) {
  const x = (a.x + b.x) / 2,
    y = (a.y + b.y) / 2;
  return [
    a,
    b,
    { x: a.x, y: b.y },
    { x: b.x, y: a.y },
    { x, y: a.y },
    { x: b.x, y },
    { x, y: b.y },
    { x: a.x, y },
  ];
}
export function resizeBox([a, b]: Point[], i: number, q: Point) {
  return [
    {
      t: [0, 2, 7].includes(i) ? q.t : a.t,
      p: [0, 3, 4].includes(i) ? q.p : a.p,
    },
    {
      t: [1, 3, 5].includes(i) ? q.t : b.t,
      p: [1, 2, 6].includes(i) ? q.p : b.p,
    },
  ];
}
export function fibPrice(a: number, b: number, k: number, reverse = false) {
  return reverse ? a + (b - a) * k : b + (a - b) * k;
}
export function drawing(
  ctx: CanvasRenderingContext2D,
  d: Shape,
  xy: (p: Point) => XY,
  w: number,
  h: number,
  selected = false,
  pick?: XY,
  priceDigits = 5,
) {
  const ps = d.points.map(xy),
    [a, b = a, c = b] = ps,
    t = d.tool,
    opt = d.detail ?? {},
    knobs = t === "Rectangle" ? handles(a, b) : ps;
  if (!a || ps.some((p) => !Number.isFinite(p.x + p.y))) return false;
  let hit = false;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.lineWidth = d.width;
  ctx.strokeStyle = ctx.fillStyle = d.color;
  ctx.globalAlpha = d.opacity / 100;
  ctx.lineCap = "round";
  ctx.setLineDash(
    d.dash === "Dashed" ? [7, 6] : d.dash === "Dotted" ? [1, 4] : [],
  );
  ctx.font = d.size + "px Inter Variable, sans-serif";
  function line(x: number, y: number, X: number, Y: number, label = "") {
    if (pick && segment(pick, { x, y }, { x: X, y: Y }) < 7) hit = true;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(X, Y);
    ctx.stroke();
    if (label) ctx.fillText(label, x + 4, y - 5);
  }
  function box(
    x: number,
    y: number,
    X: number,
    Y: number,
    color: string,
    fill = 17,
  ) {
    const alpha = ctx.globalAlpha;
    ctx.globalAlpha = (alpha * fill) / 100;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, X - x, Y - y);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = d.color;
    if (
      pick &&
      (pick.x - x) * (pick.x - X) <= 0 &&
      (pick.y - y) * (pick.y - Y) <= 0
    )
      hit = true;
  }
  function extend(x: number, y: number, both = false) {
    const dx = x - a.x,
      dy = y - a.y,
      len = Math.hypot(dx, dy);
    if (len < 0.01) return;
    const k = (Math.hypot(w, h) + Math.hypot(a.x, a.y) + 1) / len;
    line(
      both ? a.x - k * dx : a.x,
      both ? a.y - k * dy : a.y,
      a.x + k * dx,
      a.y + k * dy,
    );
  }
  function circle(r: number) {
    if (!r || !Number.isFinite(r)) return;
    ctx.beginPath();
    ctx.arc(a.x, a.y, r, 0, Math.PI * 2);
    ctx.stroke();
    if (pick && Math.abs(dist(a, pick) - r) < 7) hit = true;
  }
  if (t === "Ray" || t === "Extended line")
    extend(b.x, b.y, t === "Extended line");
  else if (t === "Cross line") {
    line(a.x, 0, a.x, h);
    line(0, a.y, w, a.y);
  } else if (t === "Circle") circle(dist(a, b));
  else if (t === "Triangle") {
    line(a.x, a.y, b.x, b.y);
    line(b.x, b.y, c.x, c.y);
    line(c.x, c.y, a.x, a.y);
  } else if (t === "Flat channel") {
    const delta = c.y - a.y;
    line(a.x, a.y, b.x, b.y);
    line(a.x, a.y + delta, b.x, a.y + delta);
  } else if (t === "Cyclic lines" || t === "Time cycles") {
    const step = Math.abs(b.x - a.x);
    if (step >= 2) {
      for (
        let x = a.x + Math.floor(-a.x / step) * step, count = 0;
        x <= w && count < 3000;
        x += step, count++
      ) {
        if (t === "Cyclic lines") line(x, 0, x, h);
        else {
          ctx.beginPath();
          ctx.arc(x + step / 2, a.y, step / 2, Math.PI, 2 * Math.PI);
          ctx.stroke();
          if (
            pick &&
            pick.y <= a.y &&
            Math.abs(
              Math.hypot(x + step / 2 - pick.x, a.y - pick.y) - step / 2,
            ) < 7
          )
            hit = true;
        }
      }
    } else line(a.x, a.y, b.x, b.y);
  } else if (t === "Gann box") {
    for (const k of [0, 0.125, 0.25, 1 / 3, 0.5, 2 / 3, 0.75, 0.875, 1]) {
      const x = a.x + (b.x - a.x) * k,
        y = a.y + (b.y - a.y) * k;
      line(x, a.y, x, b.y);
      line(a.x, y, b.x, y);
    }
    line(a.x, a.y, b.x, b.y);
    line(a.x, b.y, b.x, a.y);
  } else if (t === "Gann fan") {
    for (const k of [1 / 8, 1 / 4, 1 / 3, 1 / 2, 1, 2, 3, 4, 8]) {
      const y = a.y + (b.y - a.y) * k;
      extend(b.x, y);
      ctx.fillText(k < 1 ? "1×" + Math.round(1 / k) : k + "×1", b.x + 3, y - 3);
    }
  } else if (
    t === "Info line" ||
    t === "Date and price range" ||
    t === "Trend angle"
  ) {
    const [first, last = first] = d.points;
    const change = last.p - first.p;
    const label =
      t === "Trend angle"
        ? ((Math.atan2(a.y - b.y, b.x - a.x) * 180) / Math.PI).toFixed(1) + "°"
        : (change > 0 ? "+" : "") +
          Number(change.toPrecision(6)) +
          (first.p ? " (" + ((change / first.p) * 100).toFixed(2) + "%)" : "") +
          " · " +
          Math.abs(Math.round(last.t - first.t)) +
          "s";
    if (t === "Date and price range") {
      box(a.x, a.y, b.x, b.y, d.color);
      ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
    }
    line(a.x, a.y, b.x, b.y, label);
  } else if (t === "Horizontal line" || t === "Horizontal ray")
    line(t === "Horizontal ray" ? a.x : 0, a.y, w, a.y);
  else if (t === "Vertical line") line(a.x, 0, a.x, h);
  else if (t === "Rectangle") {
    box(a.x, a.y, b.x, b.y, opt.fillColor ?? d.color, opt.fill);
    ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
    if (opt.midline !== false) {
      ctx.setLineDash([5, 5]);
      line(a.x, (a.y + b.y) / 2, b.x, (a.y + b.y) / 2);
    }
  } else if (t === "Ellipse") {
    const x = (a.x + b.x) / 2,
      y = (a.y + b.y) / 2,
      rx = Math.abs(a.x - x),
      ry = Math.abs(a.y - y);
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (
      pick &&
      Math.hypot((pick.x - x) / (rx || 1), (pick.y - y) / (ry || 1)) <= 1.1
    )
      hit = true;
  } else if (t.startsWith("Fib")) {
    const levels =
      t === "Fib time zones" && d.levels.includes("0.236")
        ? [0, 1, 2, 3, 5, 8, 13, 21, 34, 55]
        : d.levels.split(",").slice(0, 35).map(Number).filter(Number.isFinite);
    if (opt.trend !== false) line(a.x, a.y, b.x, b.y);
    let lastY: number | undefined;
    const horizontal = t === "Fib retracement" || t === "Fib extension";
    const ordered = levels
      .map((k, i) => ({ k, i }))
      .filter(({ i }) => !opt.disabled?.includes(i));
    if (horizontal) ordered.sort((l, r) => l.k - r.k);
    for (const { k, i } of ordered) {
      ctx.fillStyle = ctx.strokeStyle = opt.levelColors?.[i] ?? d.color;
      if (t === "Fib fan") {
        extend(b.x, a.y + (b.y - a.y) * k);
        ctx.fillText(String(k), b.x + 4, a.y + (b.y - a.y) * k - 3);
      } else if (t === "Fib circles") {
        const r = dist(a, b) * Math.abs(k);
        circle(r);
        ctx.fillText(String(k), a.x + r + 2, a.y - 3);
      } else if (t === "Fib channel") {
        const dx = (c.x - a.x) * k,
          dy = (c.y - a.y) * k;
        line(a.x + dx, a.y + dy, b.x + dx, b.y + dy, String(k));
      } else if (t === "Fib time zones") {
        const x = a.x + (b.x - a.x) * k;
        line(x, 0, x, h);
        ctx.fillText(String(k), x + 4, 32);
      } else {
        const [u, v, z] = d.points,
          price =
            t === "Fib extension"
              ? z.p + (v.p - u.p) * k * (opt.reverse ? -1 : 1)
              : fibPrice(u.p, v.p, k, opt.reverse);
        const y = xy({ ...u, p: price }).y;
        if (!Number.isFinite(y)) continue;
        const left = ["Left", "Both"].includes(opt.extension ?? "")
          ? 0
          : Math.min(a.x, b.x, c.x);
        const right = ["Right", "Both"].includes(opt.extension ?? "")
          ? w
          : Math.max(a.x, b.x, c.x);
        if (lastY !== undefined && opt.fill) {
          ctx.save();
          ctx.globalAlpha *= opt.fill / 100;
          ctx.fillRect(left, lastY, right - left, y - lastY);
          ctx.restore();
        }
        lastY = y;
        line(left, y, right, y);
        const level = opt.percent
          ? Number((k * 100).toFixed(6)) + "%"
          : String(k);
        const text = [
          opt.labels !== false ? level : "",
          opt.prices ? "(" + Number(price.toPrecision(8)) + ")" : "",
        ]
          .filter(Boolean)
          .join(" ");
        ctx.textAlign =
          opt.align === "Right"
            ? "right"
            : opt.align === "Center"
              ? "center"
              : "left";
        ctx.fillText(
          text,
          opt.align === "Right"
            ? right - 4
            : opt.align === "Center"
              ? (left + right) / 2
              : left + 4,
          y - 4,
        );
      }
    }
  } else if (t.endsWith("position")) {
    const left = Math.min(a.x, b.x, c.x),
      right = Math.max(a.x, b.x, c.x),
      stop = b.y,
      target = c.y,
      cfg = positionStyle(d),
      m = positionMetrics(d);
    box(left, a.y, right, stop, cfg.stopColor, cfg.stopFill);
    box(left, a.y, right, target, cfg.targetColor, cfg.targetFill);
    ctx.strokeStyle = cfg.stopColor;
    line(left, stop, right, stop);
    ctx.strokeStyle = cfg.targetColor;
    line(left, target, right, target);
    ctx.strokeStyle = d.color;
    line(left, a.y, right, a.y);
    if (m && (cfg.showMetrics || cfg.showPrices)) {
      const fmt = (n: number) => positionNumber(n, priceDigits);
      const amount = (n: number) => positionNumber(n, 2);
      const center = Math.max(0, Math.min(w, (left + right) / 2));
      // Distinct compact labels sit at the plan boundaries, avoiding the chart's native axes.
      const tag = (rows: string[], y: number, color: string, edge: number) => {
        if (!rows.length) return;
        const height = rows.length * (d.size + 4) + 10;
        const width = Math.min(
          w,
          Math.max(...rows.map((row) => ctx.measureText(row).width)) + 16,
        );
        const x = Math.max(0, Math.min(w - width, center - width / 2));
        const top = Math.max(
          0,
          Math.min(
            h - height,
            edge < 0 ? y - height - 4 : edge > 0 ? y + 4 : y - height / 2,
          ),
        );
        ctx.save();
        ctx.fillStyle = "#111111";
        ctx.globalAlpha = d.opacity / 100;
        ctx.fillRect(x, top, width, height);
        ctx.strokeStyle = color;
        ctx.setLineDash([]);
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, top + 0.5, width - 1, height - 1);
        ctx.fillStyle = cfg.textColor;
        ctx.textAlign = "center";
        rows.forEach((row, i) =>
          ctx.fillText(
            row,
            x + width / 2,
            top + d.size + 5 + i * (d.size + 4),
            Math.max(1, width - 12),
          ),
        );
        ctx.restore();
      };
      const targetRows = [],
        stopRows = [],
        entryRows = [];
      if (cfg.showPrices) {
        targetRows.push("Target  " + fmt(d.points[2].p));
        stopRows.push("Stop  " + fmt(d.points[1].p));
        entryRows.push(
          (t === "Long position" ? "LONG" : "SHORT") +
            " · Entry  " +
            fmt(d.points[0].p),
        );
      }
      if (cfg.showMetrics) {
        targetRows.push(
          "+" +
            fmt(m.reward) +
            " (" +
            m.rewardChange.toFixed(2) +
            "%) · +" +
            amount(m.targetAmount),
        );
        stopRows.push(
          "−" +
            fmt(m.risk) +
            " (" +
            m.riskChange.toFixed(2) +
            "%) · −" +
            amount(m.riskAmount),
        );
        entryRows.push(
          "R/R " + m.ratio.toFixed(2) + " · Qty " + positionNumber(m.quantity),
        );
      }
      // At dense zoom levels render only the entry summary instead of overlapping labels.
      const rowsHeight = (rows: string[]) => rows.length * (d.size + 4) + 10;
      tag(entryRows, a.y, d.color, 0);
      if (Math.abs(target - a.y) > rowsHeight(entryRows) / 2 + 8)
        tag(targetRows, target, cfg.targetColor, Math.sign(target - a.y));
      if (Math.abs(stop - a.y) > rowsHeight(entryRows) / 2 + 8)
        tag(stopRows, stop, cfg.stopColor, Math.sign(stop - a.y));
    }
  } else if (t === "Text") {
    ctx.fillText(d.label, a.x, a.y);
    if (
      pick &&
      pick.x >= a.x - 4 &&
      pick.x < a.x + ctx.measureText(d.label).width + 4 &&
      Math.abs(pick.y - a.y) < d.size + 5
    )
      hit = true;
  } else if (t === "Brush" || t === "Freehand") {
    if (t === "Brush") {
      ctx.lineWidth = d.width * 4;
      ctx.globalAlpha *= 0.5;
    }
    for (let i = 1; i < ps.length; i++)
      line(ps[i - 1].x, ps[i - 1].y, ps[i].x, ps[i].y);
  } else {
    const label =
      t === "Price range"
        ? (d.points[1].p - d.points[0].p).toPrecision(6) +
          " · " +
          ((d.points[1].p / d.points[0].p - 1) * 100).toFixed(2) +
          "%"
        : t === "Date range"
          ? Math.abs(d.points[1].t - d.points[0].t) + " s"
          : "";
    line(
      a.x,
      a.y,
      t === "Date range" ? b.x : t === "Price range" ? a.x : b.x,
      t === "Date range" ? a.y : b.y,
      label,
    );
    if (t === "Parallel channel")
      line(c.x, c.y, c.x + b.x - a.x, c.y + b.y - a.y);
    if (t === "Arrow") {
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      for (const v of [angle - 0.5, angle + 0.5])
        line(b.x, b.y, b.x - Math.cos(v) * 13, b.y - Math.sin(v) * 13);
    }
  }
  ctx.fillStyle = ctx.strokeStyle = d.color;
  ctx.textAlign = "left";
  if (d.label && t !== "Text") ctx.fillText(d.label, a.x + 5, a.y + 17);
  if (selected) {
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#111111";
    for (const [idx, p] of knobs.entries()) {
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      if (t === "Rectangle" && idx >= 4) ctx.rect(p.x - 4, p.y - 4, 8, 8);
      else ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
  return hit || (!!pick && knobs.some((p) => dist(p, pick) < 9));
}
export function newDrawing(tool: string, p: Point, style: Style): Shape {
  return {
    ...style,
    tool,
    points: [
      "Text",
      "Horizontal line",
      "Horizontal ray",
      "Vertical line",
      "Cross line",
      "Brush",
      "Freehand",
    ].includes(tool)
      ? [p]
      : [
            "Parallel channel",
            "Triangle",
            "Fib channel",
            "Flat channel",
            "Fib extension",
            "Long position",
            "Short position",
          ].includes(tool)
        ? [p, p, p]
        : [p, p],
    locked: false,
    id: crypto.randomUUID(),
  };
}
export function stretch(s: Shape, p: Point, offset: Point): Shape {
  const a = s.points[0];
  if (["Freehand", "Brush"].includes(s.tool))
    return { ...s, points: [...s.points.slice(0, 1999), p] };
  if (s.points.length === 1) return { ...s, points: [p] };
  if (s.tool.endsWith("position")) {
    const dir = s.tool === "Long position" ? 1 : -1,
      delta = Math.min(
        Math.abs(a.p - p.p) || Math.abs(offset.p - a.p) || a.p * 0.001,
        a.p * (dir === 1 ? 0.99 : 0.49),
      );
    return {
      ...s,
      points: [
        a,
        { t: p.t, p: a.p - dir * delta },
        { t: p.t, p: a.p + dir * delta * 2 },
      ],
    };
  }
  if (s.tool === "Triangle")
    return { ...s, points: [a, p, { t: a.t, p: p.p }] };
  return {
    ...s,
    points: s.points.length === 3 ? [a, p, { t: a.t, p: offset.p }] : [a, p],
  };
}
