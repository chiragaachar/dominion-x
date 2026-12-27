from io import BytesIO
from urllib.error import HTTPError

import pytest

import market
from history_check import FRAMES, groups


@pytest.mark.parametrize("symbol", market.SYMBOLS)
@pytest.mark.parametrize("interval", FRAMES)
def test_matrix(monkeypatch, symbol, interval):
    feed = market.Feed()
    feed.enabled = True
    feed.account = "1"
    feed.cap = 300
    feed.mapping = {symbol: symbol}

    def rest(path):
        assert f"instrument={symbol}&" in path
        assert "timeframe=" + market.frame(interval)[0] + "&" in path
        return {
            "candles": [
                dict(time=t, open=2, high=3, low=1, close=2)
                for t in (1704067200, 1767225600)
            ]
        }

    monkeypatch.setattr(feed, "rest", rest)
    assert feed.history(symbol, interval)[-1]["high"] == 3
    assert sum(interval in group for group in groups()) == 1


def test_redaction():
    exc = HTTPError(
        "private", 403, "secret", {}, BytesIO(b'{"detail":"permission denied private"}')
    )
    assert market.history_error(exc) == "http_403_permission_denied"


def test_stale_history_route_recovers_without_socket_change(monkeypatch):
    feed = market.Feed()
    feed.enabled = True
    feed.account = "1"
    feed.cap = 320
    feed.mapping = {"BTCUSD": "BTCUSD"}
    feed.host = "https://first.exness.com"
    calls = []

    def rest(path, host=None):
        if "access-point" in path:
            calls.append(host)
            return {"access_point": "https://second.exness.com"}
        if host != "https://second.exness.com":
            raise HTTPError("private", 503, "unavailable", {}, BytesIO(b""))
        return {"candles": [dict(time=1704067200, open=2, high=3, low=1, close=2)]}

    monkeypatch.setattr(feed, "rest", rest)
    for _ in range(2):
        with pytest.raises(HTTPError):
            feed.history("BTCUSD", "1m")
        feed.refresh_history_route()
    assert len(calls) == 1
    assert feed.history("BTCUSD", "1m")
    assert feed.host == "https://first.exness.com"
    feed.history_failures = 3
    feed.refresh_history_route()
    assert len(calls) == 1


def test_route_refresh_rejects_untrusted_host(monkeypatch):
    feed = market.Feed()
    feed.enabled = True
    feed.account = "1"
    feed.history_failures = 2
    monkeypatch.setattr(
        feed, "rest", lambda *a: {"access_point": "https://external.invalid"}
    )
    feed.refresh_history_route()
    assert feed.history_host is None


def test_local_wait_is_shared_and_denials_are_not_retried(monkeypatch):
    import asyncio

    feed = market.Feed()
    calls = []

    def history(*key):
        calls.append(key)
        if len(calls) == 1:
            raise market.Limited(0.001)
        if len(calls) > 2:
            raise market.Limited()
        return [1]

    monkeypatch.setattr(feed, "history", history)

    async def test():
        assert await asyncio.gather(
            *(feed.history_async("BTCUSD", "1m") for _ in range(3))
        ) == [[1], [1], [1]]
        assert len(calls) == 2
        with pytest.raises(market.Limited):
            await feed.history_async("BTCUSD", "1m")
        assert len(calls) == 3
        assert not feed.inflight

    asyncio.run(test())
