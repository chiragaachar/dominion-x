"""Signed read-only transport retained from ICT Dominions Exness Lab 1.4."""

import base64
import hashlib
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from email.utils import parsedate_to_datetime

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey


def b64(value):
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode("ascii")


def signing_key(value):
    value = value.strip().replace("\\n", "\n")
    if value.startswith("-----BEGIN PRIVATE KEY-----"):
        key = serialization.load_pem_private_key(value.encode(), password=None)
        if not isinstance(key, Ed25519PrivateKey):
            raise ValueError("Expected Ed25519 key")
        return key
    if not re.fullmatch(r"[0-9a-fA-F]{128}", value):
        raise ValueError(
            "Expected 128 hexadecimal characters or complete single-line PEM"
        )
    raw = bytes.fromhex(value)
    key = Ed25519PrivateKey.from_private_bytes(raw[:32])
    if (
        key.public_key().public_bytes(
            serialization.Encoding.Raw, serialization.PublicFormat.Raw
        )
        != raw[32:]
    ):
        raise ValueError("Private key does not match public half")
    return key


def origin(value):
    u = urllib.parse.urlsplit(value)
    if not (
        u.scheme == "https"
        and u.hostname
        and not u.username
        and not u.password
        and not u.port
        and u.path in ("", "/")
        and not u.query
        and not u.fragment
        and re.fullmatch(r"(?:[a-z0-9-]+\.)*exness(?:-api)?\.com", u.hostname)
    ):
        raise ValueError("Unexpected Exness HTTPS origin")
    return "https://" + u.hostname


def headers(api_key, key, path, timestamp=None):
    if timestamp is None:
        timestamp = time.time_ns() // 1_000_000
    payload = dict(
        api_key=api_key,
        idempotency_key="",
        timestamp=timestamp,
        sign_version=1,
        method="GET",
        path=path,
        body_hash=b64(hashlib.sha256(b"").digest()),
    )
    raw = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode()
    return {
        "EXN-API-KEY": api_key,
        "EXN-IDEMPOTENCY-KEY": "",
        "EXN-TIMESTAMP": str(timestamp),
        "EXN-SIGN-VERSION": "1",
        "EXN-DATA": b64(raw),
        "EXN-SIGN": b64(key.sign(raw)),
        "User-Agent": "ICT-Dominions-Cloud-Python/1.0",
    }


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, hdrs, newurl):
        return None


def get(host, path, api_key, key, *, clock_offset_ms=0):
    # Build the transport before signing, and sign the exact transmitted selector.
    opener = urllib.request.build_opener(NoRedirect)
    req = urllib.request.Request(origin(host) + path, method="GET")
    start = time.monotonic()
    sent = time.time_ns() // 1_000_000
    for name, value in headers(
        api_key, key, req.selector, sent + clock_offset_ms
    ).items():
        req.add_header(name, value)
    try:
        with opener.open(req, timeout=15) as res:
            data = json.load(res)
    except urllib.error.HTTPError as exc:
        # The HTTPS peer's Date is a coarse clock hint, not a candle timestamp.
        # Accept only fast responses with a plausible, bounded clock difference.
        elapsed = time.monotonic() - start
        try:
            date = parsedate_to_datetime(exc.headers["Date"])
            if date.tzinfo and elapsed <= 2:
                offset = round(date.timestamp() * 1000 + 500 - sent - elapsed * 500)
                if abs(offset) <= 120_000:
                    exc.exness_clock_offset_ms = offset
        except (AttributeError, KeyError, TypeError, ValueError, OverflowError):
            pass
        raise
    return data, round((time.monotonic() - start) * 1000)


def error_code(data):
    if isinstance(data, dict):
        v = data.get("error_code", data.get("code", data.get("error_message")))
        if (
            isinstance(v, int)
            or isinstance(v, str)
            and re.fullmatch(r"[A-Z0-9_]{1,60}", v)
        ):
            return v
    return "not supplied"
