import { test } from "node:test";
import assert from "node:assert/strict";
import { defaults, style, tools, type Shape } from "../src/domain";
import { drawingSettings, newDrawing, styleForTool } from "../src/drawing";
import { reconcile } from "../src/reconcile";
import { upgrade } from "../src/workspace";
import { notes } from "../src/toolkit";

test("every registered drawing restores its style without reusing identity, notes or anchors", () => {
  for (const tool of tools) {
    const first: Shape = {
      ...newDrawing(tool, { t: 100, p: 23 }, style),
      label: "test",
      color: "#2299bb",
      opacity: 77,
      width: 4,
      dash: "Dotted",
      size: 18,
      levels: "0,0.5,1",
      locked: true,
      hidden: true,
      group: "old",
      name: "old",
      frame: "15m",
      detail: {
        midline: false,
        fill: 42,
        fillColor: "#3388ef",
        position: { riskPercent: 3 },
        levelColors: ["#fafafa"],
        disabled: [1],
      },
    };
    const settings = drawingSettings(first, tool);
    const p = upgrade(
      JSON.parse(
        JSON.stringify({ ...defaults, toolStyles: { [tool]: settings } }),
      ),
    );
    const next = newDrawing(
      tool,
      { t: 123, p: 30 },
      styleForTool(p, tool, "1h"),
    );
    assert.notEqual(next.id, first.id);
    assert.ok(next.points.every((q) => q.t === 123 && q.p === 30));
    assert.deepEqual(
      [next.locked, next.hidden, next.name, next.group],
      [false, undefined, undefined, undefined],
    );
    assert.deepEqual(drawingSettings(next, tool), { ...settings, frame: "1h" });
    assert.equal(next.label, notes.includes(tool) ? "" : "test");
    assert.equal(next.color, "#2299bb");
    assert.notEqual(next.detail, p.toolStyles[tool].detail);
    assert.equal(
      styleForTool(p, tool === "Rectangle" ? "Trend line" : "Rectangle", "1h")
        .color,
      style.color,
    );
  }
});
test("sync merges independent tool styles and reports competing edits to one tool", () => {
  const base = upgrade(),
    a = upgrade({ toolStyles: { Rectangle: { ...style, color: "#223344" } } }),
    b = upgrade({
      toolStyles: { "Short position": { ...style, opacity: 80 } },
    });
  const result = reconcile(base, a, b);
  assert.deepEqual(result.conflicts, []);
  assert.deepEqual(result.merged.toolStyles, {
    ...a.toolStyles,
    ...b.toolStyles,
  });
  assert.deepEqual(
    reconcile(base, a, upgrade({ toolStyles: { Rectangle: style } })).conflicts,
    ["Rectangle settings"],
  );
});
test("legacy workspaces keep the fallback, invalid stored styles are skipped", () => {
  const p = upgrade({
    style: { ...style, width: 4 },
    toolStyles: { Rectangle: { ...style, width: 111 }, Other: style },
  });
  assert.deepEqual(p.toolStyles, {});
  assert.equal(styleForTool(p, "Rectangle", "15m").width, 4);
});
