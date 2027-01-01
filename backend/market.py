"""UTC aggregation and read-only market adapter. No broker responses go through verbatim."""

import asyncio
import json
import math
import os
import random
import re
import threading
import time
import urllib.error
import urllib.parse as url
import uuid
from collections import OrderedDict, deque
from datetime import UTC, date, datetime, timedelta
from datetime import time as clock_time
from zoneinfo import ZoneInfo

import websocket

from lab import error_code, get, headers, origin, signing_key
from screen import screen_daily

SYMBOLS = [
    "XAUUSD",
    "XAGUSD",
    "XAUUSD247",
    "BTCUSD",
    "ETHUSD",
    "EURUSD",
    "GBPUSD",
    "USDJPY",
    "USDCHF",
    "USDCAD",
    "AUDUSD",
    "NZDUSD",
]
UNITS = {"s": 1, "m": 60, "h": 3600, "d": 86400, "w": 604800}
SOURCES = {
    1: "S1",
    5: "S5",
    15: "S15",
    60: "M1",
    180: "M3",
    300: "M5",
    600: "M10",
    900: "M15",
    1800: "M30",
    3600: "H1",
    7200: "H2",
    14400: "H4",
    86400: "D1",
    604800: "W1",
}


def approved(key):
    return os.getenv(key) == "true"


def timestamp(v):
    if isinstance(v, str) and not v.isdigit():
        d = datetime.fromisoformat(v)
        if not d.tzinfo:
            raise ValueError()
        return round(d.timestamp() * 1000)
    v = int(v)
    return (
        v // 1000000
        if v >= 10**18
        else v // 1000
        if v >= 10**15
        else v
        if v >= 10**12
        else v * 1000
    )


NY = ZoneInfo("America/New_York")
SESSION_EPOCH = date(1970, 1, 1)
MAX_STUDY_PAGES = 6

# Match by duration so an interval entered in minutes (e.g. 240m) and its
# preset (4h) use identical sources, session anchors and pagination.
SESSION_WIDTHS = {hours * 3600 for hours in (2, 3, 4, 6, 8, 12, 24, 48, 72)}


def session_date(t):
    local = datetime.fromtimestamp(t, NY)
    return local.date() - timedelta(days=local.hour < 17)


def session_start(day):
    return int(datetime.combine(day, clock_time(17), NY).timestamp())


def frame(f):
    if not re.fullmatch(r"[1-9]\d{0,3}[smhdwM]", f):
        raise ValueError("interval")
    n, u = int(f[:-1]), f[-1]
    if u == "M":
        if n > 120:
            raise ValueError("interval")
        return "MN", n
    sec = UNITS[u] * n
    # Native Exness H4/D1 candles cannot be shifted without changing their OHLC.
    # Build the requested day-aligned candles from genuine hourly bid bars.
    if sec in SESSION_WIDTHS:
        return "H1", sec // 3600
    if sec > 366 * 86400:
        raise ValueError("interval")
    step = max(
        k
        for k in SOURCES
        if not sec % k and (k != 604800 or u == "w") and (k < 60 or u != "s")
    )
    if sec // step > 500:
        raise ValueError("unsupported precision")
    return SOURCES[step], sec // step


def bucket(t, f):
    n, u = int(f[:-1]), f[-1]
    if u == "M":
        d = datetime.fromtimestamp(t, UTC)
        idx = d.year * 12 + d.month - 1
        y, m = divmod(idx - idx % n, 12)
        return int(datetime(y, m + 1, 1, tzinfo=UTC).timestamp())
    width = n * UNITS[u]
    if width in SESSION_WIDTHS:
        day = session_date(t)
        if width >= 86400:
            index = (day - SESSION_EPOCH).days
            return session_start(day - timedelta(days=index % (width // 86400)))
        start = session_start(day)
        return start + (t - start) // width * width
    offset = 345600 if u == "w" else 0
    return (t - offset) // width * width + offset


def readbar(row):
    p = [float(row[k]) for k in ("open", "high", "low", "close")]
    if (
        not all(math.isfinite(x) and x > 0 for x in p)
        or min(p) != p[2]
        or max(p) != p[1]
    ):
        raise ValueError()
    b = dict(
        time=timestamp(row["time"]) // 1000, open=p[0], high=p[1], low=p[2], close=p[3]
    )
    if row.get("tick_volume") is not None and int(row["tick_volume"]) >= 0:
        b["volume"] = int(row["tick_volume"])
    return b


def aggregate(rows, f):
    out = []
    for t, b in sorted({b["time"]: b for b in rows}.items()):
        start = bucket(t, f)
        if not out or out[-1]["time"] != start:
            out.append({**b, "time": start})
        else:
            a = out[-1]
            a.update(
                high=max(a["high"], b["high"]),
                low=min(a["low"], b["low"]),
                close=b["close"],
            )
            if "volume" in a and "volume" in b:
                a["volume"] += b["volume"]
            else:
                a.pop("volume", None)
    return out


def resample(rows, f):
    bars = aggregate(rows, f)
    if bars and frame(f)[1] > 1 and min(b["time"] for b in rows) > bars[0]["time"]:
        bars.pop(0)
    return bars


def history_error(exc):
    if isinstance(exc, urllib.error.HTTPError):
        if hasattr(exc, "exness_reason"):
            return exc.exness_reason
        reason = "http_" + str(exc.code)
        try:
            body = json.loads(exc.read(8192))
            code = error_code(body)
            if isinstance(code, int) and 0 <= code < 1000000:
                reason += "_" + str(code)
            # Never print raw upstream text, URLs, identifiers or exception messages.
            description = str(body).lower()
            for term in (
                "permission",
                "denied",
                "disabled",
                "expired",
                "maintenance",
                "signature",
                "timestamp",
                "timeframe",
                "count",
                "instrument",
                "not found",
                "quota",
                "limit",
                "unauthorized",
                "unavailable",
                "forbidden",
                "invalid",
                "market closed",
            ):
                if term in description:
                    reason += "_" + term.replace(" ", "_")
        except Exception:
            pass
        exc.exness_reason = reason
        return reason
    if isinstance(exc, urllib.error.URLError):
        exc = exc.reason
    return type(exc).__name__


def resolve(names):
    # Assign each broker identifier to the longest matching canonical ticker.
    # XAUUSD247 is an independent instrument, never a suffix of XAUUSD.
    candidates = {s: set() for s in SYMBOLS}
    ordered = sorted(SYMBOLS, key=len, reverse=True)
    for name in names:
        if not isinstance(name, str):
            continue
        for s in ordered:
            if name.startswith(s):
                if re.fullmatch(s + r"[a-zA-Z0-9._-]{0,5}", name):
                    candidates[s].add(name)
                # Do not fall back to a shorter symbol if the longest
                # canonical prefix has an unsupported suffix.
                break
    found = {}
    for s in SYMBOLS:
        matches = candidates[s]
        if s in matches:
            found[s] = s
        elif len(matches) == 1:
            found[s] = next(iter(matches))
    return found


def ticks(msg):
    if isinstance(msg, list):
        return msg
    if not isinstance(msg, dict):
        return []
    payload = msg.get("payload")
    if not isinstance(payload, dict):
        payload = {}
    return (
        msg.get("ticks")
        or payload.get("ticks")
        or [msg.get("tick") or payload.get("tick") or msg]
    )


class Limited(Exception):
    def __init__(self, wait=None):
        super().__init__()
        self.wait = wait


class Feed:
    def __init__(self):
        self.prices = {}
        self.daily = {}
        self.screen = {}
        self.daily_session = None
        self.digits = {}
        self.closed = set()
        self.mapping = {}
        self.state = "Market data unavailable"
        self.stop = threading.Event()
        self.seen = {s: deque(maxlen=256) for s in SYMBOLS}
        self.buffers = {s: deque(maxlen=20000) for s in SYMBOLS}
        self.candles = {}
        self.received = set()
        self.first_fresh = {}
        self.last_disconnect = 0
        self.historical = set()
        self.history_failures = 0
        self.history_refresh_after = 0.0
        self.history_host = None
        self.rest_clocks = {}
        self.clock_retry_after = {}
        self.stage = "configuration"
        self.reported = set()
        self.requests = deque(maxlen=50000)
        self.limits = {}
        self.lock = threading.Lock()
        self.inflight = {}
        self.cache = OrderedDict()
        self.gaps = 0
        self.reconnects = 0
        self.send = lambda *_: None
        self.ttl = max(0, min(3600, int(os.getenv("EXN_CACHE_SECONDS", "0"))))
        self.retention = max(
            0, min(86400, int(os.getenv("EXN_TICK_RETENTION_SECONDS", "0")))
        )
        self.enabled = approved("EXN_PROCESSING_APPROVED") and all(
            os.getenv(k) for k in ["EXN_API_KEY", "EXN_PRIVATE_KEY", "EXN_ACCOUNT_ID"]
        )

    def event(self, stage, symbol=None):
        # Log one bounded event per stage and canonical symbol, never upstream content.
        key = (stage, symbol)
        if key not in self.reported:
            self.reported.add(key)
            print(
                json.dumps(
                    {
                        "component": "market",
                        "stage": stage,
                        "instrument": symbol if symbol in SYMBOLS else None,
                    }
                ),
                flush=True,
            )

    def status(self, s, now=None):
        if s in self.closed:
            return "Market closed"
        if self.state != "Live":
            return self.state
        if s not in self.mapping:
            return "Market data unavailable"
        if s not in self.prices:
            return "Connecting"
        return (
            "Stale data"
            if (now or time.time()) - self.prices[s]["stamp"] / 1000 > 20
            else "Live"
        )

    def accept(self, tick):
        if not isinstance(tick, dict) or isinstance(tick.get("bid"), bool):
            return
        s = next(
            (s for s, n in self.mapping.items() if n == tick.get("instrument")), None
        )
        if not s:
            return
        try:
            stamp = timestamp(tick["timestamp"])
            price = float(tick["bid"])
        except (KeyError, TypeError, ValueError, OverflowError):
            return
        now = time.time() * 1000
        if not math.isfinite(price) or price <= 0 or stamp > now + 5000 or stamp < 1:
            return
        old = self.prices.get(s)
        # Never derive an ask from bid, digits, or a presumed spread.
        ask = None
        if not isinstance(tick.get("ask"), bool):
            try:
                candidate = float(tick["ask"])
                if math.isfinite(candidate) and candidate >= price:
                    ask = candidate
            except (KeyError, TypeError, ValueError, OverflowError):
                pass
        event = (stamp, price, ask)
        if (old and stamp < old["stamp"]) or event in self.seen[s]:
            return
        self.seen[s].append(event)
        if old and stamp - old["stamp"] > 60000:
            self.gaps += 1
        if stamp > now - 20000:
            self.closed.discard(s)
        if s not in self.digits:
            self.digits[s] = min(10, len(str(tick["bid"]).partition(".")[2]))
        else:
            self.digits[s] = max(
                self.digits[s], min(10, len(str(tick["bid"]).partition(".")[2]))
            )
        if ask is not None:
            self.digits[s] = max(
                self.digits[s], min(10, len(str(tick["ask"]).partition(".")[2]))
            )
        quote = dict(symbol=s, stamp=stamp, price=price, digits=self.digits[s])
        if ask is not None:
            quote["ask"] = ask
        if self.retention:
            self.buffers[s].append((stamp, price))
        bar = self.candles.get(s)
        if not bar or bar["time"] != stamp // 1000:
            bar = dict(
                time=stamp // 1000, open=price, high=price, low=price, close=price
            )
        else:
            bar = {
                **bar,
                "high": max(price, bar["high"]),
                "low": min(price, bar["low"]),
                "close": price,
            }
        self.candles[s] = bar
        # Publish a complete immutable snapshot so a heartbeat cannot lose the
        # high and low of a partially delivered second.
        quote["bar"] = bar
        self.prices[s] = quote
        if self.status(s) == "Live":
            self.received.add(s)
            self.event("fresh_tick", s)
            # A single startup tick may just be the subscription snapshot.
            # Compare event times without recording any prices or client IDs.
            first = self.first_fresh.setdefault(s, stamp)
            if stamp - first >= 60000:
                self.event("tick_progress_60s", s)
            if ask is not None:
                self.event("two_sided", s)
            if self.last_disconnect and stamp > self.last_disconnect:
                self.event("fresh_after_reconnect", s)
            self.send(quote)

    def purge(self):
        cutoff = (time.time() - self.retention) * 1000
        for q in self.buffers.values():
            while q and q[0][0] < cutoff:
                q.popleft()
        while self.cache and next(iter(self.cache.values()))[0] < time.monotonic():
            self.cache.popitem(last=False)

    def rest(self, path, host=None, *, retry_clock=True, clock_offset=None):
        now = time.monotonic()
        if self.state == "Rate limited":
            raise Limited()
        uri = path.split("?")[0]
        while self.requests and self.requests[0][0] < now - 86400:
            self.requests.popleft()
        groups = [
            (
                self.limits.get("global_account_rate")
                or {"limit": 10, "window_seconds": 1},
                False,
            )
        ]
        for item in self.limits.get("methods", []):
            if (
                item["path"]
                .replace("{account_id}", self.account)
                .replace(":account_id", self.account)
                == uri
            ):
                groups.append((item.get("rate_limit") or {}, True))
        wait = 0.0
        for lim, specific in groups:
            if not lim.get("limit"):
                continue
            start = now - int(lim["window_seconds"])
            active = [
                t for t, p in self.requests if t > start and (not specific or p == uri)
            ]
            limit = int(lim["limit"])
            if limit > 0 and len(active) >= limit:
                wait = max(wait, active[-limit] - start)
        if wait:
            raise Limited(wait)
        self.requests.append((now, uri))
        target = host or self.host
        if clock_offset is None:
            offset, expires = self.rest_clocks.get(target, (0, 0))
            clock_offset = offset if expires > now else 0
        try:
            return get(target, path, self.api, self.key, clock_offset_ms=clock_offset)[
                0
            ]
        except urllib.error.HTTPError as e:
            if e.code == 429:
                self.state = "Rate limited"
                raise Limited() from None
            reason = history_error(e)
            # Never retry other authentication or permission failures. Only the
            # explicit Exness signature/timestamp rejection gets one recovery.
            if (
                retry_clock
                and e.code == 401
                and reason.startswith("http_401_1001_")
                and "timestamp" in reason
                and now >= self.clock_retry_after.get(target, 0)
            ):
                self.clock_retry_after[target] = now + 60
                candidate = getattr(e, "exness_clock_offset_ms", clock_offset)
                self.event("rest_timestamp_recovery")
                # Re-enter the same limiter so the extra signed call is counted.
                self.rest_clocks[target] = (candidate, now + 60)
                try:
                    result = self.rest(
                        path, target, retry_clock=False, clock_offset=candidate
                    )
                except Limited as limited:
                    # If the local limiter needs a pause, history_async can
                    # resume with the hint on its next scheduled attempt.
                    if limited.wait is None:
                        self.rest_clocks.pop(target, None)
                    raise
                except Exception:
                    self.rest_clocks.pop(target, None)
                    raise
                self.rest_clocks[target] = (candidate, time.monotonic() + 300)
                self.event("rest_timestamp_recovered")
                return result
            if e.code == 401:
                self.rest_clocks.pop(target, None)
            raise

    async def history_async(self, symbol, interval, before=None):
        """Join identical pending requests on the server's single event loop."""
        key = (symbol, interval, before)

        async def fetch():
            try:
                # Wait outside the transport lock. All callers for the same page
                # share this wait. A remote 429 carries no local reservation time.
                deadline = time.monotonic() + 5
                for attempt in range(3):
                    try:
                        return await asyncio.to_thread(self.history, *key)
                    except Limited as exc:
                        if exc.wait is None:
                            self.event("history_busy", symbol)
                            raise
                        self.event("history_local_limit", symbol)
                        pause = exc.wait + 0.05
                        if attempt == 2 or time.monotonic() + pause > deadline:
                            raise
                        await asyncio.sleep(pause)
                raise Limited()
            finally:
                self.inflight.pop(key, None)

        if key not in self.inflight:
            if len(self.inflight) >= 64:
                raise Limited()
            task = asyncio.create_task(fetch())
            # Consume errors even if all waiting clients disconnect.
            task.add_done_callback(lambda t: None if t.cancelled() else t.exception())
            self.inflight[key] = task
        return await asyncio.shield(self.inflight[key])

    def daily_snapshot(self):
        # Keep the previous close and screener in the same session. Never
        # publish yesterday's snapshot while waiting for the next refresh.
        if self.daily_session != bucket(int(time.time()), "1d"):
            return {}, {}
        return self.daily.copy(), self.screen.copy()

    async def refresh_daily(self, s):
        boundary = bucket(int(time.time()), "1d")
        if self.daily_session != boundary:
            self.daily.clear()
            self.screen.clear()
            self.daily_session = boundary
        if s in self.screen:
            return

        # Each daily candle now needs 23–25 hourly records. Fetch completed
        # sessions only, through the shared limiter, until SMA 50 is covered.
        # Limit the work per symbol even if the broker returns tiny pages.
        before = boundary
        bars = []
        for _ in range(MAX_STUDY_PAGES):
            page = await self.history_async(s, "1d", before)
            if not page:
                break
            if page[-1]["time"] >= before:
                raise ValueError("daily history cursor did not advance")
            if not bars:
                # The latest close is usable even if a later page fails.
                self.daily[s] = page[-1]["close"]
            bars = page + bars
            if len(bars) >= 50:
                break
            before = page[0]["time"]
        if bars:
            self.screen[s] = screen_daily(bars[-50:], boundary)

    def history(self, s, f, before=None):
        frame(f)
        now = int(time.time())
        end = min(now, before - 1 if before else now)
        key = (s, f, before or 0)
        with self.lock:
            self.purge()
            if self.ttl and key in self.cache:
                return self.cache[key][1]
        bars = resample(self.source_history(s, f, before), f)
        with self.lock:
            if bars:
                self.historical.add(s)
                self.event("ohlc", s)
            if self.ttl and before and end < now - 60:
                self.cache[key] = (time.monotonic() + self.ttl, bars)
                if len(self.cache) > 96:
                    self.cache.popitem(last=False)
            return bars

    def source_history(self, s, f, before=None):
        src, factor = frame(f)
        if not self.enabled or s not in self.mapping:
            self.event("history_unmapped", s)
            raise ValueError()
        with self.lock:
            now = int(time.time())
            end = min(now, (before - 1 if before else now))
            count = min(self.cap, 1000, max(320, 320 * factor))
            args = dict(
                instrument=self.mapping[s],
                timeframe=src,
                **{
                    "from": datetime.fromtimestamp(end, UTC)
                    .isoformat(timespec="milliseconds")
                    .replace("+00:00", "Z")
                },
                count=-count,
                price_type="bid",
            )
            stage = "request"
            try:
                path = (
                    "/v1/market-data/accounts/"
                    + self.account
                    + "/candles?"
                    + url.urlencode(args)
                )
                raw = (
                    self.rest(path, self.history_host)
                    if self.history_host
                    else self.rest(path)
                )
                stage = "envelope"
                candles = raw["candles"]
                stage = "ohlc"
                rows = [readbar(x) for x in candles]
                if self.history_failures:
                    self.event("history_restored", s)
                self.history_failures = 0
                return [b for b in rows if b["time"] <= end]
            except Limited:
                raise
            except Exception as exc:
                if stage == "request" and (
                    isinstance(exc, (ConnectionError, TimeoutError))
                    or isinstance(exc, urllib.error.URLError)
                    and (
                        not isinstance(exc, urllib.error.HTTPError)
                        or 500 <= exc.code < 600
                    )
                ):
                    self.history_failures += 1
                self.event("history_" + stage + "_" + src + "_" + history_error(exc), s)
                raise

    def refresh_history_route(self):
        # Never replace the live socket, reset rate counters or retry denied access.
        # This runs in maintenance, outside the user's request timeout.
        with self.lock:
            now = time.monotonic()
            if (
                self.history_failures < 2
                or now < self.history_refresh_after
                or self.state == "Rate limited"
                or not self.enabled
            ):
                return
            self.history_refresh_after = now + 120
            try:
                gateway = origin(
                    os.getenv("EXN_DISCOVERY_BASE_URL", "https://api.exness.com")
                )
                discovery = self.rest(
                    "/v1/trading/access-point?"
                    + url.urlencode({"account_id": self.account}),
                    gateway,
                )
                host = origin(discovery["access_point"])
            except Limited:
                return
            except Exception as exc:
                self.event("history_discovery_" + history_error(exc))
                return
            self.event(
                "history_route_changed"
                if host != (self.history_host or self.host)
                else "history_route_unchanged"
            )
            self.history_host = host
            self.history_failures = 0

    def discover(self):
        self.api = os.environ["EXN_API_KEY"].strip()
        self.account = os.environ["EXN_ACCOUNT_ID"].strip()
        if (
            not re.fullmatch("[1-9][0-9]{0,19}", self.account)
            or int(self.account) > 2**64 - 1
        ):
            raise ValueError()
        self.key = signing_key(os.environ["EXN_PRIVATE_KEY"])
        gateway = origin(os.getenv("EXN_DISCOVERY_BASE_URL", "https://api.exness.com"))
        with self.lock:
            self.stage = "discovery"
            d = self.rest(
                "/v1/trading/access-point?"
                + url.urlencode({"account_id": self.account}),
                gateway,
            )
            self.host = origin(d["access_point"])
            self.history_host = None
            self.event("discovered")
            self.stage = "limits"
            self.base = "/v1/configuration/accounts/" + self.account
            self.limits = self.rest(self.base + "/limits")["limits"]["rest"]
            self.cap = next(
                (
                    int(m["limits"]["max_candles_per_request"])
                    for m in self.limits.get("methods", [])
                    if "/candles" in m["path"]
                    and m.get("limits", {}).get("max_candles_per_request")
                ),
                300,
            )
            self.event("signed_limits")
            self.stage = "symbols"
            self.mapping = resolve(self.rest(self.base + "/instruments")["instruments"])
            for symbol in SYMBOLS:
                self.event(
                    "resolved" if symbol in self.mapping else "unresolved", symbol
                )
            if not self.mapping:
                raise ValueError()

    def conditions(self, s):
        with self.lock:
            res = self.rest(
                self.base + "/instruments/" + self.mapping[s] + "/conditions"
            )
        info = res.get("conditions", res)
        if type(info.get("digits")) is int and 0 <= info["digits"] <= 10:
            self.digits[s] = info["digits"]
        if (
            info.get("market_open") is False
            or str(info.get("market_status", "")).lower() == "closed"
        ):
            self.closed.add(s)
        elif (
            info.get("market_open") is True
            or str(info.get("market_status", "")).lower() == "open"
        ):
            self.closed.discard(s)

    def stream(self):
        # Same signed websocket-client handshake and subscription as Lab v1.4.
        path = "/v1/server-events/accounts/" + self.account + "/ws/ticks"
        self.stage = "handshake"
        ws = websocket.create_connection(
            "wss://" + url.urlsplit(self.host).hostname + path,
            header=headers(self.api, self.key, path),
            timeout=15,
            redirect_limit=0,
            suppress_origin=True,
        )
        try:
            self.event("handshake")
            self.stage = "subscription"
            ws.send(
                json.dumps(
                    {
                        "id": str(uuid.uuid4()),
                        "subscribe": {
                            "event": "ticks",
                            "instruments": list(self.mapping.values()),
                            "send-last-ticks-on-subscribe": True,
                        },
                    }
                )
            )
            ws.settimeout(1)
            last = ping = time.monotonic()
            while not self.stop.is_set() and self.state != "Rate limited":
                now = time.monotonic()
                if now - last > 45:
                    raise TimeoutError()
                if now - ping > 15:
                    ws.ping()
                    ping = now
                try:
                    op, raw = ws.recv_data(control_frame=True)
                except websocket.WebSocketTimeoutException:
                    continue
                if op == websocket.ABNF.OPCODE_CLOSE:
                    raise ConnectionError()
                last = time.monotonic()
                if op not in (1, 2):
                    continue
                msg = json.loads(raw)
                code = error_code(msg)
                if code in (429, "429", "REQUEST_RATE_LIMIT"):
                    self.state = "Rate limited"
                    return
                if code not in (0, 200, "0", "200", "OK", "SUCCESS", "not supplied"):
                    raise ConnectionError()
                self.stage = "stream"
                self.state = "Live"
                for tick in ticks(msg):
                    self.accept(tick)
        finally:
            ws.close(timeout=1)

    def run(self):
        if not self.enabled:
            return
        delay = 1
        while not self.stop.is_set() and self.state != "Rate limited":
            self.state = "Reconnecting" if self.reconnects else "Connecting"
            start = time.monotonic()
            try:
                self.stage = "configuration"
                self.discover()
                self.stream()
            except Exception as e:
                self.event("failure_" + self.stage)
                if (
                    getattr(e, "status_code", None) == 429
                    or self.state == "Rate limited"
                ):
                    self.state = "Rate limited"
                    return
                self.last_disconnect = time.time() * 1000
                self.state = "Reconnecting"
                self.reconnects += 1
                if time.monotonic() - start > 120:
                    delay = 1
                self.stop.wait(delay + random.random())
                delay = min(delay * 2, 60)
