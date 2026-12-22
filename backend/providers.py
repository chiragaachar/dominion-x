"""Server-only vendor adapters. A subscription alone does not grant redistribution."""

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


async def load(client, kind, date):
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
