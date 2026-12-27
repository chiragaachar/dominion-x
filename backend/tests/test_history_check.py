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
