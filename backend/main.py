"""Temporary read-only verification; never merge this file."""
import asyncio
import json
from contextlib import asynccontextmanager
from fastapi import FastAPI
from market import Feed, SYMBOLS, frame, bucket, resample, Limited

feed = Feed()
async def check():
    if not feed.enabled:
        print("SESSION_VERIFY credentials unavailable",flush=True)
        return
    try:
        await asyncio.to_thread(feed.discover)
    except Exception:
        print("SESSION_VERIFY discovery failed",flush=True)
        return
    passed=0
    for symbol in SYMBOLS:
        for f in ("4h","1d"):
            if feed.state == "Rate limited":
                return
            result={"component":"session_verify","symbol":symbol,"frame":f,"source":frame(f)[0],"ok":False}
            try:
                await asyncio.sleep(1.5)
                raw=await asyncio.to_thread(feed.source_history,symbol,f)
                bars=resample(raw,f)
                if bars:
                    last=bars[-1]
                    samples=[b for b in raw if bucket(b["time"],f)==last["time"]]
                    result["aggregate_ok"]=bool(samples) and last["open"]==samples[0]["open"] and last["close"]==samples[-1]["close"] and last["high"]==max(b["high"] for b in samples) and last["low"]==min(b["low"] for b in samples)
                    result["aligned"]=all(bucket(b["time"],f)==b["time"] for b in bars)
                    result["count"]=len(bars)
                    result["last_open_utc"]=last["time"]
                    await asyncio.sleep(1.5)
                    older=await feed.history_async(symbol,f,bars[0]["time"])
                    result["older_count"]=len(older)
                    times=[b["time"] for b in older+bars]
                    result["ordered"]=bool(older) and sorted(set(times))==times
                    result["ok"]=result["aggregate_ok"] and result["aligned"] and result["ordered"]
            except Limited:
                result["reason"]="rate_limit"
            except Exception:
                result["reason"]="history_error"
            passed+=int(result["ok"])
            print(json.dumps(result),flush=True)
    print(json.dumps({"component":"session_verify_done","passed":passed,"total":24}),flush=True)

@asynccontextmanager
async def lifespan(app):
    task=asyncio.create_task(check())
    yield
    task.cancel()
    await asyncio.gather(task,return_exceptions=True)
app=FastAPI(lifespan=lifespan,docs_url=None,redoc_url=None,openapi_url=None)
@app.get("/healthz")
async def health():
    return {"ok":True,"mode":"isolated-session-verification"}
