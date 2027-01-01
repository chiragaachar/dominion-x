import test from "node:test";
import assert from "node:assert/strict";
import { style, validDetail, type Detail } from "../src/domain";
import { drawing } from "../src/drawing";
import { appearanceOf } from "../src/appearance";
import { decodeTemplate } from "../src/workspace";
test("drawing template import preserves tool and label placement", () => {
  const detail: Detail = { textX: "Middle", textY: "Top" };
  assert(validDetail(detail));
  const template = {
    kind: "drawing",
    title: "My trend",
    tool: "Trend line",
    body: { ...style, detail },
  };
  assert.deepEqual(
    decodeTemplate(JSON.stringify({ version: 2, template })),
    template,
  );
});
test("watermark sizes are independent", () => {
  const p = appearanceOf(
    { watermarkSize: 150, watermarkMobileSize: 75, watermarkOpacity: 88 },
    true,
  );
  assert.deepEqual(
    [p.watermarkSize, p.watermarkMobileSize, p.watermarkOpacity],
    [150, 75, 88],
  );
});
test("rectangle labels follow bounds and trend labels follow slope", () => {
  for (const tool of ["Trend line", "Rectangle"])
    for (const textX of ["Left", "Middle", "Right"] as const)
      for (const textY of ["Top", "Middle", "Bottom"] as const) {
        let pos: number[] | undefined;
        const ctx = new Proxy(
          {
            fillText: (s: string, x: number, y: number) => {
              if (s === "Test") pos = [x, y];
            },
          },
          { get: (o, k) => Reflect.get(o, k) ?? (() => {}) },
        ) as unknown as CanvasRenderingContext2D;
        drawing(
          ctx,
          {
            ...style,
            id: "test",
            locked: false,
            tool,
            label: "Test",
            detail: { textX, textY },
            points: [
              { t: 20, p: 120 },
              { t: 220, p: 20 },
            ],
          },
          (p) => ({ x: p.t, y: p.p }),
          500,
          500,
        );
        const x = { Left: 25, Middle: 120, Right: 215 }[textX];
        assert.deepEqual(pos, [
          x,
          (tool === "Trend line"
            ? 130 - x / 2
            : { Top: 20, Middle: 70, Bottom: 120 }[textY]) +
            { Top: -4, Middle: 0, Bottom: 4 }[textY],
        ]);
      }
});
