import asyncio
import json

import http_ece
import requests
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

import push


def key():
    return ec.generate_private_key(ec.SECP256R1())


def sub_for(private):
    return {
        "endpoint": "https://fcm.googleapis.com/fcm/send/isolated-test",
        "keys": {
            "p256dh": push.b64(
                private.public_key().public_bytes(
                    Encoding.X962, PublicFormat.UncompressedPoint
                )
            ),
            "auth": push.b64(b"a" * 16),
        },
    }


def job_for(private):
    return {
        "id": 1,
        "lease": "lease",
        "notification": 43,
        "body": "XAUUSD Price above 1 · 3561.767",
        "subscription": sub_for(private),
    }


def test_provider_encryption_signing_and_no_redirect(monkeypatch):
    receiver = key()
    vapid = key()
    monkeypatch.setenv("ALERT_WORKER_SECRET", "isolated-test")
    monkeypatch.setenv(
        "WEB_PUSH_VAPID_PRIVATE",
        push.b64(vapid.private_numbers().private_value.to_bytes(32, "big")),
    )
    assert push.public_key() == push.b64(
        vapid.public_key().public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)
    )
    observed = []

    def post(self, url, **kwargs):
        assert kwargs["allow_redirects"] is False
        assert url == sub_for(receiver)["endpoint"]
        headers = kwargs["headers"]
        assert headers["authorization"].startswith("vapid ")
        assert headers["content-encoding"] == "aes128gcm"
        assert headers["ttl"] == "3600" or headers["ttl"] == 3600
        encrypted = kwargs["data"]
        assert b"XAUUSD" not in encrypted
        clear = http_ece.decrypt(
            encrypted, private_key=receiver, auth_secret=b"a" * 16, version="aes128gcm"
        )
        observed.append(json.loads(clear))
        response = requests.Response()
        response.status_code = 201
        response._content = b""
        return response

    monkeypatch.setattr(requests.Session, "post", post)
    assert push.send_job(job_for(receiver)) == "sent"
    assert observed == [
        {"body": "XAUUSD Price above 1.000 · 3561.767", "tag": "dx-43", "url": "/"}
    ]


def test_validation_and_provider_failure(monkeypatch):
    receiver = key()
    sub = sub_for(receiver)
    assert push.valid_subscription(sub)
    for url in (
        "http://fcm.googleapis.com/a",
        "https://127.0.0.1/a",
        "https://fcm.googleapis.com.evil.invalid/a",
        "https://fcm.googleapis.com@evil.invalid/a",
        "https://fcm.googleapis.com:123/a",
        "https://fcm.googleapis.com/a#x",
    ):
        assert not push.endpoint_ok(url)
    assert not push.valid_subscription(
        {**sub, "keys": {"p256dh": "bad", "auth": "bad"}}
    )
    monkeypatch.setenv("WEB_PUSH_VAPID_PRIVATE", "isolated-test")
    for code, expected in (
        (404, "gone"),
        (410, "gone"),
        (429, "retry"),
        (503, "retry"),
        (403, "failed"),
        (302, "failed"),
    ):

        def send(**kwargs):
            response = requests.Response()
            response.status_code = code
            raise push.WebPushException("test", response=response)

        monkeypatch.setattr(push, "webpush", send)
        assert push.send_job(job_for(receiver)) == expected


def test_background_worker_acks_database_leases_without_clients(monkeypatch):
    calls = []
    jobs = [job_for(key()), {**job_for(key()), "id": 2}]

    async def rpc(args):
        calls.append(args)
        return jobs if args["action"] == "claim" else True

    monkeypatch.setattr(
        push, "send_job", lambda job: "sent" if job["id"] == 1 else "retry"
    )
    worker = push.PushWorker(rpc, lambda: True)
    assert asyncio.run(worker.once())
    assert calls[0] == {"action": "claim"}
    assert sorted((a["job_id"], a["outcome"]) for a in calls[1:]) == [
        (1, "sent"),
        (2, "retry"),
    ]
    assert worker.accepted == 1 and worker.errors == 1
