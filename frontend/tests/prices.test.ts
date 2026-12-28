import { test } from "node:test";
import assert from "node:assert/strict";
import { symbols } from "../src/domain";
import { priceDigits, priceText, alertText } from "../src/prices";
import { axisPrice } from "../src/appearance";

test("all watchlist symbols retain fixed zeros across price labels and alerts", () => {
  const expected: Record<string, number> = {
    XAUUSD: 3,
    XAGUSD: 3,
    XAUUSD247: 3,
    BTCUSD: 2,
    ETHUSD: 2,
    EURUSD: 5,
    GBPUSD: 5,
    USDJPY: 3,
    USDCHF: 5,
    USDCAD: 5,
    AUDUSD: 5,
    NZDUSD: 5,
  };
  assert.deepEqual(Object.keys(expected).sort(), [...symbols].sort());
  for (const symbol of symbols) {
    const digits = expected[symbol];
    assert.equal(priceDigits(symbol), digits);
    for (const n of [0, 1.2, 1.23456, -0.005, 10 ** -digits]) {
      assert.equal(priceText(symbol, n), n.toFixed(digits));
      assert.equal(axisPrice(n, priceDigits(symbol)), n.toFixed(digits));
    }
    assert.equal(
      alertText(symbol + " Price above 1 · 1.2"),
      symbol +
        " Price above " +
        (1).toFixed(digits) +
        " · " +
        (1.2).toFixed(digits),
    );
  }
  assert.equal(
    alertText("EURUSD RSI above 70 · 73"),
    "EURUSD RSI above 70 · 73",
  );
});
