"""Derived measures from the already authorized daily read. No tick or bar store."""
import math
import statistics


def _smooth(xs, n, alpha):
    value = sum(xs[:n]) / n
    for x in xs[n:]:
        value += alpha * (x - value)
    return value


def screen_daily(bars, boundary):
    # Only use completed trading sessions. The live bid is a separate UI field.
    rows = [b for b in bars if b["time"] < boundary]
    if not rows:
        return {}
    last = rows[-1]
    closes = [row["close"] for row in rows]
    result = {"day": last["time"]}
    if last["open"] > 0:
        result["session"] = 100 * (last["close"] / last["open"] - 1)
    if len(rows) >= 15:
        delta = [b - a for a, b in zip(closes, closes[1:])]
        gain = _smooth([max(0, v) for v in delta], 14, 1 / 14)
        loss = _smooth([max(0, -v) for v in delta], 14, 1 / 14)
        result["rsi"] = 100 * gain / (gain + loss) if gain + loss else 50
        tr = [max(b["high"], a) - min(b["low"], a)
              for a, b in zip(closes, rows[1:])]
        result["atr"] = _smooth(tr, 14, 1 / 14)
    if len(rows) >= 20:
        result["sma"] = sum(closes[-20:]) / 20
    if len(rows) >= 21 and all(x > 0 for x in closes[-21:]):
        changes = [math.log(b / a) for a, b in zip(closes[-21:], closes[-20:])]
        result["vol"] = statistics.stdev(changes) * math.sqrt(252) * 100
    if len(rows) >= 26:
        result["macd"] = _smooth(closes, 12, 2 / 13) - _smooth(closes, 26, 2 / 27)
    if len(rows) >= 50:
        result["trend"] = result["sma"] - sum(closes[-50:]) / 50
    return {k: v for k, v in result.items() if math.isfinite(v)}
