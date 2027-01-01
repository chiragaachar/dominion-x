from datetime import datetime

import pytest

from market import bucket, frame, resample


def at(value):
    return int(datetime.fromisoformat(value).timestamp())


@pytest.mark.parametrize(
    "now, h4, daily",
    [
        (
            "2026-12-31T16:17:00+00:00",
            "2026-12-31T14:00:00+00:00",
            "2026-12-30T22:00:00+00:00",
        ),
        (
            "2026-07-01T16:17:00+00:00",
            "2026-07-01T13:00:00+00:00",
            "2026-06-30T21:00:00+00:00",
        ),
        (
            "2026-03-08T22:00:00+00:00",
            "2026-03-08T21:00:00+00:00",
            "2026-03-08T21:00:00+00:00",
        ),
    ],
)
def test_ny_boundaries(now, h4, daily):
    assert bucket(at(now), "4h") == at(h4)
    assert bucket(at(now), "1d") == at(daily)


def test_hourly_sources_reaggregate_not_relabel():
    assert frame("4h") == ("H1", 4)
    assert frame("1d") == ("H1", 24)
    start = at("2026-12-31T14:00:00+00:00")
    rows = [
        dict(
            time=start + i * 3600,
            open=10 + i,
            high=20 + i,
            low=5 + i,
            close=12 + i,
            volume=2,
        )
        for i in range(8)
    ]
    assert resample(rows, "4h") == [
        dict(time=start, open=10, high=23, low=5, close=15, volume=8),
        dict(time=start + 14400, open=14, high=27, low=9, close=19, volume=8),
    ]


def test_pagination_excludes_partial_oldest():
    start = at("2026-12-31T14:00:00+00:00")
    rows = [
        dict(time=start + i * 3600, open=10, high=12, low=9, close=11)
        for i in range(1, 8)
    ]
    assert [b["time"] for b in resample(rows, "4h")] == [start + 14400]


@pytest.mark.parametrize(
    "preset", ["2h", "3h", "4h", "6h", "8h", "12h", "1d", "2d", "3d"]
)
def test_custom_intervals_share_source_and_session(preset):
    hours = int(preset[:-1]) * (24 if preset.endswith("d") else 1)
    for alias in (f"{hours * 60}m", f"{hours}h"):
        assert frame(alias) == frame(preset) == ("H1", hours)
        for t in ("2026-12-31T16:17Z", "2026-07-01T16:17Z", "2026-11-01T21:10Z"):
            assert bucket(at(t), alias) == bucket(at(t), preset)
