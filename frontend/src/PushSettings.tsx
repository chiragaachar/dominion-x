"use client";
import { useEffect, useState } from "react";
import { get, post } from "./cloud";

type DeviceStatus = {
  active: boolean;
  testState?: string;
  conflict?: boolean;
  limit?: boolean;
  limited?: boolean;
};

function supported() {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}
async function registration() {
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (!existing) await navigator.serviceWorker.register("/sw.js");
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(Error("Service worker unavailable")), 10000),
    ),
  ]);
}
async function current() {
  if (!supported()) return null;
  const r = await navigator.serviceWorker.getRegistration("/");
  return r?.pushManager.getSubscription() ?? null;
}
function command(action: string, sub: PushSubscription): Promise<DeviceStatus> {
  return post("/push/device", { action, device: sub.toJSON() });
}
export async function unsubscribeLocal() {
  try {
    const sub = await current();
    if (sub) await sub.unsubscribe();
  } catch {}
}
export async function disablePush() {
  const sub = await current();
  if (!sub) return;
  try {
    await command("disable", sub);
  } finally {
    await sub.unsubscribe();
  }
}
function publicBytes(encoded: string) {
  const raw = atob(
    encoded
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .padEnd(Math.ceil(encoded.length / 4) * 4, "="),
  );
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
export function PushSettings() {
  const [state, setState] = useState<DeviceStatus | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [available, setAvailable] = useState(false);
  const [canPush, setCanPush] = useState(false);
  useEffect(() => {
    let alive = true;
    async function refresh() {
      if (!supported()) return;
      setCanPush(true);
      try {
        const [{ publicKey }, sub] = await Promise.all([
          get("/push/config"),
          current(),
        ]);
        if (!alive) return;
        setAvailable(Boolean(publicKey));
        const data =
          sub && Notification.permission === "granted"
            ? await command("status", sub)
            : { active: false };
        if (alive) setState(data);
      } catch {
        if (alive) {
          setAvailable(false);
          setState(null);
        }
      }
    }
    void refresh();
    const timer = setInterval(refresh, 5000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  async function run(action: "enable" | "disable" | "test") {
    setBusy(true);
    setMessage("");
    try {
      if (action === "enable") {
        // The permission prompt must occur directly in the user's click.
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setMessage(
            "Allow notifications in your browser or phone settings to receive alerts.",
          );
          return;
        }
        const { publicKey } = await get("/push/config");
        if (!publicKey) throw Error("Push unavailable");
        const r = await registration();
        let sub = await r.pushManager.getSubscription();
        const key = publicBytes(publicKey);
        if (sub) {
          const previous = sub.options.applicationServerKey;
          if (
            previous &&
            Array.from(new Uint8Array(previous)).join() !==
              Array.from(key).join()
          ) {
            await sub.unsubscribe();
            sub = null;
          }
        }
        sub ??= await r.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: key,
        });
        let result = await command("enable", sub);
        if (result.conflict) {
          await sub.unsubscribe();
          sub = await r.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: key,
          });
          result = await command("enable", sub);
        }
        setState(result);
        if (!result.active) {
          await sub.unsubscribe();
          setMessage(
            result.limit
              ? "Device limit reached (10 devices)."
              : "Could not register this device. Try again.",
          );
        } else
          setMessage(
            "This device can receive alerts when Dominion X is closed.",
          );
      } else if (action === "disable") {
        await disablePush();
        setState({ active: false });
        setMessage("Push notifications disabled on this device.");
      } else {
        const sub = await current();
        if (!sub) throw Error("Not subscribed");
        const result = await command("test", sub);
        setState(result);
        setMessage(
          result.limited
            ? "Wait one minute between tests."
            : result.active
              ? "Test queued for 15 seconds from now. Close the app to check delivery."
              : "Enable this device first.",
        );
      }
    } catch {
      setMessage(
        "Could not complete this action. Check notification permission and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-label="Web Push">
      <h3>Mobile &amp; device notifications</h3>
      <p>
        Receive alerts even when the website is closed. On iPhone, install
        Dominion X to the Home Screen first.
      </p>
      {!canPush ? (
        <p>Web Push unavailable in this browser.</p>
      ) : (
        <>
          <p role="status">
            {state?.active
              ? "Push enabled on this device"
              : available
                ? "Push not enabled on this device"
                : "Push service unavailable"}
          </p>
          <div className="row">
            <button
              type="button"
              disabled={busy || (!available && !state?.active)}
              onClick={() => void run(state?.active ? "disable" : "enable")}
            >
              {state?.active ? "Disable push" : "Enable push notifications"}
            </button>
            {state?.active && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void run("test")}
              >
                Send test notification
              </button>
            )}
          </div>
          {state?.active && state.testState && <p>Test: {state.testState}</p>}
        </>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
