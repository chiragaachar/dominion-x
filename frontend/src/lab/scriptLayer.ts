import type {
  ISeriesPrimitive,
  IPrimitivePaneRenderer,
  SeriesAttachedParameter,
  UTCTimestamp,
} from "lightweight-charts";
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
        const y = (v: number) => host.series.priceToCoordinate(v);
        ctx.save();
        if (fills.length) {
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
            );
        }
        ctx.font = "11px sans-serif";
        ctx.textBaseline = "middle";
        ctx.textAlign = "center";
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
          const x1 = x(a),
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
          const x2 = x(c),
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
