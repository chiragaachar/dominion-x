"""Server-only vendor adapters. A subscription alone does not grant redistribution."""

import asyncio
import re
from email.utils import parsedate_to_datetime
from html import unescape
from time import monotonic
from xml.etree import ElementTree

import datetime as dt
import os
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from market import approved


def utc(v, zone):
    t = dt.datetime.fromisoformat(v)
    return (
        (t if t.tzinfo else t.replace(tzinfo=ZoneInfo(zone)))
        .astimezone(dt.UTC)
        .isoformat()
    )



# Only enable after confirming member display and short-lived caching rights.
_FEEDS = {
    "news": "latest-forex-news",
    "calendar": "forex-economic-calendar-events",
}
_cache = {}
_locks = {kind: asyncio.Lock() for kind in _FEEDS}


def _plain(value):
    return " ".join(unescape(re.sub(r"<[^>]*>", " ", value or "")).split())


def _parse_feed(raw, kind):
    if len(raw) > 2000000 or b"<!DOCTYPE" in raw.upper() or b"\0" in raw:
        raise ValueError("Invalid feed")
    channel = ElementTree.fromstring(raw).find("channel")
    if channel is None:
        raise ValueError("Expected RSS")
    rows = {}
    items = channel.findall("item")
    for item in items:
        title = _plain(item.findtext("title"))
        details = _plain(item.findtext("description"))
        # Publication time is not necessarily an event's scheduled time.
        if kind == "calendar":
            stamp = next(
                (x.text for x in item if x.tag.split("}")[-1].lower()
                 in ("eventdate", "eventtime", "startdate", "starttime")), None
            )
        else:
            stamp = item.findtext("pubDate")
        if not title or not stamp:
            continue
        try:
            try:
                date = dt.datetime.fromisoformat(stamp)
            except ValueError:
                date = parsedate_to_datetime(stamp)
            if date.tzinfo is None:
                continue
            at = date.astimezone(dt.UTC).isoformat()
        except (ValueError, TypeError, OverflowError):
            continue
        row = dict(title=title, source="Myfxbook", at=at, symbol="")
        if kind == "calendar":
            currency = re.search(r"\b(USD|EUR|GBP|AUD|NZD|CAD|JPY|CHF)\b", title)
            impact = re.search(r"Impact\s*:\s*(Low|Medium|High)\b", details, re.I)
            row.update(
                currency=currency[0] if currency else "Other",
                impact=["", "low", "medium", "high"].index(impact[1].lower()) if impact else 0,
            )
            for name in ("previous", "forecast", "actual"):
                match = re.search(r"\b" + name + r"\s*:\s*([-+0-9.,%KMBT]+)\b%?", details, re.I)
                row[name] = match[0].split(":")[-1].strip() if match else None
        rows[at, title] = row
    if items and not rows:
        raise ValueError("No verified timestamps")
    return sorted(rows.values(), key=lambda row: row["at"], reverse=kind == "news")


async def _myfxbook(client, kind):
    async with _locks[kind]:
        until, rows = _cache.get(kind, (0, None))
        if monotonic() >= until:
            _cache[kind] = (monotonic() + 60, None)
            url = "https://www.myfxbook.com/rss/" + _FEEDS[kind]
            async with client.stream("GET", url, timeout=8) as response:
                response.raise_for_status()
                raw = bytearray()
                async for chunk in response.aiter_bytes():
                    raw.extend(chunk)
                    if len(raw) > 2000000:
                        raise ValueError("Oversized feed")
            rows = _parse_feed(bytes(raw), kind)
            _cache[kind] = (monotonic() + 120, rows)
        if rows is None:
            raise ValueError("Feed unavailable")
        return rows


async def load(client, kind, date):
    if kind in _FEEDS and approved("MYFXBOOK_DISTRIBUTION_APPROVED"):
        return await _myfxbook(client, kind)
    if (
        kind == "news"
        and approved("FMP_DISTRIBUTION_APPROVED")
        and os.getenv("FMP_KEY")
    ):
        out = {}
        for topic in ("forex", "crypto"):
            r = await client.get(
                "https://financialmodelingprep.com/stable/news/" + topic + "-latest",
                params={"limit": 50, "apikey": os.environ["FMP_KEY"]},
            )
            for a in r.raise_for_status().json():
                link = a["url"]
                u = urlsplit(link)
                if u.scheme != "https" or not u.hostname or u.username:
                    continue
                out[link] = dict(
                    title=a["title"],
                    url=link,
                    source=a.get("publisher") or a.get("site") or u.hostname,
                    at=utc(
                        a["publishedDate"],
                        os.getenv("FMP_TIMEZONE", "America/New_York"),
                    ),
                    symbol=a.get("symbol", ""),
                )
        return sorted(out.values(), key=lambda x: x["at"], reverse=True)
    if (
        kind == "calendar"
        and approved("TE_DISTRIBUTION_APPROVED")
        and os.getenv("TE_KEY")
    ):
        day = dt.timedelta(days=1)
        r = await client.get(
            f"https://api.tradingeconomics.com/calendar/country/All/{date - day}/{date + day}",
            params={"c": os.environ["TE_KEY"], "f": "json"},
        )
        currencies = {
            "United States": "USD",
            "United Kingdom": "GBP",
            "Euro Area": "EUR",
            "Japan": "JPY",
            "Switzerland": "CHF",
            "Canada": "CAD",
            "Australia": "AUD",
            "New Zealand": "NZD",
        }
        return [
            dict(
                title=a["Event"],
                at=utc(a["Date"], "UTC"),
                currency=currencies.get(
                    a["Country"], a.get("Currency") or a["Country"]
                ),
                impact=a["Importance"],
                previous=a.get("Previous"),
                forecast=a.get("Forecast"),
                actual=a.get("Actual"),
            )
            for a in r.raise_for_status().json()
            if a.get("Date")
        ]
    raise ValueError("unavailable")
