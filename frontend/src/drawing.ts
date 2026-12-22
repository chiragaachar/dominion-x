import { Shape, Point, Style, Bar } from "./domain";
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
export function drawing(
  ctx: CanvasRenderingContext2D,
  d: Shape,
  xy: (p: Point) => XY,
  w: number,
  h: number,
  selected = false,
  pick?: XY,
) {
  const ps = d.points.map(xy),
    [a, b = a, c = b] = ps,
    t = d.tool;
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
  function box(x: number, y: number, X: number, Y: number, color: string) {
    const alpha = ctx.globalAlpha;
    ctx.globalAlpha = alpha * 0.17;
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
  if (t === "Horizontal line" || t === "Horizontal ray")
    line(t === "Horizontal ray" ? a.x : 0, a.y, w, a.y);
  else if (t === "Vertical line") line(a.x, 0, a.x, h);
  else if (t === "Rectangle") {
    box(a.x, a.y, b.x, b.y, d.color);
    ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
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
    line(a.x, a.y, b.x, b.y);
    for (const k of levels) {
      if (t === "Fib time zones") {
        const x = a.x + (b.x - a.x) * k;
        line(x, 0, x, h);
        ctx.fillText(String(k), x + 4, 32);
      } else {
        const y =
          t === "Fib extension" ? c.y + (b.y - a.y) * k : b.y + (a.y - b.y) * k;
        line(Math.min(a.x, b.x), y, Math.max(a.x, b.x, c.x) + 50, y, String(k));
      }
    }
  } else if (t.endsWith("position")) {
    const right = Math.max(b.x, a.x + 70),
      stop = b.y,
      target = c.y;
    box(a.x, a.y, right, stop, "#ff546d");
    box(a.x, a.y, right, target, "#25dca1");
    line(
      a.x,
      a.y,
      right,
      a.y,
      "R/R  " + rr(d.points[0], d.points[1], d.points[2]).toFixed(2),
    );
    line(
      a.x,
      stop,
      right,
      stop,
      "Risk  " + Math.abs(d.points[1].p - d.points[0].p).toPrecision(5),
    );
    line(
      a.x,
      target,
      right,
      target,
      "Reward  " + Math.abs(d.points[2].p - d.points[0].p).toPrecision(5),
    );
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
  if (d.label && t !== "Text") ctx.fillText(d.label, a.x + 5, a.y + 17);
  if (selected) {
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
    for (const p of ps) {
      ctx.fillStyle = "#111821";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
  return hit || (!!pick && ps.some((p) => dist(p, pick) < 9));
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
      "Brush",
      "Freehand",
    ].includes(tool)
      ? [p]
      : [
            "Parallel channel",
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
      delta = Math.abs(a.p - p.p) || Math.abs(offset.p - a.p) || a.p * 0.001;
    return {
      ...s,
      points: [
        a,
        { t: p.t, p: a.p - dir * delta },
        { t: p.t, p: a.p + dir * delta * 2 },
      ],
    };
  }
  return {
    ...s,
    points: s.points.length === 3 ? [a, p, { t: a.t, p: offset.p }] : [a, p],
  };
}
