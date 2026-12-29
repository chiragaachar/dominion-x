import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import assert from "node:assert/strict";
import { test } from "node:test";

test("service worker displays server push without any open browser tabs, then opens the app on tap", async () => {
  const handlers: Record<string, (event: any) => void> = {};
  const shown: unknown[] = [];
  const opened: string[] = [];
  const self = {
    addEventListener: (name: string, fn: (event: any) => void) => {
      handlers[name] = fn;
    },
    registration: {
      showNotification: async (title: string, options: unknown) =>
        shown.push({ title, options }),
    },
    clients: {
      matchAll: async () => [],
      openWindow: async (url: string) => opened.push(url),
    },
    location: { origin: "https://dominionx.vercel.app" },
  };
  runInNewContext(readFileSync("public/sw.js", "utf8"), { self, URL });
  let waiting: Promise<unknown> = Promise.resolve();
  const waitUntil = (promise: Promise<unknown>) => {
    waiting = promise;
  };
  handlers.push({
    data: {
      json: () => ({
        body: "XAUUSD above 3560.000",
        tag: "dx-12",
        url: "https://evil.invalid",
      }),
    },
    waitUntil,
  });
  await waiting;
  const notification = JSON.parse(JSON.stringify(shown[0]));
  assert.equal(notification.title, "Dominion X");
  assert.equal(notification.options.body, "XAUUSD above 3560.000");
  assert.equal(notification.options.tag, "dx-12");
  assert.equal(notification.options.data.url, "/");
  handlers.notificationclick({ notification: { close() {} }, waitUntil });
  await waiting;
  assert.deepEqual(opened, ["/"]);
});
