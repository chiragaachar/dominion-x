"""Read-only release verification. Emit counts and enum codes only."""

import asyncio
import json

from market import SYMBOLS, Limited, frame, resample

FRAMES = (
    "1s 5s 10s 15s 30s 45s 1m 2m 3m 4m 5m 10m 15m 20m 30m 45m "
    "1h 2h 3h 4h 6h 8h 12h 1d 2d 3d 1w 2w 1M 3M 6M 12M"
).split()


def groups():
    by_source = {}
    for f in FRAMES:
        by_source.setdefault(frame(f)[0], []).append(f)
    return sorted(by_source.values(), key=lambda group: "1m" not in group)


async def verify(feed):
    if not feed.enabled:
        return
    for _ in range(90):
        if feed.mapping:
            break
        await asyncio.sleep(1)
    if not feed.mapping:
        feed.event("history_no_mapping")
        return
    # One authorized request per native timeframe. The same aggregation
    # function serves both the endpoint and every derived chart interval.
    for intervals in groups():
        largest = max(intervals, key=lambda f: frame(f)[1])
        for symbol in sorted(SYMBOLS, key=lambda s: s != "BTCUSD"):
            if feed.stop.is_set() or feed.state == "Rate limited":
                return
            await asyncio.sleep(1.1)
            result = {}
            try:
                rows = await asyncio.to_thread(feed.source_history, symbol, largest)
                for f in intervals:
                    bars = resample(rows, f)
                    result[f] = len(bars)
            except Limited:
                if feed.state == "Rate limited":
                    return
                await asyncio.sleep(10)
            except Exception:
                pass  # source_history already emitted a sanitized event
            print(
                json.dumps(
                    {
                        "component": "history_check",
                        "symbol": symbol,
                        "intervals": intervals,
                        "counts": result,
                    }
                ),
                flush=True,
            )


async def verify_pages(feed):
    """Verify the same asynchronous service path used by GET /history."""
    if not feed.enabled:
        return
    for _ in range(90):
        if feed.mapping:
            break
        await asyncio.sleep(1)
    # Allow discovery, initial conditions and the first daily refresh to settle.
    await asyncio.sleep(12)
    for symbol in SYMBOLS:
        if feed.stop.is_set() or not feed.mapping or feed.state == "Rate limited":
            return
        latest, older = [], []
        ok = False
        reason = "empty"
        for attempt in range(2):
            try:
                await asyncio.sleep(2 if attempt == 0 else 15)
                latest = await feed.history_async(symbol, "1m")
                if latest:
                    await asyncio.sleep(2)
                    older = await feed.history_async(symbol, "1m", latest[0]["time"])
                    times = [bar["time"] for bar in older + latest]
                    ok = bool(older) and times == sorted(set(times))
                    if ok:
                        reason = "ok"
                        break
            except Limited:
                reason = "limited"
                if feed.state == "Rate limited":
                    break
            except Exception:
                reason = "error"
                break
        print(
            json.dumps(
                {
                    "component": "history_pages",
                    "symbol": symbol,
                    "latest": len(latest),
                    "older": len(older),
                    "ordered": ok,
                    "outcome": reason,
                    "attempts": attempt + 1,
                }
            ),
            flush=True,
        )
