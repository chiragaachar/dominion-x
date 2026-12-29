"""Authenticated, durable Web Push delivery. No browser session is required."""

import asyncio
import base64
import json
import logging
import os
import re
from urllib.parse import urlsplit

import requests
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from pywebpush import WebPushException, webpush

log = logging.getLogger(__name__)
# Do not log capability URLs, subscription keys or provider response bodies.
for noisy in ("urllib3", "pywebpush", "py_vapid"):
    logging.getLogger(noisy).disabled = True


def b64(raw):
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def unb64(value):
    if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9_-]+={0,2}", value):
        raise ValueError("Invalid key")
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def public_key():
    secret = os.getenv("WEB_PUSH_VAPID_PRIVATE", "")
    if not secret or not os.getenv("ALERT_WORKER_SECRET"):
        return None
    try:
        key = ec.derive_private_key(
            int.from_bytes(unb64(secret), "big"), ec.SECP256R1()
        )
        return b64(
            key.public_key().public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)
        )
    except (ValueError, TypeError):
        return None


def endpoint_ok(endpoint):
    if (
        not isinstance(endpoint, str)
        or len(endpoint) > 2048
        or re.search(r"[\s\\]", endpoint)
    ):
        return False
    try:
        url = urlsplit(endpoint)
        host = url.hostname or ""
        return (
            url.scheme == "https"
            and url.port in (None, 443)
            and not url.username
            and not url.password
            and not url.fragment
            and bool(url.path.lstrip("/"))
            and (
                host
                in (
                    "fcm.googleapis.com",
                    "updates.push.services.mozilla.com",
                    "web.push.apple.com",
                    "push.services.mozilla.com",
                )
                or host.endswith(".push.apple.com")
                or host.endswith(".notify.windows.com")
            )
        )
    except ValueError:
        return False


def valid_subscription(data):
    if not isinstance(data, dict) or not endpoint_ok(data.get("endpoint")):
        return False
    try:
        keys = data["keys"]
        pub, auth = unb64(keys["p256dh"]), unb64(keys["auth"])
        ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), pub)
        return len(pub) == 65 and len(auth) == 16
    except (KeyError, TypeError, ValueError):
        return False


class NoRedirect(requests.Session):
    def post(self, url, **kwargs):
        # A compromised or malformed endpoint must not redirect to a private URL.
        return super().post(url, allow_redirects=False, **kwargs)


def price_message(message):
    match = re.fullmatch(
        r"(\w+) Price (above|below|touch|crossOver|crossUnder) ([\d.e+-]+) · ([\d.e+-]+)",
        message,
    )
    if not match:
        return message
    symbol, direction, level, actual = match.groups()
    digits = (
        2
        if symbol in ("BTCUSD", "ETHUSD")
        else 3
        if symbol.startswith(("XAU", "XAG")) or symbol.endswith("JPY")
        else 5
    )
    return f"{symbol} Price {direction} {float(level):.{digits}f} · {float(actual):.{digits}f}"


def send_job(job):
    sub = job.get("subscription")
    if not valid_subscription(sub):
        return "gone"
    try:
        tag = (
            "dx-" + str(job["notification"])
            if job["notification"] is not None
            else "dx-test-" + str(job["id"])
        )
        data = json.dumps({"body": price_message(job["body"]), "tag": tag, "url": "/"})
        with NoRedirect() as session:
            response = webpush(
                subscription_info=sub,
                data=data,
                vapid_private_key=os.environ["WEB_PUSH_VAPID_PRIVATE"],
                vapid_claims={"sub": "https://dominionx.vercel.app"},
                ttl=3600,
                timeout=8,
                content_encoding="aes128gcm",
                headers={"Urgency": "high"},
                requests_session=session,
            )
        return "sent" if 200 <= response.status_code < 300 else "failed"
    except WebPushException as exc:
        status = exc.response.status_code if exc.response is not None else 0
        if status in (404, 410):
            return "gone"
        return "retry" if status in (0, 408, 429) or status >= 500 else "failed"
    except requests.RequestException:
        return "retry"
    except Exception:
        return "failed"


class PushWorker:
    def __init__(self, rpc, enabled):
        self.rpc = rpc
        self.enabled = enabled
        self.accepted = 0
        self.errors = 0

    async def once(self):
        jobs = await self.rpc({"action": "claim"})
        if not isinstance(jobs, list):
            raise ValueError("Invalid push worker response")

        async def deliver(job):
            outcome = await asyncio.to_thread(send_job, job)
            await self.rpc(
                {
                    "action": "ack",
                    "job_id": job["id"],
                    "lease_id": job["lease"],
                    "outcome": outcome,
                }
            )
            if outcome == "sent":
                self.accepted += 1
            elif outcome not in ("gone",):
                self.errors += 1

        await asyncio.gather(*(deliver(job) for job in jobs))
        return bool(jobs)

    async def run(self):
        while True:
            busy = False
            if self.enabled():
                try:
                    busy = await self.once()
                except Exception:
                    self.errors += 1
                    # Leases expire, allowing a later worker to retry.
                    log.warning("Push queue temporarily unavailable")
            await asyncio.sleep(1 if busy else 5)
