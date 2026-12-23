"""Persistent rules. Market events are evaluated independently of browser sessions."""

import asyncio
import os
import time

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
        self.retry_after = {}
        self.jobs = asyncio.Queue(2048)
        self.notifications = asyncio.Queue(512)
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
                    active = {(r["symbol"], r["frame"]) for r in self.rules}
                    self.cache = {k: v for k, v in self.cache.items() if k in active}
                    self.retry_after = {
                        k: v for k, v in self.retry_after.items() if k in active
                    }
            except Exception:
                self.rules = []
                self.errors += 1
            await asyncio.sleep(15)

    async def evaluate(self, t):
        for r in self.rules:
            if r["symbol"] != t["symbol"] or not r["enabled"]:
                continue
            try:
                await self.evaluate_rule(r, t)
            except Exception:
                # A broker or notification failure must not starve other rules.
                self.errors += 1

    async def evaluate_rule(self, r, t):
        x = t["price"]
        f = r["frame"]
        v = r["version"]
        s = r["symbol"]
        if r["source"] != "Price":
            try:
                frame(f)
            except ValueError:
                return
            key = (s, f)
            start = bucket(t["stamp"] // 1000, f)
            if key not in self.cache or self.cache[key][0] != start:
                if self.retry_after.get(key, 0) > time.monotonic():
                    return
                try:
                    bars = await self.feed.history_async(s, f)
                except Exception:
                    self.retry_after[key] = time.monotonic() + 10
                    raise
                self.retry_after.pop(key, None)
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
            return
        if crossed(r["direction"], self.prev.get(v), x, r["level"]):
            note = f"{s} {r['source']} {r['direction']} {r['level']:g} · {x:.8g}"
            self.notifications.put_nowait(
                dict(rule_id=r["id"], ver=v, ts=t["stamp"], note=note)
            )
            if not r["recurring"]:
                r["enabled"] = False
        self.prev[v] = x

    async def deliver(self, event):
        # Replay the same database key if the reply was lost after insertion.
        for delay in (0, 0.5, 2):
            if delay:
                await asyncio.sleep(delay)
            try:
                await self.rpc(event)
                return
            except Exception:
                self.errors += 1

    async def send(self):
        while True:
            await self.deliver(await self.notifications.get())

    async def work(self):
        while True:
            t = await self.jobs.get()
            try:
                await self.evaluate(t)
            except Exception:
                self.errors += 1
