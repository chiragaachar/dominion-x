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


def test_first_threshold_and_refresh_during_pending_delivery(monkeypatch):
    f = market.Feed()
    f.enabled = True
    monkeypatch.setenv("EXN_DISTRIBUTION_APPROVED", "true")
    monkeypatch.setenv("ALERT_WORKER_SECRET", "isolated-test")
    rule = dict(
        id=1,
        version="v1",
        enabled=True,
        source="Price",
        frame="1m",
        direction="above",
        level=5,
        recurring=False,
        symbol="EURUSD",
        period=2,
    )
    deliveries = []

    async def rpc(args):
        if not args:
            return [rule.copy()]
        deliveries.append(args)

    worker = alerts.Alerts(f, rpc)

    async def run():
        assert worker.status() == "Connecting"
        await worker.refresh_once()
        assert worker.status() == "Monitoring"
        t = dict(symbol="EURUSD", stamp=1720000000000, price=6)
        await worker.evaluate(t)
        assert worker.notifications.qsize() == 1
        await worker.refresh_once()
        await worker.evaluate({**t, "price": 7})
        assert worker.notifications.qsize() == 1
        assert await worker.deliver(worker.notifications.get_nowait())
        assert not worker.pending and not worker.rules[0]["enabled"]
        assert worker.delivered == 1

    asyncio.run(run())
    assert len(deliveries) == 1


def test_background_worker_uses_fresh_feed_without_clients(monkeypatch):
    f = market.Feed()
    f.enabled = True
    f.mapping = {"XAUUSD": "Gold"}
    f.state = "Live"
    monkeypatch.setenv("EXN_DISTRIBUTION_APPROVED", "true")
    monkeypatch.setenv("ALERT_WORKER_SECRET", "isolated-test")
    rule = dict(
        id=1,
        version="v1",
        enabled=True,
        source="Price",
        frame="1m",
        direction="touch",
        level=10,
        recurring=False,
        symbol="XAUUSD",
        period=2,
    )
    posted = asyncio.Event()

    async def rpc(args):
        if not args:
            return [rule.copy()]
        assert args["rule_id"] == 1
        posted.set()

    worker = alerts.Alerts(f, rpc)
    monkeypatch.setattr(main, "alerts", worker)
    monkeypatch.setattr(main, "clients", set())
    f.send = main.broadcast

    async def run():
        await worker.refresh_once()
        tasks = [asyncio.create_task(worker.work()), asyncio.create_task(worker.send())]
        try:
            start = int(time.time() * 1000) - 100
            f.accept(dict(instrument="Gold", bid=9, timestamp=start))
            f.accept(dict(instrument="Gold", bid=11, timestamp=start + 1))
            await asyncio.wait_for(posted.wait(), 2)
            assert worker.delivered == 1
            assert not main.clients
        finally:
            for task in tasks:
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)

    asyncio.run(run())


@pytest.mark.parametrize("source", ["SMA", "EMA"])
def test_moving_average_alert_starts_at_its_period(source):
    bars = [{"close": v} for v in [3, 6, 9]]
    rule = {"period": 3, "source": source}
    assert alerts.value(rule, bars[:2]) is None
    assert alerts.value(rule, bars) == 6
    for other in ("RSI", "Momentum", "ROC"):
        assert alerts.value({**rule, "source": other}, bars) is None


def test_daily_alert_uses_older_pages_and_keeps_shorter_rules_stable():
    feed = market.Feed()
    worker = alerts.Alerts(feed, None)
    start = market.bucket(1798668000, "1d")
    day = 86400
    requests = []

    async def page(s, f, before=None):
        requests.append(before)
        newest = before or (start + day)
        # The latest 12 daily bars fit a 300-hour feed response.
        return [
            dict(time=newest - i * day, close=5 if before else 10)
            for i in range(12, 0, -1)
        ]

    feed.history_async = page
    rule = dict(
        id=1,
        version="long",
        enabled=True,
        source="SMA",
        frame="1d",
        symbol="BTCUSD",
        direction="crossOver",
        level=7,
        recurring=True,
        period=50,
    )
    worker.rules = [
        {
            **rule,
            "id": 2,
            "version": "short",
            "source": "EMA",
            "period": 5,
            "level": 99,
        },
        rule,
    ]

    async def run():
        tick = dict(symbol="BTCUSD", stamp=start * 1000, price=10)
        await worker.evaluate(tick)
        assert worker.prev["short"] == 10
        assert worker.prev["long"] == pytest.approx((12 * 10 + 38 * 5) / 50)
        assert requests == [None] + [start - n * day for n in (11, 23, 35, 47)]
        await worker.evaluate({**tick, "stamp": tick["stamp"] + 1, "price": 60})
        assert len(requests) == 5
        assert worker.prev["short"] == pytest.approx(10 + 50 / 3)
        assert worker.notifications.get_nowait()["ver"] == "long"
        assert worker.notifications.empty()
        assert worker.errors == 0

    asyncio.run(run())


@pytest.mark.parametrize("outcome", ["empty", "timeout", "short"])
def test_backfill_is_bounded_and_does_not_block_short_alerts(outcome):
    feed = market.Feed()
    worker = alerts.Alerts(feed, None)
    start = market.bucket(1798668000, "1d")
    calls = []

    async def page(s, f, before=None):
        calls.append(before)
        if before and outcome == "empty":
            return []
        if before and outcome == "timeout":
            raise TimeoutError()
        return [dict(time=(before or start) - 86400, close=8)]

    feed.history_async = page
    rule = dict(
        id=1,
        version="long",
        enabled=True,
        source="SMA",
        frame="1d",
        symbol="BTCUSD",
        direction="above",
        level=9,
        recurring=True,
        period=50,
    )
    worker.rules = [rule, {**rule, "id": 2, "version": "short", "period": 2}]

    async def run():
        tick = dict(symbol="BTCUSD", stamp=start * 1000, price=9)
        await worker.evaluate(tick)
        await worker.evaluate({**tick, "stamp": tick["stamp"] + 1, "price": 12})
        assert len(calls) == (6 if outcome == "short" else 2)
        assert worker.errors == (1 if outcome == "timeout" else 0)
        assert worker.prev == {"short": 10}
        assert worker.notifications.get_nowait()["ver"] == "short"
        assert worker.notifications.empty()

    asyncio.run(run())
