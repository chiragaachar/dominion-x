import { names, symbols, type Pref } from "./domain";

// Compose visible price overlays in CSS pixels, then export at device resolution.
export function snapshot(
  shot: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  plot: HTMLElement,
  p: Pref,
  symbol: string,
  frame: string,
  price: string,
  now: number,
) {
  const ratio = shot.width / plot.clientWidth,
    ctx = shot.getContext("2d")!;
  const origin = plot.getBoundingClientRect();
  ctx.save();
  ctx.scale(ratio, ratio);
  ctx.drawImage(
    overlay,
    overlay.offsetLeft,
    0,
    overlay.clientWidth,
    overlay.clientHeight,
  );
  for (const alert of plot.querySelectorAll<HTMLElement>(
    ".priceAlert:not([hidden])",
  )) {
    const r = alert.getBoundingClientRect(),
      y = r.top - origin.top,
      x = r.left - origin.left;
    ctx.strokeStyle = ctx.fillStyle = p.axisColor;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + r.width, y);
    ctx.stroke();
    const side = p.scaleSide === "Right" ? 1 : -1,
      tip = side === 1 ? x + r.width : x;
    ctx.beginPath();
    ctx.moveTo(tip, y);
    ctx.lineTo(tip + side * 8, y - 5);
    ctx.lineTo(tip + side * 8, y + 5);
    ctx.fill();
  }
  for (const el of plot.querySelectorAll<HTMLElement>(
    ".planTags span,.count",
  )) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const x = r.left - origin.left,
      y = r.top - origin.top,
      css = getComputedStyle(el);
    ctx.fillStyle = css.backgroundColor;
    ctx.fillRect(x, y, r.width, r.height);
    ctx.fillStyle = css.color;
    ctx.font = css.fontSize + " " + css.fontFamily;
    ctx.textBaseline = "middle";
    const lines = el.children.length ? Array.from(el.children) : [el];
    lines.forEach((line, i) =>
      ctx.fillText(
        line.textContent ?? "",
        x + 4,
        y + ((i + 0.5) * r.height) / lines.length,
        r.width - 8,
      ),
    );
  }
  ctx.restore();
  if (!p.brandSnapshot) return shot;
  const out = document.createElement("canvas"),
    margin = 10,
    header = 46,
    footer = 48;
  out.width = shot.width + Math.round(2 * margin * ratio);
  out.height = shot.height + Math.round((header + footer) * ratio);
  const c = out.getContext("2d")!;
  c.fillStyle = "#121212";
  c.fillRect(0, 0, out.width, out.height);
  c.drawImage(shot, Math.round(margin * ratio), Math.round(header * ratio));
  c.scale(ratio, ratio);
  const w = plot.clientWidth;
  c.fillStyle = "#c8c8c8";
  c.font = "12px Inter Variable, sans-serif";
  c.fillText(
    (p.displayName.trim() || "Chart") + " created with Dominion X",
    margin,
    19,
    w,
  );
  c.fillText(
    new Intl.DateTimeFormat("en-US", {
      timeZone: p.zone,
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZoneName: "longOffset",
    })
      .format(now)
      .replace("GMT", "UTC"),
    margin,
    36,
    w,
  );
  c.fillStyle = p.bg;
  c.globalAlpha = 0.91;
  c.fillRect(margin + overlay.offsetLeft, header, overlay.clientWidth, 24);
  c.globalAlpha = 1;
  c.fillStyle = p.axisColor;
  c.font = "12px Inter Variable, sans-serif";
  const name = w < 340 ? symbol : names[symbols.indexOf(symbol)] || symbol;
  c.fillText(
    [name, frame, "Exness", price].filter(Boolean).join(" · "),
    margin + overlay.offsetLeft + 7,
    header + 16,
    Math.max(1, overlay.clientWidth - 14),
  );
  c.font = "bold 22px Inter Variable, sans-serif";
  c.fillStyle = "#eee";
  c.fillText("Dominion X", margin, out.height / ratio - 16, w);
  return out;
}
