"""Persistent rules. Market events are evaluated independently of browser sessions."""

import asyncio
import os
import time
from dataclasses import dataclass

from market import MAX_STUDY_PAGES, approved, bucket, frame


def ema(xs, n):
    seed = sum(xs[:n]) / n
    for x in xs[n:]:
        seed += (x - seed) * 2 / (n + 1)
    return seed


def required_bars(rule):
    # A change over n periods needs a baseline as well as the n closes.
    return rule["period"] + (rule["source"] not in ("SMA", "EMA"))


@dataclass
class IndicatorHistory:
    start: int
    bars: list
    depths: list[int]
    exhausted: bool = False


def value(rule, bars):
    n = rule["period"]
    xs = [b["close"] for b in bars]
    kind = rule["source"]
    if len(xs) < required_bars(rule):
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
        self.refreshed = None
        self.pending = set()
        self.delivered = 0
        self.delivery_failed = False

    def configured(self):
        return bool(
            self.feed.enabled
            and approved("EXN_DISTRIBUTION_APPROVED")
            and os.getenv("ALERT_WORKER_SECRET")
        )

    def status(self):
        if not self.configured():
            return "Unavailable"
        if self.refreshed is None or time.monotonic() - self.refreshed > 20:
            return "Connecting"
        if self.delivery_failed:
            return "Delivery retrying"
        return "Monitoring"

    async def refresh_once(self):
        if not self.configured():
            self.rules = []
            self.prev.clear()
            self.refreshed = None
            return
        try:
            rules = await self.rpc({})
            if not isinstance(rules, list):
                raise ValueError("Invalid worker response")
            keep = {r["version"] for r in rules}
            self.prev = {k: v for k, v in self.prev.items() if k in keep}
            active = {(r["symbol"], r["frame"]) for r in rules}
            self.cache = {k: v for k, v in self.cache.items() if k in active}
            self.retry_after = {
                k: v for k, v in self.retry_after.items() if k in active
            }
            self.rules = rules
            self.refreshed = time.monotonic()
        except Exception:
            # Keep existing rules during transient failures. The DB still
            # checks each rule's current version and owner before delivery.
            self.errors += 1

    async def refresh(self):
        while True:
            await self.refresh_once()
            await asyncio.sleep(5)

    async def evaluate(self, t):
        for r in self.rules:
            if (
                r["symbol"] != t["symbol"]
                or not r["enabled"]
                or (not r["recurring"] and r["version"] in self.pending)
            ):
                continue
            try:
                await self.evaluate_rule(r, t)
            except Exception:
                # A broker or notification failure must not starve other rules.
                self.errors += 1

    async def indicator_value(self, rule, start, price):
        symbol, interval = rule["symbol"], rule["frame"]
        key = (symbol, interval)
        window = self.cache.get(key)
        needed = required_bars(rule)
        if not window or window.start != start:
            if self.retry_after.get(key, 0) > time.monotonic():
                return None
            page = await self.feed.history_async(symbol, interval)
            bars = [b for b in page if b["time"] < start]
            bars.append({"time": start, "close": price})
            window = IndicatorHistory(start, bars, [len(bars)])
            self.cache[key] = window
            self.retry_after.pop(key, None)

        # Fetch additional pages only for rules that cannot run yet. Shorter
        # rules can continue even if an older page is temporarily unavailable.
        window.bars[-1]["close"] = price
        while len(window.bars) < needed:
            if (
                window.exhausted
                or len(window.depths) >= MAX_STUDY_PAGES
                or self.retry_after.get(key, 0) > time.monotonic()
            ):
                return None
            before = window.bars[0]["time"]
            older = await self.feed.history_async(symbol, interval, before)
            if not older:
                window.exhausted = True
                return None
            if older[-1]["time"] >= before:
                raise ValueError("indicator history cursor did not advance")
            window.bars[:0] = older
            window.depths.append(len(window.bars))
            self.retry_after.pop(key, None)

        # Loading a longer rule must not silently reseed a shorter EMA or RSI.
        depth = next(n for n in window.depths if n >= needed)
        return value(rule, window.bars[-depth:])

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
            start = bucket(t["stamp"] // 1000, f)
            try:
                x = await self.indicator_value(r, start, x)
            except Exception:
                self.retry_after[(s, f)] = time.monotonic() + 10
                raise
        if x is None:
            return
        previous = self.prev.get(v)
        # Above/below conditions may already be true on the first fresh tick.
        # Touch and explicit cross conditions always require two observations.
        first_match = previous is None and (
            (r["direction"] == "above" and x > r["level"])
            or (r["direction"] == "below" and x < r["level"])
        )
        if first_match or crossed(r["direction"], previous, x, r["level"]):
            note = f"{s} {r['source']} {r['direction']} {r['level']:.15g} · {x:.15g}"
            self.notifications.put_nowait(
                dict(rule_id=r["id"], ver=v, ts=t["stamp"], note=note)
            )
            if not r["recurring"]:
                self.pending.add(v)
                r["enabled"] = False
        self.prev[v] = x

    async def deliver(self, event):
        # Replay the same database key if the reply was lost after insertion.
        for delay in (0, 0.5, 2):
            if delay:
                await asyncio.sleep(delay)
            try:
                await self.rpc(event)
                self.pending.discard(event["ver"])
                # A refresh may have happened during delivery.
                for r in self.rules:
                    if r["version"] == event["ver"] and not r["recurring"]:
                        r["enabled"] = False
                self.delivered += 1
                self.delivery_failed = False
                return True
            except Exception:
                self.errors += 1
                self.delivery_failed = True
        return False

    async def send(self):
        while True:
            event = await self.notifications.get()
            # Preserve the same idempotency key through transient outages.
            # Keep one event in hand, so a full queue cannot discard it.
            while self.configured() and not await self.deliver(event):
                await asyncio.sleep(5)
            self.pending.discard(event["ver"])

    async def work(self):
        while True:
            t = await self.jobs.get()
            try:
                await self.evaluate(t)
            except Exception:
                self.errors += 1
