import asyncio
import threading
import time

import pytest

import alerts
import main
import market


def test_join_history_until_completion():
    f = market.Feed()
    entered = threading.Event()
    resume = threading.Event()
    calls = []

    def read(*key):
        calls.append(key)
        entered.set()
        assert resume.wait(3)
        if key[1] == "5m":
            raise market.Limited()
        return [dict(time=1)]

    f.history = read

    async def run():
        args = ("XAUUSD", "1m", 10000)
        first = asyncio.create_task(f.history_async(*args))
        assert await asyncio.to_thread(entered.wait, 3)
        second = asyncio.create_task(f.history_async(*args))
        await asyncio.sleep(0)
        first.cancel()
        with pytest.raises(asyncio.CancelledError):
            await first
        resume.set()
        assert await second == [dict(time=1)]
        assert calls == [args] and not f.inflight
        await f.history_async(*args)
        assert len(calls) == 2
        for _ in range(2):
            with pytest.raises(market.Limited):
                await f.history_async("XAUUSD", "5m")
        assert len(calls) == 4 and not f.inflight

    asyncio.run(run())


def test_second_snapshot_does_not_change_after_delivery():
    f = market.Feed()
    s = "XAUUSD"
    f.mapping = {s: s}
    f.state = "Live"
    sent = []
    f.send = sent.append
    start = (int(time.time()) - 2) * 1000
    for offset, price in [(1, 10), (20, 15), (900, 9), (1100, 11)]:
        f.accept(dict(instrument=s, bid=price, timestamp=start + offset))
    assert sent[0]["bar"]["high"] == 10
    assert sent[2]["bar"] == dict(time=start // 1000, open=10, high=15, low=9, close=9)
    assert f.prices[s] == sent[3] and f.prices[s]["bar"]["open"] == 11


def test_overflow_requests_resync_for_slow_client_only(monkeypatch):
    slow, fast = asyncio.Queue(1), asyncio.Queue(2)
    monkeypatch.setattr(main, "clients", {slow, fast})
    main.broadcast({"price": 1})
    main.broadcast({"price": 2})
    assert slow.get_nowait() is None
    assert [fast.get_nowait()["price"] for _ in range(2)] == [1, 2]


def test_alert_failures_are_isolated_and_throttled():
    calls, posted, attempts = [], [], []
    f = market.Feed()

    async def history(*args):
        calls.append(args)
        raise market.Limited()

    async def rpc(args):
        attempts.append(args)
        if args["rule_id"] == 2 and len(attempts) == 1:
            raise ConnectionError()
        posted.append(args)

    f.history_async = history
    worker = alerts.Alerts(f, rpc)
    worker.rules = [
        dict(
            id=i,
            version=str(i),
            enabled=True,
            source=source,
            frame="1m",
            direction="above",
            level=5,
            recurring=False,
            symbol="EURUSD",
            period=2,
        )
        for i, source in enumerate(["SMA", "EMA", "Price", "Price"])
    ]

    async def run():
        for price in [4, 6, 7]:
            await worker.evaluate(
                dict(symbol="EURUSD", stamp=1720000000000, price=price)
            )

        while not worker.notifications.empty():
            await worker.deliver(worker.notifications.get_nowait())

    asyncio.run(run())
    assert attempts[0] == attempts[1]
    assert len(calls) == 1
    assert [x["rule_id"] for x in posted] == [2, 3]
    assert worker.errors == 2 and not worker.rules[3]["enabled"]


def test_admin_health_distinguishes_live_stale_and_closed(monkeypatch):
    f = market.Feed()
    f.mapping = {s: s for s in market.SYMBOLS}
    f.state = "Live"
    now = int(time.time() * 1000)
    f.historical.add("EURUSD")
    f.closed.add("XAUUSD")
    f.prices["EURUSD"] = dict(stamp=now, price=1.2)
    f.prices["XAGUSD"] = dict(stamp=now - 60000, price=33.1)
    f.received.update(f.prices)
    monkeypatch.setattr(main, "feed", f)
    monkeypatch.delenv("EXN_DISTRIBUTION_APPROVED", raising=False)
    result = asyncio.run(main.metrics({"role": "admin"}))
    assert result["distribution"] is False
    assert (result["freshCount"], result["liveCount"]) == (1, 2)
    assert result["states"]["XAUUSD"] == "Market closed"
    assert result["states"]["XAGUSD"] == "Stale data"
    assert result["historySymbols"] == ["EURUSD"]
    assert "price" not in str(result)
    with pytest.raises(main.HTTPException) as err:
        asyncio.run(main.metrics({"role": "member"}))
    assert err.value.status_code == 403
