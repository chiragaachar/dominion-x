import asyncio
from datetime import datetime
from urllib.parse import parse_qs, urlsplit

import pytest

import market


def at(value):
    return int(datetime.fromisoformat(value).timestamp())


@pytest.mark.parametrize("cap", [300, 1000])
@pytest.mark.parametrize("boundary", ["2026-03-08T21:00Z", "2026-11-01T22:00Z"])
def test_previous_close_and_screener_use_completed_ny_days(monkeypatch, cap, boundary):
    feed = market.Feed()
    symbol = "BTCUSD"
    feed.enabled = True
    feed.account = "1"
    feed.mapping = {symbol: symbol}
    feed.cap = cap
    start = at(boundary)
    clock = [start - 1]
    requests = []
    monkeypatch.setattr(market.time, "time", lambda: clock[0])

    def rest(path):
        query = parse_qs(urlsplit(path).query)
        assert query["timeframe"] == ["H1"]
        end = at(query["from"][0]) // 3600 * 3600
        count = -int(query["count"][0])
        assert 0 < count <= cap
        requests.append(end)
        return {
            "candles": [
                dict(time=hour, open=i, high=i, low=i, close=i)
                for hour in range(end - (count - 1) * 3600, end + 1, 3600)
                for i in [5000 + (hour - start) // 3600]
            ]
        }

    monkeypatch.setattr(feed, "rest", rest)

    async def run():
        await feed.refresh_daily(symbol)
        previous = market.bucket(start - 1, "1d")
        previous_close = 4999 - (start - previous) // 3600
        assert feed.daily_snapshot()[0][symbol] == previous_close
        requests.clear()
        clock[0] = start
        assert feed.daily_snapshot() == ({}, {})
        await feed.refresh_daily(symbol)
        assert feed.daily[symbol] == 4999
        assert requests[0] == start - 3600
        assert requests == sorted(set(requests), reverse=True)
        assert 2 <= len(requests) <= 6
        metrics = feed.screen[symbol].copy()
        assert metrics["day"] == previous
        closes = [4999] + [previous_close - i * 24 for i in range(49)]
        assert metrics["trend"] == pytest.approx(
            sum(closes[:20]) / 20 - sum(closes) / 50
        )
        assert metrics["rsi"] == 100
        requests.clear()
        clock[0] += 4 * 3600  # Crossing midnight UTC is still the same session.
        await feed.refresh_daily(symbol)
        assert requests == []
        await feed.history_async(symbol, "1d")
        assert feed.screen[symbol] == metrics
        assert feed.daily[symbol] == 4999

    asyncio.run(run())


def test_daily_refresh_retries_empty_page_and_preserves_short_history(monkeypatch):
    feed = market.Feed()
    symbol = "XAUUSD247"
    boundary = at("2026-12-30T22:00Z")
    monkeypatch.setattr(market.time, "time", lambda: boundary + 1)
    latest = dict(time=boundary - 86400, open=9, high=10, low=9, close=10)
    calls = []

    async def page(s, f, before):
        calls.append((s, f, before))
        return [latest] if len(calls) == 2 else []

    feed.history_async = page

    async def run():
        await feed.refresh_daily(symbol)
        assert symbol not in feed.daily
        await feed.refresh_daily(symbol)
        assert feed.daily[symbol] == 10
        assert set(feed.screen[symbol]) == {"day", "session"}
        assert calls == [
            (symbol, "1d", t) for t in [boundary, boundary, latest["time"]]
        ]

    asyncio.run(run())
