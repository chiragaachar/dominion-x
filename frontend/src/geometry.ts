import type { Bar, Point, Shape } from "./domain";
import type { XY } from "./drawing";
import { forks, markers, notes, patternLabels } from "./toolkit";

const lerp = (a: XY, b: XY, k: number): XY => ({
  x: a.x + (b.x - a.x) * k,
  y: a.y + (b.y - a.y) * k,
});
const length = (a: XY, b: XY) => Math.hypot(b.x - a.x, b.y - a.y);
const angle = (a: XY, b: XY) => Math.atan2(b.y - a.y, b.x - a.x);
const polar = (a: XY, r: number, t: number) => ({
  x: a.x + Math.cos(t) * r,
  y: a.y + Math.sin(t) * r,
});
export function regression(bars: Bar[]) {
  const n = bars.length;
  if (n < 2) return null;
  const xm = (n - 1) / 2,
    ym = bars.reduce((sum, b) => sum + b.close, 0) / n;
  const slope =
    bars.reduce((s, b, i) => s + (i - xm) * (b.close - ym), 0) /
    ((n * (n * n - 1)) / 12);
  const start = ym - slope * xm;
  const deviation = Math.sqrt(
    bars.reduce((s, b, i) => s + (b.close - start - i * slope) ** 2, 0) / n,
  );
  return { start, end: start + (n - 1) * slope, deviation };
}
export function anchoredAverage(bars: Bar[]) {
  let volume = 0,
    cost = 0;
  const points: Point[] = [];
  for (const b of bars) {
    if (b.volume == null || !Number.isFinite(b.volume) || b.volume < 0) break;
    volume += b.volume;
    cost += b.volume * ((b.high + b.low + b.close) / 3);
    if (volume > 0) points.push({ t: b.time, p: cost / volume });
  }
  return points;
}
function arcThrough(a: XY, b: XY, c: XY) {
  const x = b.x - a.x,
    y = b.y - a.y,
    u = c.x - a.x,
    v = c.y - a.y,
    det = 2 * (x * v - y * u);
  if (Math.abs(det) < 1e-5) return;
  const m = x * x + y * y,
    n = u * u + v * v;
  return { x: a.x + (m * v - y * n) / det, y: a.y + (x * n - m * u) / det };
}
type Stroke = (
  x: number,
  y: number,
  X: number,
  Y: number,
  label?: string,
) => void;
type Rect = (
  x: number,
  y: number,
  X: number,
  Y: number,
  color: string,
  fill?: number,
) => void;
export function extraDrawing(
  ctx: CanvasRenderingContext2D,
  d: Shape,
  ps: XY[],
  xy: (pt: Point) => XY,
  w: number,
  h: number,
  bars: Bar[],
  digits: number,
  line: Stroke,
  box: Rect,
) {
  const t = d.tool,
    [a, b = a, c = b, e = c] = ps;
  const segment = (p: XY, q: XY, label = "") => line(p.x, p.y, q.x, q.y, label);
  function path(points: XY[]) {
    for (let i = 1; i < points.length; i++) segment(points[i - 1], points[i]);
  }
  function curve(fn: (k: number) => XY, n = 64) {
    path(Array.from({ length: n + 1 }, (_, i) => fn(i / n)));
  }
  function ray(p: XY, q: XY) {
    const r = length(p, q);
    if (r > 0.01)
      segment(p, lerp(p, q, (Math.hypot(w, h) + Math.hypot(p.x, p.y)) / r));
  }
  function arrow(p: XY, q: XY) {
    const r = angle(q, p);
    path([polar(q, 11, r + 0.46), q, polar(q, 11, r - 0.46)]);
  }
  const mid = lerp(b, c, 0.5),
    r = length(a, b),
    theta = angle(a, b);
  const levels = d.levels
    .split(",")
    .slice(0, 35)
    .map(Number)
    .filter((v, i) => Number.isFinite(v) && !d.detail?.disabled?.includes(i));
  if (forks.includes(t)) {
    const origin =
      t === "Pitchfork"
        ? a
        : t === "Schiff pitchfork"
          ? { x: a.x, y: (a.y + b.y) / 2 }
          : lerp(a, b, 0.5);
    const aim = t === "Inside pitchfork" ? c : mid;
    const pivot = t === "Inside pitchfork" ? lerp(b, c, 0.5) : origin;
    const dir = { x: aim.x - origin.x, y: aim.y - origin.y };
    path([a, b, c]);
    ray(pivot, { x: pivot.x + dir.x, y: pivot.y + dir.y });
    for (const k of [0, 0.25, 0.75, 1]) {
      const p = lerp(b, c, k);
      ray(p, { x: p.x + dir.x, y: p.y + dir.y });
    }
  } else if (t === "Disjoint channel") {
    segment(a, b);
    segment(c, e);
    ctx.setLineDash([4, 4]);
    segment(lerp(a, c, 0.5), lerp(b, e, 0.5));
  } else if (
    t === "Regression trend" ||
    t === "Anchored VWAP" ||
    t === "Bars pattern" ||
    t === "Position forecast"
  ) {
    const [start, end = start, dest] = d.points;
    const from = Math.min(start.t, end.t),
      to = t === "Anchored VWAP" ? Infinity : Math.max(start.t, end.t);
    const data = bars.filter((x) => x.time >= from && x.time <= to);
    const last = data.at(-1);
    if (t === "Position forecast") {
      const change = (end.p / start.p - 1) * 100;
      const reached = data.some((x) =>
        change > 0 ? x.high >= end.p : x.low <= end.p,
      );
      const label =
        bars[0]?.time > from || end.t <= start.t
          ? "Check range"
          : reached
            ? "Reached"
            : bars.at(-1) && bars.at(-1)!.time > to
              ? "Missed"
              : "Pending";
      segment(
        a,
        b,
        (change >= 0 ? "+" : "") + change.toFixed(2) + "% · " + label,
      );
      arrow(a, b);
    } else if (!last || !bars[0] || from < bars[0].time)
      ctx.fillText("History unavailable", a.x + 5, a.y);
    else if (t === "Regression trend") {
      const fit = regression(data);
      if (!fit) ctx.fillText("Select at least two candles", a.x, a.y - 5);
      else
        for (const k of [-2, 0, 2]) {
          segment(
            xy({ t: data[0].time, p: fit.start + k * fit.deviation }),
            xy({ t: last.time, p: fit.end + k * fit.deviation }),
            k === 0 ? "Regression" : k + "σ",
          );
        }
    } else if (t === "Anchored VWAP") {
      const pts = anchoredAverage(data);
      path(pts.map(xy));
      ctx.fillText(
        pts.length ? "Anchored VWAP · tick volume" : "Tick volume unavailable",
        a.x + 5,
        a.y - 5,
      );
      if (pts.length && pts.at(-1)!.t !== last.time) {
        const q = xy(pts.at(-1)!);
        ctx.fillText("Volume gap", q.x + 4, q.y);
      }
    } else {
      ctx.setLineDash([3, 3]);
      segment(a, b, "Source");
      ctx.setLineDash([]);
      ctx.fillText("Bars pattern · projection", c.x, c.y - 15);
      const move = dest.p - data[0].open,
        dx = c.x - xy({ t: data[0].time, p: data[0].open }).x;
      for (const bar of data) {
        const pt = (p: number) => {
          const q = xy({ t: bar.time, p: p + move });
          return { x: q.x + dx, y: q.y };
        };
        const open = pt(bar.open),
          close = pt(bar.close);
        if (open.x < 0 || open.x > w) continue;
        segment(pt(bar.high), pt(bar.low));
        line(open.x - 3, open.y, open.x, open.y);
        line(close.x, close.y, close.x + 3, close.y);
      }
    }
  } else if (t === "Rotated rectangle") {
    const projection = lerp(
      a,
      b,
      ((c.x - a.x) * (b.x - a.x) + (c.y - a.y) * (b.y - a.y)) / (r * r || 1),
    );
    const shift = (p: XY) => ({
      x: p.x + c.x - projection.x,
      y: p.y + c.y - projection.y,
    });
    path([a, b, shift(b), shift(a), a]);
  } else if (t === "Arc") {
    const center = arcThrough(a, b, c);
    if (!center) path([a, b, c]);
    else {
      const start = angle(center, a),
        delta = (p: XY) =>
          (angle(center, p) - start + Math.PI * 2) % (Math.PI * 2);
      const sweep = delta(c) - (delta(b) > delta(c) ? Math.PI * 2 : 0);
      curve((k) => polar(center, length(a, center), start + sweep * k), 96);
    }
  } else if (t === "Curve" || t === "Double curve") {
    curve((k) => {
      const l = lerp(a, b, k),
        m = lerp(b, c, k),
        q = lerp(l, m, k);
      return t === "Curve" ? q : lerp(q, lerp(m, lerp(c, e, k), k), k);
    });
  } else if (t === "Path" || t === "Polyline") {
    path(ps);
    if (t === "Path" && ps.length >= 2) arrow(ps.at(-2)!, ps.at(-1)!);
    if (t === "Polyline" && ps.length > 2) segment(ps.at(-1)!, a);
  } else if (t === "Ghost feed") {
    ctx.fillText("Ghost · drawn scenario", a.x, a.y - 12);
    for (let i = 1; i < ps.length; i++) {
      const u = ps[i - 1],
        v = ps[i],
        count = Math.max(1, Math.min(200, Math.round(Math.abs(u.x - v.x) / 9)));
      for (let j = 0; j < count; j++) {
        const p = lerp(u, v, j / count),
          q = lerp(u, v, (j + 1) / count),
          x = (p.x + q.x) / 2;
        box(x - 3, p.y, x + 3, q.y, d.color, 25);
        ctx.strokeRect(x - 3, p.y, 6, q.y - p.y);
        line(x, p.y, x, q.y);
      }
    }
  } else if (t === "Fib spiral") {
    // A golden spiral expands by phi for every quarter turn.
    curve(
      (k) =>
        polar(
          a,
          r * Math.pow((1 + Math.sqrt(5)) / 2, -12 * (1 - k)),
          theta - (1 - k) * 6 * Math.PI,
        ),
      240,
    );
  } else if (t === "Trend-based Fib time") {
    path([a, b, c]);
    for (const k of levels) {
      const x = c.x + k * (b.x - a.x);
      line(x, 0, x, h);
      ctx.fillText(String(k), x + 3, 24);
    }
  } else if (t === "Pitchfan") {
    segment(b, c);
    for (const k of [0, 0.25, 1 / 3, 0.5, 2 / 3, 0.75, 1])
      ray(a, lerp(b, c, k));
  } else if (t === "Fib arcs" || t === "Fib wedge" || t === "Sector") {
    const delta =
      t === "Fib arcs"
        ? Math.PI
        : Math.atan2(
            Math.sin(angle(a, c) - theta),
            Math.cos(angle(a, c) - theta),
          );
    const start = t === "Fib arcs" ? theta - Math.PI / 2 : theta;
    segment(a, b);
    if (t !== "Fib arcs") segment(a, polar(a, r, theta + delta));
    for (const l of t === "Sector" ? [1] : levels) {
      curve((k) => polar(a, r * Math.abs(l), start + k * delta));
      if (t !== "Sector") {
        const pos = polar(a, r * Math.abs(l), theta);
        ctx.fillText(String(l), pos.x + 3, pos.y - 4);
      }
    }
  } else if (t === "Gann square" || t === "Gann square fixed") {
    const dx = b.x - a.x,
      dy =
        t === "Gann square"
          ? b.y - a.y
          : Math.sign(b.y - a.y || 1) * Math.abs(dx);
    for (let i = 0; i <= 8; i++) {
      const f = i / 8;
      line(a.x + dx * f, a.y, a.x + dx * f, a.y + dy);
      line(a.x, a.y + dy * f, a.x + dx, a.y + dy * f);
    }
    for (const k of [0.25, 1 / 3, 0.5, 1]) {
      line(a.x, a.y, a.x + dx * k, a.y + dy);
      line(a.x, a.y, a.x + dx, a.y + dy * k);
    }
    line(a.x + dx, a.y, a.x, a.y + dy);
  } else if (t === "Sine line") {
    const span = b.x - a.x;
    if (Math.abs(span) < 2) segment(a, b);
    else
      curve(
        (k) => ({
          x: k * w,
          y:
            a.y +
            (b.y - a.y) * Math.sin(((k * w - a.x) * Math.PI) / (2 * span)),
        }),
        Math.min(3000, Math.ceil(w)),
      );
  } else if (Object.hasOwn(patternLabels, t)) {
    const labels = patternLabels[t];
    path(ps);
    ctx.textAlign = "center";
    ps.forEach((point, i) =>
      ctx.fillText(
        labels[i] ?? "",
        point.x,
        point.y + (point.y > (ps[i - 1] ?? ps[1]).y ? d.size + 8 : -9),
      ),
    );
    ctx.setLineDash([4, 4]);
    if (t === "Head and shoulders") segment(ps[2], ps[4], "Neckline");
    if (t.includes("Triangle") || t === "Elliott triangle") {
      segment(ps[0], ps[4]);
      segment(ps[1], ps[3]);
    }
    if (
      [
        "XABCD pattern",
        "Cypher pattern",
        "ABCD pattern",
        "Three drives pattern",
      ].includes(t)
    ) {
      for (let i = 2; i < ps.length; i++) {
        const [u, v, z] = d.points.slice(i - 2, i + 1);
        const ratio = Math.abs((z.p - v.p) / (v.p - u.p));
        segment(ps[i - 2], ps[i]);
        const m = lerp(ps[i - 2], ps[i], 0.5);
        if (Number.isFinite(ratio))
          ctx.fillText(ratio.toFixed(3), m.x, m.y - 4);
      }
      if (t === "Cypher pattern") segment(a, ps[3]);
    }
  } else if (t === "Arrow marker") {
    ctx.lineWidth = Math.max(4, d.width * 3);
    segment(a, b);
    arrow(a, b);
  } else if (markers.includes(t) && t !== "Price label") {
    const unit = d.size / 13;
    const mark: Record<string, number[][]> = {
      "Flag mark": [
        [0, 0],
        [0, -24],
        [16, -20],
        [0, -15],
      ],
      "Arrow mark up": [
        [-5, 18],
        [5, 18],
        [5, 9],
        [10, 9],
        [0, 0],
        [-10, 9],
        [-5, 9],
        [-5, 18],
      ],
      "Diamond mark": [
        [0, -10],
        [8, 0],
        [0, 10],
        [-8, 0],
        [0, -10],
      ],
      "Check mark": [
        [-8, 0],
        [-2, 6],
        [9, -7],
      ],
      "Cross mark": [
        [-7, -7],
        [7, 7],
        [0, 0],
        [-7, 7],
        [7, -7],
      ],
    };
    if (t === "Heart mark")
      curve((k) => {
        const u = k * 2 * Math.PI;
        return {
          x: a.x + unit * 10 * Math.sin(u) ** 3,
          y:
            a.y -
            unit *
              0.65 *
              (13 * Math.cos(u) -
                5 * Math.cos(2 * u) -
                2 * Math.cos(3 * u) -
                Math.cos(4 * u)),
        };
      });
    else if (t === "Star mark")
      path(
        Array.from({ length: 11 }, (_, i) =>
          polar(a, unit * (i % 2 ? 5 : 11), (i * Math.PI) / 5 - Math.PI / 2),
        ),
      );
    else if (t === "Pin") {
      const center = { x: a.x, y: a.y - 13 * unit };
      path([
        a,
        polar(center, 7 * unit, 0.5),
        ...Array.from({ length: 25 }, (_, i) =>
          polar(center, 7 * unit, 0.5 - (i * (Math.PI + 1)) / 24),
        ),
        a,
      ]);
      curve((k) => polar(center, 2 * unit, k * 2 * Math.PI), 16);
    } else
      path(
        (mark[t] ?? mark["Arrow mark up"]).map(([x, y]) => ({
          x: a.x + x * unit,
          y: a.y + y * unit * (t === "Arrow mark down" ? -1 : 1),
        })),
      );
  } else if ((notes.includes(t) && t !== "Text") || t === "Price label") {
    const price = d.points[0].p.toFixed(digits);
    const rows = (
      t === "Table"
        ? d.label.split(";").slice(0, 12)
        : [
            t === "Price note"
              ? price + " · " + d.label
              : t === "Price label"
                ? price
                : d.label,
          ]
    ).map((row) => (t === "Table" ? row.split("|").slice(0, 8) : [row]));
    const widths = Array.from(
      { length: Math.max(...rows.map((row) => row.length)) },
      (_, i) =>
        Math.max(...rows.map((row) => ctx.measureText(row[i] ?? "").width)) +
        14,
    );
    const width = widths.reduce((sum, x) => sum + x, 0),
      height = d.size + 11;
    const anchor = t === "Callout" ? b : a;
    let y =
      anchor.y -
      height * rows.length -
      (t === "Signpost" ? 36 : t === "Comment" ? 14 : 6);
    const x = anchor.x + (t === "Callout" ? 0 : 5);
    if (t === "Callout" || t === "Comment" || t === "Signpost")
      segment(a, { x, y: y + height * rows.length });
    for (const row of rows) {
      let left = x;
      widths.forEach((cell, i) => {
        box(left, y, left + cell, y + height, "#111111", 90);
        ctx.strokeRect(left, y, cell, height);
        ctx.fillText(row[i] ?? "", left + 7, y + d.size + 4);
        left += cell;
      });
      y += height;
    }
  } else return false;
  return true;
}
