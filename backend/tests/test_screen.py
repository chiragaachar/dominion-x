import pytest

from screen import screen_daily


def series(n):
    return [{"time": i * 86400, "open": 10 + i, "close": 11 + i,
             "low": 9 + i, "high": 12 + i} for i in range(n)]


def test_daily_metrics_ignore_future_and_insufficient_bars():
    assert screen_daily([], 0) == {}
    assert set(screen_daily(series(100), 3 * 86400)) == {"day", "session"}
    row = screen_daily(series(80), 60 * 86400)
    assert row == screen_daily(series(60), 60 * 86400)
    assert row["day"] == 59 * 86400
    assert row["sma"] == 60.5 and row["atr"] == 3 and row["rsi"] == 100
    assert row["macd"] == pytest.approx(7)
    assert row["trend"] == 15 and row["vol"] > 0
    assert row["session"] == pytest.approx(100 / 69)


def test_flat_screen_is_neutral():
    rows = [dict(x, open=8, low=8, high=8, close=8) for x in series(80)]
    v = screen_daily(rows, 80 * 86400)
    assert v["rsi"] == 50
    for key in ["macd", "trend", "vol", "atr", "session"]:
        assert v[key] == 0
