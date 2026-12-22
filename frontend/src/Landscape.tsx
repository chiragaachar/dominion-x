import { useEffect, useRef } from "react";
// Procedural topographic linework. Coordinates describe a surface, never quotes.
export default function Landscape() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext("2d")!;
    const paint = () => {
      const { width: w, height: h } = canvas.getBoundingClientRect(),
        d = Math.min(window.devicePixelRatio, 2);
      canvas.width = w * d;
      canvas.height = h * d;
      ctx.scale(d, d);
      const height = (x: number, z: number) => {
        const wave = (c: number, k: number) =>
          Math.exp(-Math.pow((x - c) * k, 2));
        return (
          h *
          (0.45 +
            z * 0.47 +
            0.046 * Math.sin(7 * x + z * 5) +
            0.055 * Math.sin(5 * x - z * 7) -
            (0.19 + 0.135 * Math.sin(z * 4.7 + 0.8)) *
              wave(0.72 - z * 0.22, 5.5) -
            0.14 * wave(0.1 + z * 0.19, 6) * Math.sin(5 * z + 2) -
            0.12 * wave(1.05 - z * 0.05, 5))
        );
      };
      const grad = ctx.createLinearGradient(0, 0, w, h * 0.6);
      grad.addColorStop(0, "#197064");
      grad.addColorStop(0.54, "#68f4ca");
      grad.addColorStop(1, "#167e70");
      for (let row = 0; row <= 135; row++) {
        const z = row / 135;
        ctx.beginPath();
        for (let i = 0; i <= 340; i++) {
          const x = i / 340;
          ctx.lineTo(x * w, height(x, z));
        }
        ctx.lineTo(w, h * 1.6);
        ctx.lineTo(0, h * 1.6);
        ctx.closePath();
        ctx.fillStyle = "#071312";
        ctx.globalAlpha = 1;
        ctx.fill();
        ctx.globalAlpha =
          (0.32 + 0.56 * Math.pow(Math.cos(z * 7), 2)) * (1 - z * 0.74);
        ctx.strokeStyle = grad;
        ctx.lineWidth = row % 8 === 0 ? 1.2 : 0.72;
        ctx.stroke();
        ctx.globalAlpha = 0.16;
        for (let i = 0; i < 156; i++) {
          const x = i / 155;
          ctx.beginPath();
          ctx.moveTo(x * w, height(x, z));
          ctx.lineTo(x * w, height(x, z - 1 / 135));
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    };
    const obs = new ResizeObserver(paint);
    obs.observe(canvas);
    return () => obs.disconnect();
  }, []);
  return <canvas className="terrain" ref={ref} aria-hidden />;
}
