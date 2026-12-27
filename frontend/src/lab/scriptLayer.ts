import type {
  ISeriesPrimitive,
  IPrimitivePaneRenderer,
  SeriesAttachedParameter,
  UTCTimestamp,
} from "lightweight-charts";
import { closeAt } from "../domain";
import { fillBand } from "../cloudBand";
import type { Result } from "./jobs";

// Use the attached series' price scale and actual chart times, including on a
// separate indicator pane. Script text only reaches Canvas fillText.
export class ScriptLayer implements ISeriesPrimitive {
  private host?: SeriesAttachedParameter;
  private result?: Result;
  private times: number[] = [];
  private foreground = "#888888";
  private view = { renderer: () => this.renderer };
  attached(host: SeriesAttachedParameter) {
    this.host = host;
  }
  detached() {
    this.host = undefined;
    this.result = undefined;
  }
  paneViews() {
    return [this.view];
  }
  update(result?: Result, times: number[] = [], foreground = "#888888") {
    this.result = result;
    this.times = times;
    this.foreground = foreground;
    this.host?.requestUpdate();
  }
  private renderer: IPrimitivePaneRenderer = {
    draw: (target) =>
      target.useMediaCoordinateSpace(({ context: ctx, mediaSize: size }) => {
        const host = this.host,
          result = this.result;
        if (!host || !result) return;
        const { marks, fills } = result.visuals;
        const scale = host.chart.timeScale();
        const x = (i: number) =>
          this.times[i] === undefined
            ? null
            : scale.timeToCoordinate(this.times[i] as UTCTimestamp);
        const timeX = (ms: number) => {
          const t = ms / 1000;
          let lo = 0,
            hi = this.times.length;
          while (lo < hi) {
            const mid = (lo + hi) >>> 1;
            if (this.times[mid] <= t) lo = mid + 1;
            else hi = mid;
          }
          const i = Math.max(0, lo - 1),
            left = x(i);
          if (left === null) return null;
          const start = this.times[i],
            next =
              this.times[i + 1] ?? closeAt(start, result.visuals.drawingFrame!);
          const right = x(i + 1) ?? left + scale.options().barSpacing;
          return left + ((right - left) * (t - start)) / (next - start);
        };
        const y = (v: number) => host.series.priceToCoordinate(v);
        ctx.save();
        if (fills.length || result.plots.some((p) => p.style === "linebr")) {
          const range = scale.getVisibleRange();
          const start = range
            ? Math.max(
                0,
                this.times.findIndex((t) => t >= Number(range.from)) - 1,
              )
            : 0;
          const end = range
            ? this.times.findIndex((t) => t > Number(range.to))
            : -1;
          for (const fill of fills)
            fillBand(
              ctx,
              {
                a: result.plots[fill.a].values,
                b: result.plots[fill.b].values,
              },
              start,
              end < 0 ? this.times.length - 1 : end,
              x,
              y,
              fill.color,
              fill.color,
              1,
              fill.colors,
            );
          // Whitespace in the native line series may connect distant points.
          // Draw only consecutive finite segments for plot.style_linebr.
          for (const plot of result.plots) {
            if (plot.hidden || plot.style !== "linebr") continue;
            ctx.lineWidth = plot.width;
            ctx.lineCap = "round";
            const last = end < 0 ? this.times.length - 1 : end;
            let previous: { x: number; y: number } | undefined;
            for (let i = start; i <= last; i++) {
              const value = plot.values[i];
              const px = x(i),
                py = Number.isFinite(value) ? y(value) : null;
              if (px === null || py === null || !Number.isFinite(py)) {
                previous = undefined;
                continue;
              }
              if (previous) {
                ctx.strokeStyle =
                  plot.colors?.[i] ?? plot.color ?? this.foreground;
                ctx.beginPath();
                ctx.moveTo(previous.x, previous.y);
                ctx.lineTo(px, py);
                ctx.stroke();
              }
              previous = { x: px, y: py };
            }
          }
        }
        ctx.font = "11px sans-serif";
        ctx.textBaseline = "middle";
        ctx.textAlign = "center";
        for (const mark of result.visuals.markers) {
          const left = x(mark.index);
          if (left !== null && left >= -80 && left <= size.width + 80)
            drawMarker(
              ctx,
              mark,
              left,
              y(mark.price),
              size.height,
              result.overlay,
              this.foreground,
            );
        }
        for (const mark of marks) {
          const [a, b, c, d] = mark.points;
          const color = mark.color ?? this.foreground;
          ctx.lineWidth = mark.width;
          ctx.strokeStyle = color;
          if (mark.kind === "cell") {
            const w = Math.min(102, (size.width - 16) / c),
              h = Math.min(22, (size.height - 16) / d);
            if (w < 2 || h < 2) continue;
            const l =
              (mark.position?.endsWith("right") ? size.width - w * c - 8 : 8) +
              a * w;
            const top =
              (mark.position?.includes("bottom")
                ? size.height - h * d - 8
                : 8) +
              b * h;
            if (mark.bg) {
              ctx.fillStyle = mark.bg;
              ctx.fillRect(l, top, w, h);
            }
            ctx.fillStyle = color;
            ctx.fillText(
              mark.text ?? "",
              l + w / 2,
              top + h / 2,
              Math.max(1, w - 4),
            );
            continue;
          }
          ctx.setLineDash(mark.dashed ? [5, 4] : []);
          const x1 = mark.barTime ? timeX(a) : x(a),
            y1 = y(b);
          if (x1 === null || y1 === null || !Number.isFinite(y1)) continue;
          if (mark.kind === "label") {
            const w = Math.min(
              210,
              ctx.measureText(mark.text ?? "").width + 10,
            );
            if (mark.bg) {
              ctx.fillStyle = mark.bg;
              ctx.fillRect(x1 - w / 2, y1 - 9, w, 18);
            }
            ctx.fillStyle = color;
            ctx.fillText(mark.text ?? "", x1, y1, w - 6);
            continue;
          }
          const x2 = mark.barTime ? timeX(c) : x(c),
            y2 = y(d);
          if (x2 === null || y2 === null || !Number.isFinite(y2)) continue;
          if (mark.kind === "line") {
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
          } else {
            if (mark.bg) {
              ctx.fillStyle = mark.bg;
              ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
            }
            ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
          }
        }
        ctx.restore();
      }),
  };
}

function drawMarker(
  ctx: CanvasRenderingContext2D,
  mark: import("./visuals").Marker,
  x: number,
  price: number | null,
  height: number,
  overlay: boolean,
  foreground: string,
) {
  const { glyph, placement, size, text } = mark;
  const r = size / 2;
  const above = placement === "location.abovebar";
  const below = placement === "location.belowbar";
  const top = placement === "location.top" || (above && !overlay);
  const bottom = placement === "location.bottom" || (below && !overlay);
  if (!top && !bottom && (price === null || !Number.isFinite(price))) return;
  const cy = top
    ? r + 4
    : bottom
      ? height - r - 4
      : price! + (above ? -r - 5 : below ? r + 5 : 0);
  if (cy < -40 || cy > height + 40) return;
  ctx.save();
  ctx.translate(x, cy);
  ctx.fillStyle = ctx.strokeStyle = mark.color ?? foreground;
  ctx.lineWidth = Math.max(1.25, size / 5);
  ctx.beginPath();
  const up = glyph.endsWith("up");
  const sign = up ? -1 : 1;
  let label = false;
  if (glyph.startsWith("char:")) {
    ctx.font = size + "px sans-serif";
    ctx.fillText(glyph.slice(5), 0, 0);
  } else if (glyph === "shape.circle") {
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
  } else if (glyph === "shape.square" || glyph === "shape.diamond") {
    if (glyph === "shape.diamond") ctx.rotate(Math.PI / 4);
    ctx.fillRect(-r, -r, size, size);
    if (glyph === "shape.diamond") ctx.rotate(-Math.PI / 4);
  } else if (glyph === "shape.cross" || glyph === "shape.xcross") {
    if (glyph === "shape.xcross") ctx.rotate(Math.PI / 4);
    ctx.moveTo(0, -r);
    ctx.lineTo(0, r);
    ctx.moveTo(-r, 0);
    ctx.lineTo(r, 0);
    ctx.stroke();
    if (glyph === "shape.xcross") ctx.rotate(-Math.PI / 4);
  } else if (glyph.startsWith("shape.label")) {
    label = true;
    const w = Math.min(
        160,
        Math.max(size, ctx.measureText(text ?? "").width + 8),
      ),
      h = Math.max(14, size);
    ctx.fillRect(-w / 2, -sign * (h / 2 + 2) - h / 2, w, h);
    ctx.moveTo(-4, -2 * sign);
    ctx.lineTo(0, 2 * sign);
    ctx.lineTo(4, -2 * sign);
    ctx.fill();
    if (text) {
      ctx.fillStyle = mark.textColor ?? "#ffffff";
      ctx.fillText(text, 0, -sign * (h / 2 + 2), w - 4);
    }
  } else {
    const arrow = glyph.startsWith("shape.arrow");
    ctx.moveTo(0, r * sign);
    ctx.lineTo(r, arrow ? 0 : -r * sign);
    ctx.lineTo(-r, arrow ? 0 : -r * sign);
    ctx.fill();
    if (arrow) ctx.fillRect(-r * 0.3, 0, 0.6 * r, -r * sign);
  }
  if (text && !label) {
    ctx.fillStyle = mark.textColor ?? foreground;
    ctx.font = "11px sans-serif";
    ctx.fillText(text, 0, (above || bottom ? -1 : 1) * (r + 8), 160);
  }
  ctx.restore();
}
