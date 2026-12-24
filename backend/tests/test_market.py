import json
import time

import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from fastapi import HTTPException
from fastapi.testclient import TestClient

import alerts
import lab
import main
import market


@pytest.mark.parametrize(
    "s",
    [
        "http://api.exness.com",
        "https://badexness.com",
        "https://api.exness.com@evil.com",
        "https://api.exness.com/path",
    ],
)
def test_host(s):
    with pytest.raises(ValueError):
        lab.origin(s)


def test_sign():
    k = Ed25519PrivateKey.generate()
    txt = k.private_bytes_raw().hex() + k.public_key().public_bytes_raw().hex()
    h = lab.headers("test", lab.signing_key(txt), "/example?count=-1", 1000)
    import base64

    b = lambda v: base64.urlsafe_b64decode(v + "===")
    data = b(h["EXN-DATA"])
    k.public_key().verify(b(h["EXN-SIGN"]), data)
    assert json.loads(data)["path"] == "/example?count=-1"


def test_account_mapping():
    assert len(market.SYMBOLS) == 12
    assert market.resolve(
        ["EURUSDm", "FOO", "BTCUSDx", "BTCUSDm", "XAUUSD", "XAUUSDc"]
    ) == {"EURUSD": "EURUSDm", "XAUUSD": "XAUUSD"}


def test_gold_247_is_not_a_regular_gold_suffix():
    assert market.resolve(["XAUUSD247"]) == {"XAUUSD247": "XAUUSD247"}
    assert market.resolve(["XAUUSDm", "XAUUSD247m"]) == {
        "XAUUSD": "XAUUSDm", "XAUUSD247": "XAUUSD247m"
    }
    assert market.resolve(["XAUUSD247m", "XAUUSD247c", "XAUUSD"]) == {
        "XAUUSD": "XAUUSD"
    }
    assert market.resolve(["XAUUSD247", "XAUUSD247m", "XAUUSDm"]) == {
        "XAUUSD": "XAUUSDm", "XAUUSD247": "XAUUSD247"
    }
    assert market.resolve(["XAUUSDm", "XAUUSDm"]) == {"XAUUSD": "XAUUSDm"}


def test_gold_247_ticks_and_market_state_are_isolated():
    f = market.Feed()
    f.mapping = market.resolve(["XAUUSDm", "XAUUSD247m"])
    f.state = "Live"
    f.closed.add("XAUUSD")
    now = int(time.time() * 1000)
    f.accept(dict(instrument="XAUUSD247m", bid="2501.01", ask="2501.02", timestamp=now))
    assert f.prices["XAUUSD247"]["price"] == 2501.01
    assert "XAUUSD" not in f.prices
    assert f.status("XAUUSD") == "Market closed"
    assert f.status("XAUUSD247") == "Live"


def test_seconds():
    assert market.frame("45s") == ("S15", 3)
    assert market.frame("10s") == ("S5", 2)
    assert market.frame("20m") == ("M10", 2)
    assert market.frame("3M") == ("MN", 3)
    assert market.bucket(1709251200, "3M") == 1704067200
    assert market.bucket(1704067200, "1w") == 1704067200
    for f in "0m -1s 4x 9999M".split():
        with pytest.raises(ValueError):
            market.frame(f)


def test_aggregate():
    bars = [
        dict(time=i * 5, open=i + 1, high=i + 3, low=1, close=i + 2, volume=1)
        for i in range(4)
    ]
    out = market.aggregate([*bars[::-1], bars[1]], "10s")
    assert out[0] == dict(time=0, open=1, high=4, low=1, close=3, volume=2)
    assert len(out) == 2


def test_stale_duplicate():
    f = market.Feed()
    s = "XAUUSD"
    f.mapping = {s: s}
    f.state = "Live"
    now = int(time.time() * 1000)
    e = dict(instrument=s, bid="10.125", timestamp=now)
    sent = []
    f.send = sent.append
    f.accept(e)
    f.accept(e)
    f.accept({**e, "timestamp": now - 1, "bid": 99})
    assert (
        len(sent) == 1
        and f.status(s) == "Live"
        and f.status(s, now / 1000 + 30) == "Stale data"
    )
    f.closed.add(s)
    assert f.status(s) == "Market closed"
    f.accept({**e, "timestamp": now + 1})
    assert f.status(s) == "Live"


def test_alert():
    assert alerts.crossed("above", 3, 5, 4) and not alerts.crossed("below", 3, 5, 4)
    assert alerts.crossed("touch", 3, 4, 4) and not alerts.crossed("touch", 4, 4, 4)
    assert (
        alerts.value({"period": 5, "source": "RSI"}, [{"close": i} for i in range(10)])
        == 100
    )


def test_gate(monkeypatch):
    monkeypatch.setattr(main, "origins", ["https://example.org"])
    client = TestClient(main.app)
    assert client.get("/healthz").status_code == 200
    assert client.get("/history?symbol=XAUUSD&interval=1m").status_code == 401
    with pytest.raises(Exception) as e:
        with client.websocket_connect("/stream") as socket:
            socket.receive_json()
    assert e.value.code == 4403

    async def member(token):
        if token != "test":
            raise HTTPException(403)
        return {"id": "1", "role": "member"}

    monkeypatch.setattr(main, "verify", member)
    assert (
        client.get(
            "/admin/health", headers={"Authorization": "Bearer test"}
        ).status_code
        == 403
    )
    monkeypatch.setenv("EXN_DISTRIBUTION_APPROVED", "true")
    with client.websocket_connect(
        "/stream", headers={"Origin": "https://example.org"}
    ) as socket:
        socket.send_text("test")
        snap = socket.receive_json()
        assert not snap["quotes"] and len(snap["states"]) == len(market.SYMBOLS)
        monkeypatch.setattr(main.time, "monotonic", time.monotonic)


@pytest.mark.parametrize("symbol", ["EURUSD", "XAUUSD", "XAUUSD247"])
def test_history(monkeypatch, symbol):
    f = market.Feed()
    f.enabled = True
    f.mapping = market.resolve([symbol + "m"])
    f.cap = 100
    f.account = "1"

    def response(p):
        assert (
            "timeframe=S5" in p and "price_type=bid" in p and f"instrument={symbol}m&" in p
        )
        return {
            "candles": [
                dict(time="2024-01-01T00:00:00Z", open=1, high=4, low=1, close=2),
                dict(time="2024-01-01T00:00:05Z", open=2, high=5, low=1, close=4),
            ]
        }

    f.rest = response
    assert f.history(symbol, "10s")[0]["high"] == 5


def test_stream_protocol_no_leak(monkeypatch, capsys):
    f = market.Feed()
    f.host = "https://api.exness.com"
    f.api = "fake-key"
    f.account = "123456789"
    f.key = Ed25519PrivateKey.generate()
    f.mapping = {"XAUUSD": "XAUUSDm"}

    class Fake:
        def send(self, text):
            event = json.loads(text)["subscribe"]
            assert event["instruments"] == ["XAUUSDm"]

        def settimeout(self, t):
            pass

        def recv_data(self, control_frame):
            f.stop.set()
            return 1, json.dumps(
                {
                    "payload": {
                        "tick": {
                            "timestamp": int(time.time() * 1000),
                            "instrument": "XAUUSDm",
                            "bid": "100.1",
                        }
                    }
                }
            )

        def close(self, timeout):
            pass

    def connect(target, **kwargs):
        assert target.startswith("wss://api.exness.com/v1/server-events/accounts/")
        assert kwargs["redirect_limit"] == 0 and kwargs["header"]["EXN-SIGN"]
        return Fake()

    monkeypatch.setattr(market.websocket, "create_connection", connect)
    f.stream()
    assert "XAUUSD" in f.received
    out = capsys.readouterr().out
    assert "fresh_tick" in out and all(
        x not in out for x in ("fake-key", "123456789", "100.1")
    )


def test_history_limits():
    f = market.Feed()
    f.limits = {"global_account_rate": {"limit": 1, "window_seconds": 60}}
    f.requests.append((time.monotonic(), "/test"))
    with pytest.raises(market.Limited):
        f.rest("/test")


def test_reconnect(monkeypatch):
    f = market.Feed()
    f.enabled = True
    calls = []

    def handshake():
        calls.append(True)
        if len(calls) == 1:
            raise ConnectionError()
        f.stop.set()

    monkeypatch.setattr(f, "discover", lambda: None)
    monkeypatch.setattr(f, "stream", handshake)
    monkeypatch.setattr(f.stop, "wait", lambda timeout: None)
    f.run()
    assert f.reconnects == 1 and len(calls) == 2


def test_revoked_socket(monkeypatch):
    from starlette.websockets import WebSocketDisconnect

    monkeypatch.setattr(main, "origins", ["https://example.org"])
    monkeypatch.setenv("EXN_DISTRIBUTION_APPROVED", "true")
    calls = []

    async def fake(token):
        calls.append(1)
        if len(calls) > 1:
            raise HTTPException(403)
        return {"id": "test", "role": "member"}

    monkeypatch.setattr(main, "verify", fake)
    with TestClient(main.app).websocket_connect(
        "/stream", headers={"Origin": "https://example.org"}
    ) as socket:
        socket.send_text("test")
        with pytest.raises(WebSocketDisconnect) as err:
            for _ in range(6):
                socket.receive_json()
        assert err.value.code == 4403


def test_vendor_contract(monkeypatch):
    import asyncio
    from datetime import date

    import httpx

    import providers

    monkeypatch.setenv("TE_KEY", "fixture")
    monkeypatch.setenv("FMP_KEY", "fixture")
    monkeypatch.setenv("TE_DISTRIBUTION_APPROVED", "true")
    monkeypatch.setenv("FMP_DISTRIBUTION_APPROVED", "true")

    def mock(req):
        if req.url.host == "api.tradingeconomics.com":
            return httpx.Response(
                200,
                json=[
                    dict(
                        Date="2024-01-01T12:00:00",
                        Event="Test",
                        Country="United States",
                        Importance=2,
                    )
                ],
            )
        return httpx.Response(
            200,
            json=[
                dict(
                    url="https://example.invalid/a",
                    title="Test",
                    publishedDate="2024-01-01 12:00:00",
                    symbol="XAUUSD",
                ),
                dict(url="javascript:alert(1)"),
            ],
        )

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(mock)) as h:
            a = await providers.load(h, "calendar", date(2024, 1, 1))
            b = await providers.load(h, "news", date(2024, 1, 1))
            assert (
                a[0]["currency"] == "USD"
                and len(b) == 1
                and b[0]["at"].startswith("2024-01-01T17")
            )

    asyncio.run(run())


@pytest.mark.parametrize("symbol", market.SYMBOLS)
def test_two_sided_quote_integrity(symbol):
    f = market.Feed()
    f.mapping = {symbol: symbol}
    f.state = "Live"
    sent = []
    f.send = sent.append
    now = int(time.time() * 1000)
    e = dict(instrument=symbol, bid="12.01", ask="12.015", timestamp=now)
    f.accept(e)
    f.accept(e)
    f.accept({**e, "ask": "12.016"})
    f.accept({**e, "timestamp": now - 1})
    assert len(sent) == 2 and sent[-1]["digits"] == 3
    assert sent[-1]["ask"] == 12.016 and sent[-1]["bar"]["close"] == 12.01
    for i, invalid in enumerate([None, True, "?", 10, "nan", "inf"]):
        f.accept({**e, "timestamp": now + 1 + i, "ask": invalid})
        assert "ask" not in sent[-1] and sent[-1]["price"] == 12.01


@pytest.mark.parametrize("symbol", market.SYMBOLS)
def test_fresh_progress_is_bounded_and_does_not_report_prices(symbol, monkeypatch, capsys):
    f = market.Feed()
    f.mapping = {symbol: symbol + "m"}
    f.state = "Live"
    start = 1798060000000
    clock = [start]
    monkeypatch.setattr(market.time, "time", lambda: clock[0] / 1000)
    event = dict(instrument=symbol + "m", bid="121.455", timestamp=start)
    f.accept({**event, "bid": True})
    assert not f.received
    f.accept(event)
    f.accept({**event, "ask": "121.965"})
    f.accept({**event, "timestamp": start + 60000})
    first = capsys.readouterr().out
    assert "two_sided" in first and "tick_progress" not in first
    f.last_disconnect = start + 15000
    for t in [59000, 60000, 60100, 60200]:
        clock[0] = start + t
        f.accept({**event, "timestamp": clock[0], "ask": "121.965"})
    second = capsys.readouterr().out
    assert second.count("tick_progress_60s") == 1
    assert second.count("fresh_after_reconnect") == 1
    assert "two_sided" not in second
    assert all(x not in first + second for x in ["121.455", "121.965", symbol + "m"])
