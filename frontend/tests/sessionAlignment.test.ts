import { test } from "node:test";
import assert from "node:assert/strict";
import { applyTick, bucket, canonicalFrame, closeAt } from "../src/domain";
const at = (t: string) => Date.parse(t) / 1000;
test("New York winter and summer 4h and daily boundaries", () => {
  for (const [now, start, daily, end] of [
    [
      "2026-12-31T16:17:00Z",
      "2026-12-31T14:00:00Z",
      "2026-12-30T22:00:00Z",
      "2026-12-31T18:00:00Z",
    ],
    [
      "2026-07-01T16:17:00Z",
      "2026-07-01T13:00:00Z",
      "2026-06-30T21:00:00Z",
      "2026-07-01T17:00:00Z",
    ],
  ]) {
    assert.equal(bucket(at(now), "4h"), at(start));
    assert.equal(bucket(at(now), "1d"), at(daily));
    assert.equal(closeAt(at(start), "4h"), at(end));
  }
});
test("daily countdown accounts for 23 and 25 hour DST days", () => {
  assert.equal(
    closeAt(at("2026-03-07T22:00:00Z"), "1d"),
    at("2026-03-08T21:00:00Z"),
  );
  assert.equal(
    closeAt(at("2026-10-31T21:00:00Z"), "1d"),
    at("2026-11-01T22:00:00Z"),
  );
});
test("live tick extends existing aligned candle then opens the next", () => {
  const start = at("2026-12-31T14:00:00Z");
  const bar = { time: start, open: 10, high: 13, low: 9, close: 11 };
  const tick = (t: number, price: number) => ({
    symbol: "XAUUSD",
    stamp: t * 1000,
    price,
    digits: 3,
  });
  const updated = applyTick([bar], tick(start + 7200, 14), "4h");
  assert.equal(updated.length, 1);
  assert.equal(updated[0].high, 14);
  assert.equal(
    applyTick(updated, tick(start + 14400, 12), "4h")[1].time,
    start + 14400,
  );
});

test("typed minutes and hours match the same preset through session changes", () => {
  for (const hours of [2, 3, 4, 6, 8, 12, 24, 48, 72]) {
    const preset = hours < 24 ? hours + "h" : hours / 24 + "d";
    for (const alias of [hours * 60 + "m", hours + "h"]) {
      assert.equal(canonicalFrame(alias), preset);
      for (const value of [
        "2026-12-31T16:17Z",
        "2026-07-01T16:17Z",
        "2026-03-08T20:59Z",
        "2026-11-01T21:30Z",
      ]) {
        const t = at(value),
          start = bucket(t, preset);
        const end = closeAt(start, preset);
        assert.equal(bucket(t, alias), start, alias);
        assert.equal(closeAt(start, alias), end, alias);
        assert.equal(bucket(end - 1, alias), start, alias);
        assert.equal(bucket(end, alias), end, alias);
        const bar = { time: start, open: 11, high: 14, low: 10, close: 12 };
        const quote = {
          symbol: "XAUUSD",
          stamp: t * 1000,
          price: 13,
          digits: 3,
        };
        assert.deepEqual(
          applyTick([bar], quote, alias),
          applyTick([bar], quote, preset),
        );
      }
    }
  }
});
