// Draw only the visible part of a pair of displaced Ichimoku spans. Intersect
// the two lines in screen coordinates so the fill also fits log scales.
export type Band = { a: number[]; b: number[] };
type Edge = { x: number; a: number; b: number };
export function fillBand(
  ctx: CanvasRenderingContext2D,
  band: Band,
  from: number,
  to: number,
  x: (i: number) => number | null,
  y: (price: number) => number | null,
  up: string,
  down: string,
  alpha = 0.17,
  colors?: string[],
) {
  function strip(left: Edge, right: Edge, i: number) {
    ctx.fillStyle =
      colors?.[i] ?? (left.a + right.a <= left.b + right.b ? up : down);
    ctx.beginPath();
    ctx.moveTo(left.x, left.a);
    ctx.lineTo(right.x, right.a);
    ctx.lineTo(right.x, right.b);
    ctx.lineTo(left.x, left.b);
    ctx.closePath();
    ctx.fill();
  }
  ctx.save();
  ctx.globalAlpha = alpha;
  let prev: Edge | undefined;
  for (
    let i = Math.max(0, Math.floor(from));
    i <= Math.min(band.a.length - 1, Math.ceil(to));
    i++
  ) {
    if (!Number.isFinite(band.a[i]) || !Number.isFinite(band.b[i])) {
      prev = undefined;
      continue;
    }
    const a = y(band.a[i]),
      b = y(band.b[i]),
      pos = x(i);
    if (a === null || b === null || pos === null) {
      prev = undefined;
      continue;
    }
    const next = { x: pos, a, b };
    if (prev) {
      const d = prev.a - prev.b,
        e = a - b;
      if (d * e < 0) {
        const k = d / (d - e),
          v = prev.a + (a - prev.a) * k;
        const cross = { x: prev.x + (pos - prev.x) * k, a: v, b: v };
        strip(prev, cross, i);
        strip(cross, next, i);
      } else strip(prev, next, i);
    }
    prev = next;
  }
  ctx.restore();
}
