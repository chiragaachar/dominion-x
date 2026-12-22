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
    assert len(market.SYMBOLS) == 11
    assert market.resolve(
        ["EURUSDm", "FOO", "BTCUSDx", "BTCUSDm", "XAUUSD", "XAUUSDc"]
    ) == {"EURUSD": "EURUSDm", "XAUUSD": "XAUUSD"}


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
        assert not snap["quotes"] and len(snap["states"]) == 11
        monkeypatch.setattr(main.time, "monotonic", time.monotonic)


def test_history(monkeypatch):
    f = market.Feed()
    f.enabled = True
    f.mapping = {"EURUSD": "EURUSDm"}
    f.cap = 100
    f.account = "1"

    def response(p):
        assert (
            "timeframe=S5" in p and "price_type=bid" in p and "instrument=EURUSDm" in p
        )
        return {
            "candles": [
                dict(time="2024-01-01T00:00:00Z", open=1, high=4, low=1, close=2),
                dict(time="2024-01-01T00:00:05Z", open=2, high=5, low=1, close=4),
            ]
        }

    f.rest = response
    assert f.history("EURUSD", "10s")[0]["high"] == 5
