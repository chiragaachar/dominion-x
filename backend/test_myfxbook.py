import pytest

from providers import _parse_feed


def test_rss():
    body = b"""<rss><channel><item><title>USD CPI</title>
    <pubDate>Fri, 01 Jan 2027 03:00:00 GMT</pubDate>
    <description>Impact: High Previous: 3.2%</description>
    </item></channel></rss>"""
    assert _parse_feed(body, "news") == [dict(
        title="USD CPI", at="2027-01-01T03:00:00+00:00",
        source="Myfxbook", symbol=""
    )]
    with pytest.raises(ValueError):
        _parse_feed(body, "calendar")
    event = body.replace(b"</item>", b"<eventDate>2027-01-01T16:30:00+05:30</eventDate></item>")
    result = _parse_feed(event, "calendar")[0]
    assert result["at"] == "2027-01-01T11:00:00+00:00"
    assert result["impact"] == 3
    assert result["previous"] == "3.2%"
    for invalid in [b"<!DOCTYPE rss><rss/>", b"<html/>", b"x"*2000001]:
        with pytest.raises(ValueError):
            _parse_feed(invalid, "news")
