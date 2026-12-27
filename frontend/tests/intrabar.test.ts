import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bucket, frames } from "../src/domain";
import { compilePine } from "../src/lab/script";
const source = readFileSync("tests/fixtures/midnight.pine", "utf8");
const symbol = "XAUUSD";
function session(start: number) {
  return Array.from({ length: 31 }, (_, i) => ({
    time: start + i * 60,
    high: i === 0 || i === 30 ? 300 : i === 2 ? 12 : 11,
    low: i === 29 ? 9 : 10,
    open: 10,
    close: 10,
  }));
}
const summer = Date.UTC(2025, 6, 1, 4) / 1000,
  winter = Date.UTC(2025, 0, 2, 5) / 1000;
for (const frame of frames)
  test("Midnight OR original on " + frame, () => {
    const program = compilePine(source, { symbol, frame });
    assert.equal(program.needs[0].frame, "1m");
    for (const start of [winter, summer]) {
      const bars = session(start);
      const time = bucket(start + 1860, frame);
      const run = (seconds: number) =>
        program.run([{ ...bars[0], time }], {
          tick: { stamp: (start + seconds) * 1000, time },
          secondary: [{ symbol, frame: "1m", bars }],
        }).visuals.marks;
      assert.equal(run(1859).length, 0);
      const marks = run(1860);
      assert.equal(marks.length, 10);
      assert.deepEqual(
        marks
          .filter((m) => m.kind === "box")
          .map((m) => [m.points[1], m.points[3], m.bg]),
        [
          [19.5, 18, "#f2364526"],
          [25.5, 24, "#f2364526"],
          [3, 1.5, "#4caf5026"],
          [-3, -4.5, "#4caf5026"],
        ],
      );
      assert.deepEqual(
        marks.filter((m) => m.kind === "line").map((m) => m.points[1]),
        [12, 9, 18.75, 24.75, 2.25, -3.75],
      );
      assert.equal(marks.filter((m) => m.dashed).length, 2);
      assert.ok(
        marks.every(
          (m) =>
            m.barTime &&
            m.points[0] === (start + 1800) * 1000 &&
            m.points[2] === (start + 86340) * 1000,
        ),
      );
    }
  });
test("DST transitions and explicit deletion on new local day", () => {
  for (const [start, hours] of [
    [Date.UTC(2025, 2, 9, 5) / 1000, 23],
    [Date.UTC(2025, 10, 2, 4) / 1000, 25],
  ]) {
    const program = compilePine(source, { symbol, frame: "1m" });
    const bars = session(start);
    const next = start + hours * 3600;
    assert.equal(
      program.run(bars).visuals.marks[0].points[2],
      (next - 60) * 1000,
    );
    assert.equal(
      program.run([...bars, { ...bars[0], time: next }]).visuals.marks.length,
      0,
    );
  }
});
test("Minute study rejects missing data, invalid calls and unbounded loops", () => {
  const market = { symbol, frame: "15m" };
  assert.throws(
    () => compilePine(source, market).run(session(summer)),
    /history/,
  );
  assert.throws(
    () =>
      compilePine(source.replace("array.pop(fibLines)", "fetch(t)"), market),
    /Unsupported function/,
  );
  assert.throws(
    () => compilePine(source + "\nwhile true\n    int z = 1", market).run([]),
    /budget/,
  );
});
test("Never derive zones from an incomplete opening session", () => {
  const c = compilePine(source, { symbol, frame: "1m" });
  assert.throws(
    () => c.run(session(summer).filter((_, i) => i !== 12)),
    /Incomplete one-minute session/,
  );
});
