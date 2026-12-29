import {
  drawing,
  positionInk,
  positionMetrics,
  positionStyle,
  type XY,
} from "./drawing";
import type { Bar, Point, Shape } from "./domain";

// The chart API returns x=0 for fractional logical indices.
export function interpolateX(
  index: number,
  coordinate: (i: number) => number | null,
) {
  const i = Math.floor(index),
    x = coordinate(i);
  if (x === null) return NaN;
  if (i === index) return x;
  return x + (index - i) * ((coordinate(i + 1) ?? NaN) - x);
}

export function straighten(
  anchor: Point,
  end: Point,
  xy: (p: Point) => XY,
  price: (p: XY) => Point,
) {
  const a = xy(anchor),
    b = xy(end),
    dx = b.x - a.x,
    dy = b.y - a.y;
  if (!Number.isFinite(dx + dy)) return end;
  const slope = Math.tan(Math.PI / 8);
  if (Math.abs(dy) <= Math.abs(dx) * slope) return { ...end, p: anchor.p };
  if (Math.abs(dx) <= Math.abs(dy) * slope) return { ...end, t: anchor.t };
  return {
    ...end,
    p: price({ x: b.x, y: a.y + Math.sign(dy) * Math.abs(dx) }).p,
  };
}

// Render only the selected region into a small scratch bitmap. This tests
// the painted paths (including rays, fills and Fib levels), not just anchors.
export function inMarquee(
  start: XY,
  end: XY,
  items: Shape[],
  xy: (p: Point) => XY,
  w: number,
  h: number,
  digits: number,
  bars: Bar[],
) {
  const x = Math.max(0, Math.min(start.x, end.x)),
    y = Math.max(0, Math.min(start.y, end.y));
  const width = Math.min(w, Math.max(start.x, end.x)) - x,
    height = Math.min(h, Math.max(start.y, end.y)) - y;
  if (width < 2 || height < 2) return [];
  const buffer = document.createElement("canvas"),
    scale = Math.min(1, 384 / Math.max(width, height));
  buffer.width = Math.ceil(width * scale);
  buffer.height = Math.ceil(height * scale);
  const ctx = buffer.getContext("2d", { willReadFrequently: true })!;
  ctx.scale(scale, scale);
  ctx.translate(-x, -y);
  return items
    .filter((d) => {
      if (d.locked || d.hidden) return false;
      ctx.clearRect(x, y, buffer.width / scale, buffer.height / scale);
      drawing(ctx, d, xy, w, h, false, undefined, digits, bars);
      const data = ctx.getImageData(0, 0, buffer.width, buffer.height).data;
      for (let i = 3; i < data.length; i += 4) if (data[i]) return true;
      return false;
    })
    .map((d) => d.id);
}

export function positionLabels(
  root: HTMLElement,
  items: Shape[],
  xy: (p: Point) => XY,
  h: number,
  digits: number,
  timer: HTMLElement | null,
) {
  const rows = items
    .flatMap((d) => {
      if (!d.tool.endsWith("position") || !positionMetrics(d)) return [];
      const cfg = positionStyle(d);
      if (!cfg.showPrices) return [];
      return d.points.map((pt, i) => ({
        y: xy(pt).y,
        text: pt.p.toFixed(digits),
        name: ["Entry", "Stop", "Target"][i],
        color: [d.color, cfg.stopColor, cfg.targetColor][i],
      }));
    })
    .filter((r) => Number.isFinite(r.y))
    .sort((a, b) => a.y - b.y);
  // Reserve the live quote first. Keep off-scale values pinned to the edge
  // with an arrow rather than implying the level is at the edge price.
  const blocked =
    timer && !timer.hidden
      ? [
          {
            y: timer.offsetTop + timer.offsetHeight / 2,
            r: timer.offsetHeight / 2,
          },
        ]
      : [];
  const placed = rows.map((row) => {
    const ideal = Math.max(9, Math.min(h - 9, row.y));
    const candidates = [
      ideal,
      ...blocked.flatMap((b) => [b.y - b.r - 9, b.y + b.r + 9]),
    ];
    const top =
      candidates
        .filter(
          (y) =>
            y >= 9 &&
            y <= h - 9 &&
            blocked.every((b) => Math.abs(b.y - y) >= b.r + 9),
        )
        .sort((a, b) => Math.abs(a - ideal) - Math.abs(b - ideal))[0] ?? ideal;
    blocked.push({ y: top, r: 9 });
    return { ...row, top };
  });
  while (root.childElementCount > placed.length)
    root.lastElementChild!.remove();
  placed.forEach(({ y, top, name, color, text }, i) => {
    const el =
      (root.children[i] as HTMLElement) ??
      root.appendChild(document.createElement("span"));
    el.title = name;
    el.style.top = top + "px";
    el.style.backgroundColor = color;
    el.style.color = positionInk(color);
    const value = (y < 0 ? "↑ " : y > h ? "↓ " : "") + text;
    if (el.textContent !== value) el.textContent = value;
  });
  return rows.length;
}
