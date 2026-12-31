"""Ephemeral read-only Exness verification only. Do not merge into main."""
import asyncio
import json
import threading
from contextlib import asynccontextmanager
from fastapi import FastAPI
from history_check import groups, verify_pages
from market import Feed, SYMBOLS, Limited, frame, resample

feed = Feed()

async def check():
    if not feed.enabled:
        print("DX_VERIFY credentials unavailable", flush=True)
        return
    for _ in range(60):
        if feed.mapping:
            break
        await asyncio.sleep(1)
    if not feed.mapping:
        print("DX_VERIFY discovery unavailable", flush=True)
        return
    print(json.dumps({"component":"dx_verify_start","mapped":len(feed.mapping)}),flush=True)
    total = passed = 0
    failures = 0
    for intervals in groups():
        largest = max(intervals, key=lambda f: frame(f)[1])
        for symbol in SYMBOLS:
            if feed.stop.is_set() or feed.state == "Rate limited":
                print("DX_VERIFY stopped by provider rate limit", flush=True)
                return
            await asyncio.sleep(1.5)
            counts = {}
            for attempt in range(2):
                try:
                    rows = await asyncio.to_thread(feed.source_history, symbol, largest)
                    counts = {f:len(resample(rows,f)) for f in intervals}
                    break
                except Limited as e:
                    if e.wait is None:
                        print("DX_VERIFY provider rate limit",flush=True)
                        return
                    await asyncio.sleep(min(5,e.wait+0.1))
                except Exception:
                    break
            total += len(intervals)
            passed += sum(bool(v) for v in counts.values())
            failures += not bool(counts)
            print(json.dumps({"component":"dx_verify_history","symbol":symbol,"intervals":intervals,"counts":counts}),flush=True)
            if total >= 12 and failures >= 12 and not passed:
                print("DX_VERIFY no history after 12 requests; stopping",flush=True)
                return
    await verify_pages(feed)
    print(json.dumps({"component":"dx_verify_done","history_passed":passed,"history_total":total,"fresh":sorted(feed.received),"live_progress":sorted(s for s in SYMBOLS if ("tick_progress_60s",s) in feed.reported)}),flush=True)

@asynccontextmanager
async def lifespan(app):
    thread = threading.Thread(target=feed.run,daemon=True)
    thread.start()
    async def run():
        try:
            await check()
        finally:
            feed.stop.set()
    task = asyncio.create_task(run())
    yield
    feed.stop.set()
    task.cancel()
    await asyncio.gather(task,return_exceptions=True)

app = FastAPI(lifespan=lifespan,docs_url=None,redoc_url=None,openapi_url=None)
@app.get("/healthz")
async def health():
    return {"ok":True,"mode":"isolated-verification"}
