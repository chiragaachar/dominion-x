"""Persistent rules. Market events are evaluated independently of browser sessions."""

import asyncio
import os

from market import approved, bucket, frame


def ema(xs, n):
    seed = sum(xs[:n]) / n
    for x in xs[n:]:
        seed += (x - seed) * 2 / (n + 1)
    return seed


def value(rule, bars):
    n = rule["period"]
    xs = [b["close"] for b in bars]
    kind = rule["source"]
    if not xs or len(xs) < n + 1:
        return None
    if kind == "SMA":
        return sum(xs[-n:]) / n
    if kind == "EMA":
        return ema(xs, n)
    if kind == "Momentum":
        return xs[-1] - xs[-n - 1]
    if kind == "ROC":
        return 100 * (xs[-1] / xs[-n - 1] - 1)
    if kind == "RSI":
        d = [y - x for x, y in zip(xs, xs[1:])]
        up = sum(max(0, x) for x in d[:n]) / n
        down = sum(max(0, -x) for x in d[:n]) / n
        for x in d[n:]:
            up = ((n - 1) * up + max(x, 0)) / n
            down = ((n - 1) * down + max(-x, 0)) / n
        return 100 * up / (up + down) if up + down else 50
    return None


def crossed(mode, a, b, x):
    if a is None or b is None:
        return False
    if mode in ("above", "crossOver"):
        return a <= x < b
    if mode in ("below", "crossUnder"):
        return a >= x > b
    return mode == "touch" and (a < x <= b or a > x >= b)


class Alerts:
    def __init__(self, feed, rpc):
        self.feed = feed
        self.rpc = rpc
        self.rules = []
        self.prev = {}
        self.cache = {}
        self.jobs = asyncio.Queue(2048)
        self.errors = 0

    async def refresh(self):
        while True:
            try:
                if (
                    self.feed.enabled
                    and approved("EXN_DISTRIBUTION_APPROVED")
                    and os.getenv("ALERT_WORKER_SECRET")
                ):
                    self.rules = await self.rpc({})
                    keep = {r["version"] for r in self.rules}
                    self.prev = {k: v for k, v in self.prev.items() if k in keep}
                    self.cache = {
                        k: v
                        for k, v in self.cache.items()
                        if k in {(r["symbol"], r["frame"]) for r in self.rules}
                    }
            except Exception:
                self.rules = []
                self.errors += 1
            await asyncio.sleep(15)

    async def evaluate(self, t):
        for r in self.rules:
            if r["symbol"] != t["symbol"] or not r["enabled"]:
                continue
            x = t["price"]
            f = r["frame"]
            v = r["version"]
            s = r["symbol"]
            if r["source"] != "Price":
                try:
                    frame(f)
                except ValueError:
                    continue
                key = (s, f)
                start = bucket(t["stamp"] // 1000, f)
                if key not in self.cache or self.cache[key][0] != start:
                    bars = await asyncio.to_thread(self.feed.history, s, f)
                    self.cache[key] = (
                        start,
                        [b.copy() for b in bars if b["time"] <= start],
                    )
                bars = self.cache[key][1]
                if not bars or bars[-1]["time"] != start:
                    bars.append({"time": start, "close": x})
                bars[-1]["close"] = x
                x = value(r, bars)
            if x is None:
                continue
            if crossed(r["direction"], self.prev.get(v), x, r["level"]):
                note = f"{s} {r['source']} {r['direction']} {r['level']:g} · {x:.8g}"
                await self.rpc(dict(rule_id=r["id"], ver=v, ts=t["stamp"], note=note))
                if not r["recurring"]:
                    r["enabled"] = False
            self.prev[v] = x

    async def work(self):
        while True:
            t = await self.jobs.get()
            try:
                await self.evaluate(t)
            except Exception:
                self.errors += 1
