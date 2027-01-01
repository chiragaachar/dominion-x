import { extraDrawing } from "./geometry";
import { anchorCount, strokes, notes } from "./toolkit";
import {
  Shape,
  Pref,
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
// Entry, stop and target are price anchors. Only the end grip changes duration.
export function positionGrip(points: Point[], handle: number, q: Point) {
  const [a, b, c] = points;
  if (handle === 3 && q.t > a.t) return [a, { ...b, t: q.t }, { ...c, t: q.t }];
  if (q.p <= 0) return points;
  if (handle === 0 && q.t < b.t && (q.p - b.p) * (q.p - c.p) < 0)
    return [q, b, c];
  if (handle === 1 && (q.p - a.p) * (b.p - a.p) > 0)
    return [a, { ...b, p: q.p }, c];
  if (handle === 2 && (q.p - a.p) * (c.p - a.p) > 0)
    return [a, b, { ...c, p: q.p }];
  return points;
}
export function positionKnobs([a, b, c]: XY[]) {
  return [a, { x: a.x, y: b.y }, { x: a.x, y: c.y }, { x: b.x, y: a.y }];
}
export function positionHit([a, b, c]: XY[], p: XY) {
  const insideX = (p.x - a.x) * (p.x - b.x) <= 0;
  const insideY = (p.y - b.y) * (p.y - c.y) <= 0;
  if (positionKnobs([a, b, c]).some((k) => dist(k, p) <= 10)) return true;
  return (
    (insideX &&
      (insideY || Math.min(Math.abs(p.y - b.y), Math.abs(p.y - c.y)) <= 6)) ||
    (insideY && Math.abs(p.x - b.x) <= 6)
  );
}
export function positionHandle(ps: XY[], p: XY) {
  const [a, b, c] = ps;
  const direct = positionKnobs(ps).findIndex((k) => dist(k, p) <= 10);
  if (direct >= 0) return direct;
  if (Math.abs(p.y - b.y) <= 6) return 1;
  if (Math.abs(p.y - c.y) <= 6) return 2;
  if (Math.abs(p.x - b.x) <= 6) return 3;
  return Math.abs(p.y - a.y) <= 5 ? 0 : -1;
}
// Read only the loaded, untransformed candles inside the measurement.
// OHLC cannot establish a fill sequence on an entry or double-touch bar.
export function positionOutcome(d: Shape, bars: Bar[]) {
  const [a, b, c] = d.points,
    dir = d.tool === "Long position" ? 1 : -1;
  if (!bars.length || bars[0].time > a.t || b.t < a.t) return null;
  let lo = 0,
    hi = bars.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (bars[m].time < a.t) lo = m + 1;
    else hi = m;
  }
  let last: number | undefined;
  for (let i = lo; i < bars.length && bars[i].time <= b.t; i++) {
    const bar = bars[i],
      first = last === undefined;
    if (first && (bar.high < a.p || bar.low > a.p)) continue;
    const stop = dir === 1 ? bar.low <= b.p : bar.high >= b.p;
    const target = dir === 1 ? bar.high >= c.p : bar.low <= c.p;
    if ((stop && target) || (first && bar.open !== a.p && (stop || target)))
      return { state: "Ambiguous", change: null };
    if (stop || target)
      return {
        state: stop ? "Stop" : "Target",
        change: ((stop ? b.p : c.p) - a.p) * dir,
      };
    last = bar.close;
  }
  return last === undefined
    ? null
    : { state: "Open", change: (last - a.p) * dir };
}
export function positionInk(color: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#111111" : "#ffffff";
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
  bars: Bar[] = [],
  hovered = false,
) {
  const ps = d.points.map(xy),
    [a, b = a, c = b] = ps,
    t = d.tool,
    opt = d.detail ?? {},
    knobs =
      t === "Rectangle"
        ? handles(a, b)
        : t.endsWith("position") && ps.length === 3
          ? positionKnobs(ps)
          : ps;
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
  if (!extraDrawing(ctx, d, ps, xy, w, h, bars, priceDigits, line, box)) {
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
        ctx.fillText(
          k < 1 ? "1×" + Math.round(1 / k) : k + "×1",
          b.x + 3,
          y - 3,
        );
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
          ? ((Math.atan2(a.y - b.y, b.x - a.x) * 180) / Math.PI).toFixed(1) +
            "°"
          : (change > 0 ? "+" : "") +
            change.toFixed(priceDigits) +
            (first.p
              ? " (" + ((change / first.p) * 100).toFixed(2) + "%)"
              : "") +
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
          : d.levels
              .split(",")
              .slice(0, 35)
              .map(Number)
              .filter(Number.isFinite);
      if (opt.trend !== false) {
        ctx.save();
        ctx.setLineDash([5, 5]);
        line(a.x, a.y, b.x, b.y);
        ctx.restore();
      }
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
          const level = opt.percent
            ? Number((k * 100).toFixed(6)) + "%"
            : String(k);
          const text = [
            opt.labels !== false ? level : "",
            opt.prices ? "(" + price.toFixed(priceDigits) + ")" : "",
          ]
            .filter(Boolean)
            .join(" ");
          const width = ctx.measureText(text).width;
          const gap = 6;
          const center = (left + right) / 2;
          ctx.save();
          ctx.textBaseline = "middle";
          if (!text) line(left, y, right, y);
          else if (opt.align === "Center") {
            if (center - width / 2 - gap > left)
              line(left, y, center - width / 2 - gap, y);
            if (center + width / 2 + gap < right)
              line(center + width / 2 + gap, y, right, y);
            ctx.textAlign = "center";
            ctx.fillText(text, center, y);
          } else if (opt.align === "Right") {
            const x = Math.min(right + gap, w - width - gap);
            line(left, y, Math.min(right, x - gap), y);
            ctx.textAlign = "left";
            ctx.fillText(text, x, y);
          } else {
            const x = Math.max(left - gap, width + gap);
            line(Math.max(left, x + gap), y, right, y);
            ctx.textAlign = "right";
            ctx.fillText(text, x, y);
          }
          ctx.restore();
        }
      }
    } else if (t.endsWith("position")) {
      const left = Math.min(a.x, b.x, c.x),
        right = Math.max(a.x, b.x, c.x),
        stop = b.y,
        target = c.y,
        cfg = positionStyle(d),
        m = positionMetrics(d);
      if (pick) {
        ctx.restore();
        return positionHit(ps, pick);
      }
      box(left, a.y, right, stop, cfg.stopColor, cfg.stopFill);
      box(left, a.y, right, target, cfg.targetColor, cfg.targetFill);
      ctx.strokeStyle = d.color;
      ctx.lineWidth = Math.max(1, d.width / 2);
      line(left, a.y, right, a.y);
      if (
        m &&
        (selected || hovered || cfg.alwaysShow) &&
        cfg.showMetrics &&
        right > 0 &&
        left < w
      ) {
        const fmt = (n: number) => n.toFixed(priceDigits);
        const amount = (n: number) => positionNumber(n, 2);
        const result = positionOutcome(d, bars);
        const center = (Math.max(0, left) + Math.min(w, right)) / 2;
        const size = Math.min(28, Math.max(10, d.size - 2));
        ctx.font = "600 " + size + 'px "Inter Variable", sans-serif';
        const tag = (
          rows: string[],
          y: number,
          color: string,
          edge: number,
        ) => {
          const height = rows.length * (size + 3) + 5;
          const width = Math.min(
            w,
            Math.ceil(Math.max(...rows.map((r) => ctx.measureText(r).width))) +
              12,
          );
          const x = Math.round(
            Math.max(0, Math.min(w - width, center - width / 2)),
          );
          const top = Math.round(edge < 0 ? y - height - 9 : y + 9);
          if (top + height < 0 || top > h) return;
          ctx.save();
          ctx.globalAlpha = 1;
          ctx.setLineDash([]);
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.roundRect(x, top, width, height, 3);
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = "#ffffff80";
          if (rows.length > 1) ctx.stroke();
          ctx.fillStyle =
            cfg.textColor === "#ffffff" ? positionInk(color) : cfg.textColor;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          rows.forEach((r, i) =>
            ctx.fillText(
              r,
              x + width / 2,
              top + 3 + (size + 3) * (i + 0.5),
              Math.max(1, width - 8),
            ),
          );
          ctx.restore();
        };
        const profit = result?.change;
        const status =
          profit == null
            ? result
              ? "Intrabar order unknown"
              : "Entry pending / no data"
            : (result?.state === "Open" ? "Open" : "Closed") +
              " P&L/unit " +
              (profit > 0 ? "+" : "") +
              fmt(profit);
        const targetSide = Math.sign(target - a.y);
        const side =
          Math.abs(target - a.y) > Math.abs(stop - a.y)
            ? targetSide
            : -targetSide;
        const zone = (
          name: string,
          delta: number,
          pct: number,
          balance: number,
        ) =>
          name +
          " " +
          fmt(delta) +
          " (" +
          pct.toFixed(3) +
          "%) · Amount " +
          amount(balance);
        const room = (size + 3) * 2 + 14;
        if (Math.abs(target - a.y) > room || side !== targetSide)
          tag(
            [
              zone(
                "Target",
                m.reward,
                m.rewardChange,
                cfg.accountSize + m.targetAmount,
              ),
            ],
            target,
            cfg.targetColor,
            targetSide,
          );
        if (Math.abs(stop - a.y) > room || side === targetSide)
          tag(
            [
              zone(
                "Stop",
                m.risk,
                m.riskChange,
                cfg.accountSize - m.riskAmount,
              ),
            ],
            stop,
            cfg.stopColor,
            -targetSide,
          );
        tag(
          [
            status + " · Qty " + positionNumber(m.quantity, 2),
            "Risk/reward ratio " + m.ratio.toFixed(2),
          ],
          a.y,
          profit == null
            ? "#343434"
            : profit < 0
              ? cfg.stopColor
              : cfg.targetColor,
          side,
        );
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
    } else if (strokes.includes(t)) {
      if (t === "Highlighter") {
        ctx.lineWidth = Math.max(10, d.width * 8);
        ctx.globalAlpha *= 0.28;
      }
      if (t === "Brush") {
        ctx.lineWidth = d.width * 4;
        ctx.globalAlpha *= 0.5;
      }
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineJoin = "round";
      for (let i = 1; i < ps.length; i++) {
        if (
          pick &&
          segment(pick, ps[i - 1], ps[i]) < Math.max(7, ctx.lineWidth / 2)
        )
          hit = true;
        ctx.lineTo(ps[i].x, ps[i].y);
      }
      ctx.stroke();
    } else {
      const label =
        t === "Price range"
          ? (d.points[1].p - d.points[0].p).toFixed(priceDigits) +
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
  }
  ctx.fillStyle = ctx.strokeStyle = d.color;
  ctx.textAlign = "left";
  if (d.label && !notes.includes(t)) {
    const horizontal = t === "Horizontal line" || t === "Horizontal ray";
    const vertical = t === "Vertical line";
    const xs = ps.map((p) => p.x),
      ys = ps.map((p) => p.y);
    const left = t === "Horizontal line" ? 0 : Math.min(...xs),
      right = horizontal ? w : Math.max(...xs);
    const top = vertical ? 0 : Math.min(...ys),
      bottom = vertical ? h : Math.max(...ys);
    const mid = opt.textX === "Middle",
      end = opt.textX === "Right";
    const inset = Math.min(5, (right - left) / 2);
    const x = mid ? (left + right) / 2 : end ? right - inset : left + inset;
    const lineLabel =
      ps.length === 2 && /\b(line|ray|arrow|angle)\b/i.test(t) && a.x !== b.x;
    const y = lineLabel
      ? a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x)
      : opt.textY === "Top"
        ? top
        : opt.textY === "Middle"
          ? (top + bottom) / 2
          : bottom;
    ctx.save();
    ctx.textAlign = mid ? "center" : end ? "right" : "left";
    ctx.textBaseline =
      opt.textY === "Top"
        ? "bottom"
        : opt.textY === "Middle"
          ? "middle"
          : "top";
    ctx.fillText(
      d.label,
      x,
      y + (opt.textY === "Top" ? -4 : opt.textY === "Middle" ? 0 : 4),
    );
    ctx.restore();
  }
  if (selected || (hovered && t.endsWith("position"))) {
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#111111";
    for (const [idx, p] of (strokes.includes(t)
      ? [a, ps.at(-1)!]
      : knobs
    ).entries()) {
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      if (
        (t === "Rectangle" && idx >= 4) ||
        (t.endsWith("position") && idx > 0)
      )
        ctx.rect(p.x - 4, p.y - 4, 8, 8);
      else ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
  return hit || (!!pick && knobs.some((p) => dist(p, pick) < 9));
}
// Store settings only. Coordinates, object identity, lock state and note text
// belong to a single drawing. Never leak them to another chart or symbol.
export function drawingSettings(d: Style & { frame?: string }, tool: string) {
  const { color, width, opacity, dash, size, levels, detail, label } = d;
  return {
    color,
    width,
    opacity,
    dash,
    size,
    levels,
    label: notes.includes(tool) ? "" : label,
    ...(detail ? { detail: structuredClone(detail) } : {}),
  };
}
export function styleForTool(p: Pref, tool: string) {
  const saved = p.toolStyles[tool];
  // Visibility is specific to an object. Do not copy a saved interval to new drawings.
  if (saved) return drawingSettings(saved, tool);
  return p.style.color === "#a0a0a0" && ["#ffffff", "#b7b7b7"].includes(p.bg)
    ? { ...p.style, color: "#222222" }
    : p.style;
}
export function newDrawing(tool: string, p: Point, style: Style): Shape {
  return {
    ...style,
    tool,
    points: Array.from({ length: anchorCount(tool) }, () => ({ ...p })),
    locked: false,
    id: crypto.randomUUID(),
  };
}
export function stretch(s: Shape, p: Point, offset: Point): Shape {
  const a = s.points[0];
  if (strokes.includes(s.tool))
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
