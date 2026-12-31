import io
import json
import time
import urllib.error

import pytest

import market
from history_check import FRAMES


def error(code=1001, description="Invalid signature timestamp", http=401):
    return urllib.error.HTTPError(
        "https://api.exness.com",
        http,
        "",
        {},
        io.BytesIO(json.dumps({"code": code, "description": description}).encode()),
    )


def feed():
    f = market.Feed()
    f.api = "fixture"
    f.key = None
    f.account = "1"
    f.host = "https://api.exness.com"
    f.enabled = True
    f.mapping = {s: s for s in market.SYMBOLS}
    f.cap = 1000
    return f


def test_timestamp_retry_counts_both_requests(monkeypatch):
    f = feed()
    calls = []

    def get(host, path, api, key, *, clock_offset_ms):
        calls.append((host, path, clock_offset_ms))
        if len(calls) == 1:
            exc = error()
            exc.exness_clock_offset_ms = 3200
            raise exc
        return {"candles": []}, 0

    monkeypatch.setattr(market, "get", get)
    assert f.rest("/candles") == {"candles": []}
    assert [c[2] for c in calls] == [0, 3200]
    assert len(f.requests) == 2
    f.rest("/candles")
    assert calls[-1][2] == 3200


@pytest.mark.parametrize(
    "code,description",
    [(1000, "Invalid key"), (1002, "Permission denied"), (1001, "Invalid signature")],
)
def test_other_auth_errors_not_retried(monkeypatch, code, description):
    f = feed()

    def get(*args, **kwargs):
        raise error(code, description)

    monkeypatch.setattr(market, "get", get)
    with pytest.raises(urllib.error.HTTPError):
        f.rest("/candles")
    assert len(f.requests) == 1


def test_local_rate_limit_keeps_clock_hint(monkeypatch):
    f = feed()
    f.limits = {"global_account_rate": {"limit": 1, "window_seconds": 1}}
    calls = []

    def get(*args, clock_offset_ms, **kwargs):
        calls.append(clock_offset_ms)
        if len(calls) == 1:
            exc = error()
            exc.exness_clock_offset_ms = -5000
            raise exc
        return {"candles": []}, 0

    monkeypatch.setattr(market, "get", get)
    with pytest.raises(market.Limited):
        f.rest("/candles")
    # Explicitly advance the local rate reservation in this isolated fixture.
    f.requests[0] = (time.monotonic() - 2, "/candles")
    f.rest("/candles")
    assert calls == [0, -5000]


def test_failed_recovery_does_not_loop(monkeypatch):
    f = feed()

    def get(*args, **kwargs):
        raise error()

    monkeypatch.setattr(market, "get", get)
    with pytest.raises(urllib.error.HTTPError):
        f.rest("/candles")
    with pytest.raises(urllib.error.HTTPError):
        f.rest("/candles")
    assert len(f.requests) == 3
    assert not f.rest_clocks


@pytest.mark.parametrize("symbol", market.SYMBOLS)
@pytest.mark.parametrize("interval", FRAMES)
def test_history_pages_matrix(symbol, interval):
    # Synthetic fixtures exercise routing/aggregation only; never serve these
    # values in production or claim they are a live Exness verification.
    f = feed()
    src, factor = market.frame(interval)
    step = next((k for k, v in market.SOURCES.items() if v == src), 86400)
    if src == "MN":
        step = 2678400
    from datetime import UTC, datetime
    from urllib.parse import parse_qs, urlsplit

    def rest(path):
        args = parse_qs(urlsplit(path).query)
        assert args["instrument"] == [symbol]
        assert args["timeframe"] == [src]
        assert args["price_type"] == ["bid"]
        end = int(datetime.fromisoformat(args["from"][0]).timestamp())
        start = end // step * step
        return {
            "candles": [
                dict(
                    time=datetime.fromtimestamp(start - i * step, UTC).isoformat(),
                    open=10,
                    high=12,
                    low=9,
                    close=11,
                )
                for i in range(max(40, factor * 16))
            ]
        }

    f.rest = rest
    latest = f.history(symbol, interval)
    assert latest
    older = f.history(symbol, interval, latest[0]["time"])
    assert older
    times = [b["time"] for b in older + latest]
    assert times == sorted(set(times))
    assert all(b["low"] <= b["open"] <= b["high"] for b in older + latest)


def test_transport_signs_exact_request_and_bounds_clock_hint(monkeypatch):
    import base64
    from email.utils import formatdate

    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

    import lab

    key = Ed25519PrivateKey.generate()
    now = 1798704000
    monkeypatch.setattr(lab.time, "time_ns", lambda: now * 10**9)

    class Opener:
        def open(self, req, timeout):
            h = {k.lower(): v for k, v in req.header_items()}
            raw = base64.urlsafe_b64decode(h["exn-data"] + "===")
            key.public_key().verify(
                base64.urlsafe_b64decode(h["exn-sign"] + "==="), raw
            )
            payload = json.loads(raw)
            assert payload["timestamp"] == int(h["exn-timestamp"]) == now * 1000
            assert payload["path"] == req.selector == "/candles?from=12%3A34&count=-10"
            exc = error()
            exc.headers = {"Date": formatdate(now + 4, usegmt=True)}
            raise exc

    monkeypatch.setattr(lab.urllib.request, "build_opener", lambda *_: Opener())
    with pytest.raises(urllib.error.HTTPError) as caught:
        lab.get(
            "https://api.exness.com", "/candles?from=12%3A34&count=-10", "fixture", key
        )
    assert 3500 <= caught.value.exness_clock_offset_ms <= 4500
