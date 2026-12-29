import asyncio
import json
import logging
import os
import threading
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from datetime import date

import httpx
from fastapi import Depends, FastAPI, HTTPException, Query, Request, WebSocket
from fastapi.middleware.cors import CORSMiddleware

import providers
from alerts import Alerts
from market import SYMBOLS, Feed, Limited, approved, frame
from push import PushWorker, endpoint_ok, public_key, valid_subscription

for name in ("httpx", "httpcore", "websocket"):
    logging.getLogger(name).disabled = True
origins = [
    v
    for v in os.getenv("APP_ORIGINS", "").split(",")
    if v.startswith("https://") or v == "http://localhost:3000"
]
base = os.getenv("SUPABASE_URL", "")
pub = os.getenv("SUPABASE_PUBLISHABLE_KEY", "")
feed = Feed()
clients = set()
windows = defaultdict(deque)


def limit(ip, n=120):
    if len(windows) > 5000 and ip not in windows:
        raise HTTPException(429)
    q = windows[ip]
    now = time.monotonic()
    while q and q[0] < now - 60:
        q.popleft()
    if len(q) >= n:
        raise HTTPException(429)
    q.append(now)


async def verify(token):
    if not base or not pub or not token or len(token) > 8192:
        raise HTTPException(401)
    try:
        headers = {"apikey": pub, "Authorization": "Bearer " + token}
        user = await http.get(base + "/auth/v1/user", headers=headers)
        if user.status_code != 200 or not user.json().get("email_confirmed_at"):
            raise HTTPException(401)
        params = dict(id="eq." + user.json()["id"], select="id,status,role,can_alert")
        result = await http.get(
            base + "/rest/v1/profiles", headers=headers, params=params
        )
        if (
            result.status_code != 200
            or not result.json()
            or result.json()[0]["status"] != "approved"
        ):
            raise HTTPException(403)
        return result.json()[0]
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(503) from None


async def member(request: Request):
    limit(request.client.host)
    auth = request.headers.get("authorization", "")
    user = await verify(auth[7:] if auth.startswith("Bearer ") else "")
    limit(user["id"], 90)
    return user


def permitted(user):
    return user["role"] == "admin" or approved("EXN_DISTRIBUTION_APPROVED")


async def dispatch(args):
    r = await http.post(
        base + "/rest/v1/rpc/alert_worker",
        headers={"apikey": pub},
        json={"secret": os.environ["ALERT_WORKER_SECRET"], **args},
    )
    return r.raise_for_status().json()


alerts = Alerts(feed, dispatch)


async def push_rpc(args):
    r = await http.post(
        base + "/rest/v1/rpc/push_worker",
        headers={"apikey": pub},
        json={"secret": os.environ["ALERT_WORKER_SECRET"], **args},
    )
    return r.raise_for_status().json()


push_worker = PushWorker(push_rpc, lambda: bool(public_key()))


def broadcast(t):
    if alerts.rules:
        try:
            alerts.jobs.put_nowait(t)
        except asyncio.QueueFull:
            alerts.errors += 1
    for q in clients:
        if q.full():
            # Let slow consumers reconnect and reload history instead of
            # silently dropping ticks and showing incomplete candles as live.
            while not q.empty():
                q.get_nowait()
            q.put_nowait(None)
        else:
            q.put_nowait(t)


async def maintain():
    i = 0
    refreshed = {}
    while True:
        await asyncio.sleep(5)
        for k in list(windows):
            if not windows[k] or windows[k][-1] < time.monotonic() - 60:
                windows.pop(k, None)
        if feed.retention or feed.ttl:

            def purge():
                with feed.lock:
                    feed.purge()

            await asyncio.to_thread(purge)
        if feed.state != "Live" or not feed.mapping:
            continue
        if feed.history_failures >= 2:
            await asyncio.to_thread(feed.refresh_history_route)
        syms = list(feed.mapping)
        s = syms[i % len(syms)]
        i += 1
        try:
            await asyncio.to_thread(feed.conditions, s)
        except Exception:
            pass
        try:
            if refreshed.get(s) != int(time.time() / 86400):
                await feed.history_async(s, "1d")
                refreshed[s] = int(time.time() / 86400)
        except Exception:
            continue


@asynccontextmanager
async def lifespan(app):
    global http
    loop = asyncio.get_running_loop()
    feed.send = lambda t: loop.call_soon_threadsafe(broadcast, t)
    async with httpx.AsyncClient(timeout=7, follow_redirects=False) as http:
        thread = threading.Thread(target=feed.run, daemon=True)
        thread.start()
        tasks = [
            asyncio.create_task(job())
            for job in (
                alerts.refresh,
                alerts.work,
                alerts.send,
                maintain,
                push_worker.run,
            )
        ]
        if "[verify-history]" in os.getenv("RAILWAY_GIT_COMMIT_MESSAGE", ""):
            from history_check import verify

            tasks.append(asyncio.create_task(verify(feed)))
        if "[check-pages]" in os.getenv("RAILWAY_GIT_COMMIT_MESSAGE", ""):
            from history_check import verify_pages

            tasks.append(asyncio.create_task(verify_pages(feed)))
        yield
        feed.stop.set()
        for t in tasks:
            t.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def secure(request: Request, call_next):
    from fastapi.responses import JSONResponse

    try:
        r = await call_next(request)
    except Exception:
        r = JSONResponse({"detail": "Unavailable"}, 503)
    r.headers.update(
        {
            "cache-control": "no-store",
            "x-content-type-options": "nosniff",
            "referrer-policy": "no-referrer",
            "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
            "strict-transport-security": "max-age=31536000",
        }
    )
    return r


@app.get("/healthz")
async def health():
    return {"ok": True, "version": "4.0"}


@app.get("/alerts/status")
async def alert_status(user=Depends(member)):
    if not user.get("can_alert") or not permitted(user):
        raise HTTPException(403)
    return {
        "worker": alerts.status(),
        "states": {s: feed.status(s) for s in SYMBOLS},
    }


@app.get("/push/config")
async def push_config(user=Depends(member)):
    if not user.get("can_alert") or not permitted(user):
        raise HTTPException(403)
    return {"publicKey": public_key()}


@app.post("/push/device")
async def push_device(request: Request, user=Depends(member)):
    if not public_key():
        raise HTTPException(503, "Push unavailable")
    try:
        raw = await request.body()
        if len(raw) > 4096:
            raise ValueError()
        data = json.loads(raw)
        action, device = data["action"], data["device"]
        if action not in ("enable", "disable", "status", "test") or not endpoint_ok(
            device["endpoint"]
        ):
            raise ValueError()
        if action == "enable" and not valid_subscription(device):
            raise ValueError()
    except (ValueError, TypeError, KeyError):
        raise HTTPException(400, "Invalid device") from None
    if not user.get("can_alert") or not permitted(user):
        raise HTTPException(403)
    limit("push:" + user["id"], 20)
    try:
        return await push_rpc({"action": action, "actor": user["id"], "device": device})
    except Exception:
        raise HTTPException(503, "Push unavailable") from None


@app.get("/admin/health")
async def metrics(user=Depends(member)):
    if user["role"] != "admin":
        raise HTTPException(403)
    states = {s: feed.status(s) for s in SYMBOLS}
    return dict(
        backend="Online",
        distribution=approved("EXN_DISTRIBUTION_APPROVED"),
        checkedAt=int(time.time() * 1000),
        states=states,
        freshCount=sum(state == "Live" for state in states.values()),
        historySymbols=sorted(feed.historical),
        alertQueue=alerts.jobs.qsize(),
        notificationQueue=alerts.notifications.qsize(),
        connections=len(clients),
        upstream=feed.state,
        historyCount=len(feed.historical),
        liveCount=len(feed.received),
        symbols=feed.mapping,
        reconnects=feed.reconnects,
        gaps=feed.gaps,
        alertErrors=alerts.errors,
        alertWorker=alerts.status(),
        alertDispatches=alerts.delivered,
        pushConfigured=bool(public_key()),
        pushAccepted=push_worker.accepted,
        pushErrors=push_worker.errors,
        received={k: v["stamp"] for k, v in feed.prices.copy().items()},
    )


@app.get("/history")
async def history(
    symbol: str,
    interval: str,
    before: int | None = Query(default=None, gt=0, lt=4102444800),
    user=Depends(member),
):
    if not permitted(user):
        raise HTTPException(403)
    if symbol not in SYMBOLS:
        raise HTTPException(400)
    try:
        frame(interval)
    except ValueError:
        raise HTTPException(400) from None
    try:
        bars = await feed.history_async(symbol, interval, before)
        return {
            "bars": bars,
            "digits": feed.digits.get(symbol),
            "state": feed.status(symbol),
        }
    except Limited:
        raise HTTPException(429) from None
    except Exception:
        raise HTTPException(503, "Market data unavailable") from None


@app.get("/feed/{kind}")
async def vendor(kind: str, day: date, user=Depends(member)):
    limit("vendor" + user["id"], 10)
    try:
        return await providers.load(http, kind, day)
    except Exception:
        raise HTTPException(503, "Feed unavailable") from None


@app.websocket("/stream")
async def stream(ws: WebSocket):
    if ws.headers.get("origin") not in origins:
        await ws.close(code=4403)
        return
    await ws.accept()
    q = asyncio.Queue(256)
    try:
        limit("ws" + ws.client.host, 25)
        token = await asyncio.wait_for(ws.receive_text(), 5)
        user = await verify(token)
        if not permitted(user):
            raise HTTPException(403)
        clients.add(q)
        check = time.monotonic()
        beat = 0
        previous_screen = None
        while True:
            now = time.monotonic()
            if now - check >= 5:
                user = await verify(token)
                if not permitted(user):
                    raise HTTPException(403)
                check = time.monotonic()
            if now - beat >= 2:
                states = {s: feed.status(s) for s in SYMBOLS}
                # Only bootstrap prices here. Later heartbeats must not
                # overtake ticks waiting in this connection's FIFO.
                quotes = (
                    []
                    if beat
                    else [
                        v for s, v in feed.prices.copy().items() if states[s] == "Live"
                    ]
                )
                snapshot = dict(
                    states=states, quotes=quotes, previous=feed.daily.copy()
                )
                metrics = feed.screen.copy()
                if metrics != previous_screen:
                    snapshot["screen"] = metrics
                    previous_screen = metrics
                await asyncio.wait_for(ws.send_json(snapshot), 3)
                beat = now
            try:
                t = await asyncio.wait_for(q.get(), 1)
            except TimeoutError:
                continue
            batch = [t]
            while not q.empty() and len(batch) < 128:
                batch.append(q.get_nowait())
            if None in batch:
                await ws.close(code=1013)
                return
            await asyncio.wait_for(ws.send_json({"quotes": batch}), 3)
    except HTTPException:
        await ws.close(code=4403)
    except Exception:
        try:
            await ws.close(code=1011)
        except Exception:
            pass
    finally:
        clients.discard(q)
