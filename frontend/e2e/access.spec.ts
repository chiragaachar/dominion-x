import { readFileSync } from "node:fs";
import { test, expect, Page } from "@playwright/test";
import { chartTypes } from "../src/appearance";
import { frames, symbols } from "../src/domain";
import { toolGroups, anchorCount, strokes, freePaths } from "../src/toolkit";
const profile = {
  id: "00000000-0000-4000-8000-000000000003",
  role: "member",
  email: "test@example.invalid",
  status: "approved",
  can_alert: true,
  can_share: true,
  registered: "2026-12-01T00:00:00Z",
};
const time = (Date.now() / 1000) | 0;
type Workspace = { body?: Record<string, unknown>; rev: number };
async function fixture(
  page: Page,
  status = "approved",
  mode:
    | "minute-study"
    | "pine-live"
    | "drawing"
    | "closed"
    | "delayed"
    | "unavailable"
    | "multi"
    | "admin"
    | "precision"
    | "watch" = "closed",
  storage: Workspace = { rev: 0 },
) {
  let sendPrice: ((price: number, stamp: number) => void) | undefined;
  let requests = 0,
    sourceReads = 0;
  const applicant = {
    ...profile,
    id: "00000000-0000-4000-8000-000000000004",
    status: "pending",
    email: "member@example.invalid",
  };
  const liveStamp = Date.now() - 500;
  let resume!: () => void;
  const waiting = new Promise<void>((resolve) => {
    resume = resolve;
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.stack || e.message));
  await page.route("https://test-dx.supabase.co/**", async (route) => {
    const r = route.request(),
      path = new URL(r.url()).pathname;
    let result: unknown = [];
    if (path === "/auth/v1/token")
      result = {
        access_token: "isolated-test",
        refresh_token: "test",
        expires_in: 3600,
        token_type: "bearer",
        user: {
          id: profile.id,
          email: profile.email,
          app_metadata: {},
          user_metadata: {},
          aud: "authenticated",
          created_at: new Date().toISOString(),
        },
      };
    if (path.endsWith("/profiles")) {
      result = [{ ...profile, status }];
      if (mode === "admin") {
        const admin = { ...profile, role: "admin" };
        const params = new URL(r.url()).searchParams;
        if (r.method() === "PATCH") {
          expect(params.get("id")).toBe("eq." + applicant.id);
          expect(params.get("role")).toBe("eq.member");
          expect(r.postDataJSON()).not.toHaveProperty("role");
          Object.assign(applicant, r.postDataJSON());
          result = [applicant];
        } else result = params.has("id") ? [admin] : [applicant, admin];
      }
    }
    if (path.endsWith("/workspaces")) {
      if (["POST", "PATCH"].includes(r.method())) {
        if (r.method() === "POST" && storage.rev)
          return route.fulfill({
            status: 409,
            json: { code: "23505", message: "Conflict" },
          });
        if (
          r.method() === "PATCH" &&
          new URL(r.url()).searchParams.get("revision") !== "eq." + storage.rev
        )
          return route.fulfill({ json: [] });
        storage.body = r.postDataJSON().body;
        storage.rev++;
      }
      result = storage.body
        ? [{ revision: storage.rev, body: storage.body }]
        : [];
    }
    await route.fulfill({ json: result });
  });
  await page.routeWebSocket("wss://test-dx.example/**", (ws) => {
    if (mode === "pine-live") {
      sendPrice = (price, stamp) =>
        ws.send(
          JSON.stringify({
            states: { XAUUSD: "Live" },
            quotes: [{ symbol: "XAUUSD", digits: 2, stamp, price }],
            previous: {},
          }),
        );
      ws.onMessage(() =>
        ws.send(
          JSON.stringify({
            states: { XAUUSD: "Market closed" },
            quotes: [],
            previous: {},
          }),
        ),
      );
      return;
    }
    if (mode === "watch") {
      // Isolated browser data exercises narrow columns and variable precision.
      const quotes = symbols.map((symbol) => {
        const i = symbols.filter((s) => s !== "XAUUSD247").indexOf(symbol);
        return {
          symbol,
          stamp: liveStamp,
          price:
            symbol === "XAUUSD247"
              ? 122.45
              : i === 2
                ? 112345.67
                : i < 4
                  ? 121.03 + i
                  : 1.01234 + i / 100,
          ask: i === 0 ? 121.05 : undefined,
          digits: i < 4 ? 2 : 5,
        };
      });
      ws.onMessage(() =>
        ws.send(
          JSON.stringify({
            quotes,
            screen: {
              XAUUSD: { rsi: 55.2, atr: 4.5, day: time - 86400 },
              XAGUSD: { rsi: 48, day: time - 86400 },
            },
            states: Object.fromEntries(symbols.map((s) => [s, "Live"])),
            previous: Object.fromEntries(
              quotes.map(({ symbol, price }) => {
                const i = symbols
                  .filter((s) => s !== "XAUUSD247")
                  .indexOf(symbol);
                return [
                  symbol,
                  i === 2
                    ? 110000
                    : price + (i % 2 ? 0.001 : -0.002) * (i < 4 ? 1000 : 1),
                ];
              }),
            ),
          }),
        ),
      );
      return;
    }
    ws.onMessage(() =>
      ws.send(
        JSON.stringify({
          states: {
            XAUUSD:
              mode === "delayed"
                ? "Live"
                : mode === "unavailable"
                  ? "Market data unavailable"
                  : "Market closed",
          },
          quotes:
            mode === "delayed"
              ? [
                  {
                    stamp: liveStamp,
                    price: 144.33,
                    digits: 2,
                    symbol: "XAUUSD",
                    bar: {
                      time: Math.floor(liveStamp / 1000),
                      open: 123,
                      high: 160.7,
                      low: 118,
                      close: 144.33,
                    },
                  },
                ]
              : [],
          previous: {},
        }),
      ),
    );
  });
  await page.route("https://test-dx.example/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/alerts/status") {
      return route.fulfill({
        json: { worker: "Monitoring", states: { XAUUSD: "Live" } },
      });
    }
    if (mode === "admin" && url.pathname === "/admin/health") {
      return route.fulfill({
        json: {
          backend: "Online",
          upstream: "Market data unavailable",
          distribution: false,
          checkedAt: Date.now(),
          connections: 1,
          symbols: {},
          freshCount: 0,
          historySymbols: [],
          received: {},
          states: {},
          reconnects: 0,
          gaps: 0,
          alertErrors: 0,
          alertQueue: 0,
          notificationQueue: 0,
        },
      });
    }
    if (mode === "admin")
      return route.fulfill({ status: 503, json: { detail: "Unavailable" } });
    const query = url.searchParams;
    const until = query.get("before");
    requests++;
    if (mode === "unavailable" && requests === 1)
      return route.fulfill({ status: 503, json: { detail: "Unavailable" } });
    if (mode === "delayed" && !until) {
      await waiting;
      return route.fulfill({
        json: {
          digits: 2,
          bars: [
            {
              time: Math.floor(liveStamp / 900000) * 900,
              open: 111,
              high: 133,
              low: 101,
              close: 119,
            },
          ],
        },
      });
    }
    if (mode === "minute-study" && query.get("interval") === "1m" && until) {
      sourceReads++;
      return route.fulfill({
        json: {
          digits: 2,
          bars: Array.from({ length: 320 }, (_, i) => ({
            time: Number(until) - (320 - i) * 60,
            open: 119,
            high: 119.25,
            low: 118.75,
            close: 119,
          })),
        },
      });
    }
    if (mode === "multi" && query.get("interval") === "1h") {
      sourceReads++;
      const end = Number(until);
      return route.fulfill({
        json: {
          digits: 2,
          bars: Array.from({ length: 200 }, (_, i) => ({
            time: end - (200 - i) * 3600,
            open: 111,
            high: 115,
            low: 109,
            close: 110 + i / 100,
          })),
        },
      });
    }
    const bars = until
      ? []
      : Array.from({ length: 320 }, (_, i) => {
          const open = 110 + Math.sin(i / 6) * 2 + i / 30,
            close = open + Math.cos(i / 3) * 0.6;
          return {
            time:
              (Math.floor(
                (mode === "minute-study"
                  ? Date.UTC(2025, 6, 1, 21) / 1000
                  : time) / 900,
              ) -
                320 +
                i) *
              900,
            open,
            high: Math.max(open, close) + 0.3,
            low: Math.min(open, close) - 0.3,
            ...(mode === "drawing" ? { volume: 100 + i } : {}),
            close,
          };
        });
    await route.fulfill({
      json: { bars, digits: mode === "precision" ? 5 : 2 },
    });
  });
  await page.goto("/");
  await page.getByPlaceholder("you@example.com").fill(profile.email);
  await page.getByPlaceholder("Enter your password").fill("isolated-test");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  return {
    errors,
    body: () => storage.body,
    requests: () => requests,
    sourceReads: () => sourceReads,
    tick: (price: number, stamp: number) => sendPrice!(price, stamp),
    resume,
  };
}
test("access, verification form and phone", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Welcome back")).toBeVisible();
  if (process.env.DX_SHOTS)
    await page.screenshot({ animations: "disabled", path: "../../access.png" });
  await page.getByText("Request access").click();
  await expect(page.getByPlaceholder("At least 10 characters")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByText("Back to sign in").click();
  await page.getByText("Forgot password?").click();
  await expect(page.getByText("Send reset link")).toBeVisible();
});
test("pending account cannot load terminal", async ({ page }) => {
  const t = await fixture(page, "pending");
  await expect(page.getByText("Approval pending")).toBeVisible();
  await expect(page.locator(".charts")).toHaveCount(0);
  expect(t.errors).toEqual([]);
});
test("chart tools, workspace sync, indicators, replay and mobile", async ({
  page,
}) => {
  const t = await fixture(page);
  await expect(page.locator(".ohlc")).toBeVisible();
  await expect(page.getByTitle("Administration")).toHaveCount(0);
  await page.getByTitle("Trend line", { exact: true }).click();
  const box = await page.locator(".ink").boundingBox();
  expect(box?.width).toBeGreaterThan(200);
  await page.mouse.move(box!.x + 70, box!.y + 80);
  await page.mouse.down();
  await page.mouse.move(box!.x + 220, box!.y + 150, { steps: 5 });
  await page.mouse.up();
  await expect
    .poll(() => JSON.stringify(t.body() || {}))
    .toContain("Trend line");
  await page.getByTitle("Indicators", { exact: true }).click();
  await page.getByText("RSI", { exact: true }).click();
  await expect(page.locator(".plotNote")).toContainText("RSI");
  await page.getByTitle("Close", { exact: true }).click();
  await page.locator('select[title="Chart type"]').selectOption("Line");
  await page.locator('select[title="Chart type"]').selectOption("Heikin Ashi");
  await page.getByTitle("Layout", { exact: true }).click();
  await page.getByText("2 charts", { exact: true }).click();
  await expect(page.locator(".chart")).toHaveCount(2);
  await page.getByTitle("Layout", { exact: true }).click();
  await page.getByText("1 chart", { exact: true }).click();
  await page.getByTitle("Replay").click();
  await page.getByText("Pick a candle").click();
  await page.locator(".surface").click({ position: { x: 320, y: 140 } });
  await expect(page.getByTitle("Step", { exact: true })).toBeVisible();
  await page.getByTitle("Step", { exact: true }).click();
  await expect(page.locator("progress")).toHaveAttribute("value", "2");
  await page.getByText("Exit", { exact: true }).click();
  await expect(page.locator(".ohlc")).toBeVisible();
  if (process.env.DX_SHOTS)
    await page.screenshot({
      animations: "disabled",
      path: "../../workspace.png",
    });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTitle("Indicators", { exact: true })).toBeVisible();
  await page.getByTitle("Watchlist", { exact: true }).click();
  await page.getByTitle("Watchlist", { exact: true }).click();
  if (process.env.DX_SHOTS)
    await page.screenshot({ animations: "disabled", path: "../../mobile.png" });
  expect(t.errors).toEqual([]);
});
test("confirmation resend is user initiated and keeps the terminal locked", async ({
  page,
}) => {
  let calls = 0;
  await page.route(
    "https://test-dx.supabase.co/auth/v1/resend**",
    async (route) => {
      const data = route.request().postDataJSON();
      expect(data.type).toBe("signup");
      expect(data.email).toBe(profile.email);
      calls++;
      await route.fulfill({ json: {} });
    },
  );
  await page.goto("/");
  await page.getByText("Resend confirmation email").click();
  expect(calls).toBe(0);
  await page.getByPlaceholder("you@example.com").fill(profile.email);
  await page
    .getByRole("button", { name: "Resend confirmation", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("check your inbox");
  expect(calls).toBe(1);
  await expect(page.locator(".charts")).toHaveCount(0);
});

test("live quote survives a slower historical response", async ({ page }) => {
  const t = await fixture(page, "approved", "delayed");
  await expect(page.locator(".ohlc")).toContainText("144.33");
  t.resume();
  await expect(page.locator(".ohlc strong")).toHaveText([
    "111.000",
    "160.700",
    "101.000",
    "144.330",
  ]);
  await expect(page.locator(".legend")).toContainText("Live");
  expect(t.errors).toEqual([]);
});

test("unavailable history shows no prices and recovers from a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const t = await fixture(page, "approved", "unavailable");
  await expect(page.locator(".empty strong")).toHaveText(
    "Market data unavailable",
  );
  await expect(page.locator(".ohlc")).toHaveCount(0);
  await expect(page.getByTitle("More tools")).toBeInViewport();
  if (process.env.DX_SHOTS)
    await page.screenshot({ animations: "disabled", path: "../../empty.png" });
  await page.getByTitle("More tools").click();
  await expect(page.getByTitle("Screenshot")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Retry history" }).click();
  await expect(page.locator(".ohlc")).toBeVisible();
  expect(t.requests()).toBeGreaterThanOrEqual(2);
  expect(t.errors).toEqual([]);
});

test("retrying older history requests the failed page and clears the warning at the end", async ({
  page,
}) => {
  const t = await fixture(page);
  await expect(page.locator(".ohlc")).toBeVisible();
  const cursors: (string | null)[] = [];
  await page.route("https://test-dx.example/history?**", async (route) => {
    const cursor = new URL(route.request().url()).searchParams.get("before");
    cursors.push(cursor);
    if (!cursor) return route.fallback();
    if (cursors.length === 1)
      return route.fulfill({ status: 503, json: { detail: "Unavailable" } });
    return route.fulfill({ json: { bars: [] } });
  });
  await page.getByTitle("Fit loaded history").click();
  const retry = page.getByRole("button", {
    name: "History unavailable · Retry",
  });
  await expect(retry).toBeVisible();
  await retry.click();
  await expect.poll(() => cursors.length).toBeGreaterThanOrEqual(2);
  expect(cursors[0]).toBeTruthy();
  expect(cursors[1]).toBe(cursors[0]);
  await expect(retry).toHaveCount(0);
  await expect(page.locator(".ohlc")).toBeVisible();
  expect(t.errors).toEqual([]);
});

test("reconnecting repairs the missed candle close without erasing the new live price", async ({
  page,
}) => {
  const boundary = (Math.floor(time / 900) + 1) * 900;
  const first = (boundary - 1) * 1000;
  await page.clock.setFixedTime(new Date(first));
  const t = await fixture(page, "approved", "pine-live");
  await expect(page.locator(".ohlc")).toBeVisible();
  t.tick(133, first);
  await expect(page.locator(".ohlc")).toContainText("133.000");
  const later = (boundary + 30) * 1000;
  await page.clock.setFixedTime(new Date(later));
  await expect(page.locator(".legend")).toContainText("Market closed");
  await page.route("https://test-dx.example/history?**", (route) =>
    route.fulfill({
      json: {
        bars: [
          { time: boundary - 900, open: 131, high: 135, low: 130, close: 134 },
          { time: boundary, open: 137, high: 141, low: 136, close: 140 },
        ],
      },
    }),
  );
  t.tick(145, later);
  await expect(page.locator(".ohlc strong")).toHaveText([
    "137.000",
    "145.000",
    "136.000",
    "145.000",
  ]);
  await page
    .locator(".surface")
    .click({ button: "right", position: { x: 330, y: 170 } });
  await page.getByText("Table view", { exact: true }).click();
  await expect(
    page.locator(".tableScroll tbody tr").nth(1).locator("td").nth(4),
  ).toHaveText("134.000");
  expect(t.errors).toEqual([]);
});

test("eight charts, chart export, and Ichimoku fill", async ({ page }) => {
  const t = await fixture(page);
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.getByTitle("Layout", { exact: true }).click();
  await page.getByText("8 charts", { exact: true }).click();
  await expect(page.locator(".chart .ohlc")).toHaveCount(8);
  await page.getByTitle("Layout", { exact: true }).click();
  await page.getByText("1 chart", { exact: true }).click();
  await page.getByTitle("Indicators").click();
  await page.getByText("Ichimoku Cloud", { exact: true }).click();
  await page.getByTitle("Close", { exact: true }).click();
  await expect
    .poll(() =>
      page.locator(".ink").evaluate((c: HTMLCanvasElement) => {
        const pixels = c
          .getContext("2d")!
          .getImageData(0, 0, c.width, c.height).data;
        return pixels.some((v, i) => i % 4 === 3 && v > 0);
      }),
    )
    .toBe(true);
  if (process.env.DX_SHOTS)
    await page.screenshot({ animations: "disabled", path: "../../cloud.png" });
  const started = page.waitForEvent("download");
  await page.getByTitle("Screenshot").click();
  const download = await started;
  expect(download.suggestedFilename()).toBe("XAUUSD-15m.png");
  expect(await download.failure()).toBeNull();
  expect(t.errors).toEqual([]);
});

test("replay reuses completed indicator history through speed changes and restart", async ({
  page,
}) => {
  const t = await fixture(page, "approved", "multi");
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.getByTitle("Indicators", { exact: true }).click();
  await page.getByText("SMA", { exact: true }).click();
  await page
    .getByRole("combobox", { name: "Interval", exact: true })
    .selectOption("1h");
  await page.getByTitle("Close", { exact: true }).click();
  await expect.poll(t.sourceReads).toBeGreaterThan(0);
  await page.getByTitle("Replay").click();
  await page.getByText("Pick a candle").click();
  await page.locator(".surface").click({ position: { x: 320, y: 140 } });
  const when = page.locator(".playback time");
  await expect(when).toBeVisible();
  const initial = await when.innerText();
  await expect.poll(t.sourceReads).toBeGreaterThanOrEqual(2);
  const reads = t.sourceReads();
  for (const speed of ["0.5", "1", "2", "5", "10", "20"]) {
    await page.getByLabel("Speed").selectOption(speed);
    await page.getByTitle("Step", { exact: true }).click();
  }
  await expect(page.locator("progress")).toHaveAttribute("value", "7");
  await expect(when).not.toHaveText(initial);
  await page.getByTitle("Restart").click();
  await expect(when).toHaveText(initial);
  await expect(page.locator("progress")).toHaveAttribute("value", "1");
  expect(t.sourceReads()).toBe(reads);
  expect(t.errors).toEqual([]);
});

test("administrator can inspect availability and manage only member profiles", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const t = await fixture(page, "approved", "admin");
  await page.getByTitle("More tools").click();
  await page.getByTitle("Administration", { exact: true }).click();
  const panel = page.locator(".panel");
  await expect(panel.locator(".monitor")).toContainText("Community data Off");
  await expect(panel.locator(".healthStats b")).toHaveText([
    "0/12",
    "0/12",
    "0/12",
  ]);
  await panel.getByText("Instrument status").click();
  await expect(panel.locator("tbody tr")).toHaveCount(12);
  await expect(panel.locator("tbody tr").first()).toContainText("Unavailable");
  await panel.getByText("Instrument status").click();
  await expect(
    panel.getByRole("button", { name: "Approve", exact: true }),
  ).toHaveCount(1);
  if (process.env.DX_SHOTS)
    await page.screenshot({ animations: "disabled", path: "../../admin.png" });
  await panel.getByLabel("Membership status").selectOption("pending");
  await panel.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(panel.getByText("No matching members")).toBeVisible();
  await panel.getByLabel("Membership status").selectOption("All");
  await panel.getByLabel("Find member").fill("member@");
  await expect(panel.getByText("member@example.invalid")).toBeVisible();
  await expect(panel.getByText("test@example.invalid")).toHaveCount(0);
  await panel.getByRole("button", { name: "Suspend" }).click();
  await panel.getByRole("button", { name: "Restore" }).click();
  await expect(panel.getByText(/member · approved/)).toBeVisible();
  await panel.getByRole("checkbox", { name: "Sharing" }).click();
  await expect(
    panel.getByRole("checkbox", { name: "Sharing" }),
  ).not.toBeChecked();
  await panel.getByRole("button", { name: "Reject" }).click();
  await expect(panel.getByText(/member · rejected/)).toBeVisible();
  expect(t.errors).toEqual([]);
});

test("two independent sessions combine changes and resolve overlapping edits", async ({
  page,
  browser,
  baseURL,
}) => {
  const storage: Workspace = { rev: 0 };
  const second = await browser.newPage({ baseURL });
  try {
    const [a, b] = await Promise.all([
      fixture(page, "approved", "closed", storage),
      fixture(second, "approved", "closed", storage),
    ]);
    for (const view of [page, second])
      await expect(view.locator(".ohlc")).toBeVisible();
    const name = async (view: Page, s: string) => {
      await view.getByTitle("Profile", { exact: true }).click();
      await view.getByLabel("Display name").fill(s);
      await view.getByTitle("Close", { exact: true }).click();
    };
    await name(page, "Device A");
    await expect.poll(() => storage.rev).toBe(1);
    await second.getByTitle("Chart type").selectOption("Line");
    await expect.poll(() => storage.rev).toBe(2);
    expect(storage.body?.displayName).toBe("Device A");
    await name(second, "Device B");
    await expect.poll(() => storage.rev).toBe(3);
    await name(page, "Revised");
    await expect(
      page.getByText("Review changes", { exact: true }),
    ).toBeVisible();
    // An additional edit must not clear the conflict or overwrite the other session.
    await name(page, "Revised again");
    await page.getByText("Review changes", { exact: true }).click();
    await expect(page.locator(".panel li")).toHaveText("display name");
    expect(storage.rev).toBe(3);
    await page.getByText("Keep this device’s changes").click();
    await expect.poll(() => storage.rev).toBe(4);
    expect(storage.body?.displayName).toBe("Revised again");
    await expect(page.getByTitle("Chart type")).toHaveValue("Line");
    await expect(page.locator("footer")).toContainText("Synced");
    expect([...a.errors, ...b.errors]).toEqual([]);
  } finally {
    await second.close();
  }
});

test("chart toolbar searches, sorts, changes intervals and edits studies", async ({
  page,
}) => {
  const t = await fixture(page);
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.getByTitle("Sort by Symbol").click();
  await expect(page.locator(".instrument").first()).toContainText("XAGUSD");
  await page.getByTitle("Symbol search", { exact: true }).click();
  const search = page.getByRole("searchbox", { name: "Search symbols" });
  await expect(search).toBeFocused();
  await expect(page.locator(".symbolRows button")).toHaveCount(12);
  if (process.env.DX_SHOTS)
    await page.screenshot({
      animations: "disabled",
      path: "../../symbols.png",
    });
  await page.getByRole("dialog").getByText("Metals", { exact: true }).click();
  await expect(page.locator(".symbolRows button")).toHaveCount(3);
  await search.press("ArrowDown");
  await search.press("Enter");
  await expect(page.locator(".legend b")).toHaveText("XAGUSD");
  await page.keyboard.type("btc");
  await expect(page.locator(".symbolRows button")).toHaveCount(1);
  await search.press("Enter");
  await expect(page.locator(".legend b")).toHaveText("BTCUSD");
  await page.getByTitle("Intervals", { exact: true }).click();
  await page.getByRole("button", { name: "5 minutes", exact: true }).click();
  await expect(page.locator(".venue")).toContainText("5m");
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.locator(".plot").hover();
  await page.getByTitle("Zoom in", { exact: true }).click();
  await page.getByTitle("Reset view", { exact: true }).click();
  await page.getByTitle("Fit loaded history").click();
  await page.getByTitle("Indicators", { exact: true }).click();
  if (process.env.DX_SHOTS)
    await page.screenshot({
      animations: "disabled",
      path: "../../studies.png",
    });
  await page.getByPlaceholder("Search indicators").fill("relative strength");
  await page.getByText("RSI", { exact: true }).click();
  await page.getByTitle("Close", { exact: true }).click();
  const chip = page.locator(".studyChip");
  await chip.hover();
  await chip.getByTitle("Hide RSI").click();
  await chip.getByTitle("Show RSI").click();
  await chip.getByTitle("RSI settings").click();
  await expect(page.locator(".studyResults .formGrid")).toBeVisible();
  await page.getByTitle("Close", { exact: true }).click();
  await chip.hover();
  await chip.getByTitle("Remove RSI").click();
  await expect(chip).toHaveCount(0);
  await page.getByTitle("Chart settings", { exact: true }).click();
  await page
    .getByRole("combobox", { name: "Theme", exact: true })
    .selectOption("Light");
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await expect(page.locator("main.light")).toBeVisible();
  if (process.env.DX_SHOTS)
    await page.screenshot({ animations: "disabled", path: "../../light.png" });
  expect(t.errors).toEqual([]);
});

test("chart drawing menu, selection, locks and undo work together", async ({
  page,
}) => {
  const t = await fixture(page);
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.getByRole("button", { name: "Line tools" }).click();
  await page.locator(".toolMenu").getByText("Horizontal ray").click();
  await page.keyboard.press("Escape");
  const position = { x: 250, y: 165 };
  await page.locator(".surface").click({ button: "right", position });
  await page
    .locator(".chartMenu")
    .getByText(/Horizontal line at/)
    .click();
  const bar = page.getByRole("toolbar", { name: "Selected drawing" });
  await expect(bar).toBeVisible();
  await page.getByLabel("Drawing thickness").selectOption("4");
  await page.getByLabel("Drawing line style").selectOption("Dashed");
  await bar.getByTitle("Toggle drawing lock").click();
  await expect(bar.getByTitle("Delete drawing")).toBeDisabled();
  await bar.getByTitle("Toggle drawing lock").click();
  await page.locator(".ink").click({ position: { x: 120, y: 250 } });
  await expect(bar).toHaveCount(0);
  await page.locator(".surface").click({ position });
  await expect(bar).toBeVisible();
  await expect(page.getByLabel("Drawing thickness")).toHaveValue("4");
  await bar.getByTitle("Delete drawing").click();
  await expect(bar).toHaveCount(0);
  await page.getByTitle("Undo", { exact: true }).click();
  await page.locator(".rail").getByTitle("Drawings").click();
  await expect(page.locator(".panel")).toContainText("Horizontal line");
  await page.getByTitle("Redo", { exact: true }).click();
  await expect(page.locator(".panel")).toContainText("0 drawings");
  await page.getByTitle("Close", { exact: true }).click();
  await page.getByTitle("Lock all").click();
  await page.keyboard.press("Escape");
  await expect(page.getByTitle("Lock all")).toHaveClass(/on/);
  expect(t.errors).toEqual([]);
});

test("phone chart keeps the interval visible and opens drawing tools on demand", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const t = await fixture(page);
  await expect(page.locator(".ohlc")).toBeVisible();
  await expect(page.locator(".rail")).toHaveCSS("width", "390px");
  await expect(page.getByTitle("Intervals").locator("span")).toBeVisible();
  expect((await page.locator(".surface").boundingBox())!.width).toBeGreaterThan(
    380,
  );
  await page.getByTitle("Drawing tools", { exact: true }).click();
  await page.getByLabel("Fibonacci tools").click();
  if (process.env.DX_SHOTS)
    await page.screenshot({
      animations: "disabled",
      path: "../../phoneTools.png",
    });
  await page.locator(".toolMenu").getByText("Fib retracement").click();
  await expect(page.getByLabel("Drawing toolbar")).toBeHidden();
  const box = (await page.locator(".ink").boundingBox())!;
  await page.mouse.move(box.x + 50, box.y + 110);
  await page.mouse.down();
  await page.mouse.move(box.x + 210, box.y + 340, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator(".drawingBar")).toBeVisible();
  if (process.env.DX_SHOTS)
    await page.screenshot({
      animations: "disabled",
      path: "../../phoneEdit.png",
    });
  await page.getByTitle("Deselect drawing").click();
  await page.getByTitle("Symbol search", { exact: true }).click();
  await page.getByPlaceholder("Search symbols").fill("silver");
  await page.locator(".symbolRows button").click();
  await expect(page.locator(".legend b")).toHaveText("XAGUSD");
  for (const width of [320, 360, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 740 });
    await expect(
      page.getByTitle(width <= 700 ? "More tools" : "Fullscreen", {
        exact: true,
      }),
    ).toBeInViewport({ ratio: 0.95 });
  }
  expect(t.errors).toEqual([]);
});

test("watchlist shows all 12 quote precisions and resizes without clipping", async ({
  page,
}) => {
  const t = await fixture(page, "approved", "watch");
  const rows = page.locator(".watch .instrument");
  await expect(rows).toHaveCount(12);
  await expect(rows.filter({ hasText: "BTCUSD" })).toContainText(
    "112345.67+2345.67+2.13%",
  );
  await expect(rows.filter({ hasText: "EURUSD" })).toContainText(
    "1.05234+0.00200+0.19%",
  );
  await expect(page.locator(".symbolDetail")).toContainText("121.030");
  await rows.filter({ hasText: "XAUUSD247" }).click();
  await expect(page.locator(".legend b")).toHaveText("XAUUSD247");
  await expect(page.locator(".symbolDetail")).toContainText("122.450");
  await page.getByTitle("Symbol search", { exact: true }).click();
  await page
    .getByRole("searchbox", { name: "Search symbols" })
    .fill("XAUUSD247");
  await expect(page.locator(".symbolRows button")).toHaveCount(1);
  await page.locator(".symbolRows button").click();
  const handle = page.getByRole("separator", { name: "Watchlist width" });
  await handle.press("ArrowLeft");
  await expect(page.locator(".watch")).toHaveCSS("width", "349px");
  await handle.dblclick();
  await expect(page.locator(".watch")).toHaveCSS("width", "333px");
  await page.getByTitle("Sort by Last").click();
  await expect(rows.nth(3)).toContainText("ETHUSD");
  await page.getByTitle("Sort by Last").click();
  await expect(rows.nth(3)).toContainText("BTCUSD");
  await page.setViewportSize({ width: 360, height: 780 });
  await page.getByTitle("Watchlist", { exact: true }).click();
  await expect(rows).toHaveCount(12);
  await expect(handle).toBeHidden();
  expect(
    await rows.evaluateAll((rs) =>
      rs.every((r) => r.scrollWidth <= r.clientWidth),
    ),
  ).toBe(true);
  if (process.env.DX_SHOTS)
    await page.screenshot({
      animations: "disabled",
      path: "../../watchMobile.png",
    });
  expect(t.errors).toEqual([]);
});

test("workspace appearance changes are transactional and survive a new session", async ({
  page,
  browser,
  baseURL,
}) => {
  const storage: Workspace = { rev: 0 };
  const t = await fixture(page, "approved", "closed", storage);
  await expect(page.locator(".ohlc")).toBeVisible();
  const settings = page.getByTitle("Chart settings", { exact: true });
  await settings.click();
  await page.getByLabel("Theme", { exact: true }).selectOption("Light");
  if (process.env.DX_SHOTS)
    await page.screenshot({
      path: "../../settings.png",
      animations: "disabled",
    });
  await page.getByText("Cancel", { exact: true }).click();
  await expect(page.locator(".terminal")).not.toHaveClass(/light/);
  await page.emulateMedia({ colorScheme: "light" });
  await settings.click();
  await page.getByLabel("Theme", { exact: true }).selectOption("System");
  await page.getByRole("button", { name: "Scales", exact: true }).click();
  await page.getByLabel("Price scale side").selectOption("Left");
  await page
    .getByLabel("Scale", { exact: true })
    .selectOption("Indexed to 100");
  await page.getByLabel("Invert price scale").check();
  await page.getByRole("button", { name: "Canvas", exact: true }).click();
  await page.getByLabel("Symbol watermark").check();
  await page.getByText("Save as default", { exact: true }).click();
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await expect(page.locator("main.light")).toBeVisible();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator(".terminal")).not.toHaveClass(/light/);
  await expect.poll(() => storage.body?.scaleSide).toEqual("Left");
  await expect
    .poll(() =>
      page
        .locator(".ink")
        .evaluate(
          (e) =>
            e.getBoundingClientRect().left -
            e.parentElement!.getBoundingClientRect().left,
        ),
    )
    .toBeGreaterThan(20);
  const other = await browser.newPage({ baseURL });
  const t2 = await fixture(other, "approved", "closed", storage);
  await expect(other.locator(".ohlc")).toBeVisible();
  await other.getByTitle("Chart settings", { exact: true }).click();
  await expect(other.getByLabel("Theme", { exact: true })).toHaveValue(
    "System",
  );
  await other.getByText("Scales", { exact: true }).click();
  await expect(other.getByLabel("Invert price scale")).toBeChecked();
  await other.close();
  expect(t.errors.concat(t2.errors)).toEqual([]);
});
test("all price renderers, pane layouts, inspector and keyboard interval", async ({
  page,
}) => {
  const t = await fixture(page);
  await expect(page.locator(".ohlc")).toBeVisible();
  const select = page.getByTitle("Chart type", { exact: true });
  const types = await select.locator("option").allTextContents();
  expect(types.length).toBe(11);
  for (const type of types) {
    await select.selectOption(type);
    await expect(page.locator(".surface canvas").first()).toBeAttached();
    await expect(page.locator(".ohlc")).toBeVisible();
    if (type === "Heikin Ashi")
      await expect(page.getByText(/Synthetic/)).toBeVisible();
  }
  await select.selectOption("Candles");
  await page.locator(".surface").click();
  await page.keyboard.type("45");
  await page.getByLabel("Search or enter interval").press("Enter");
  await expect(page.locator(".venue")).toContainText("45m");
  await page.getByTitle("Data window", { exact: true }).click();
  await page.locator(".surface").hover({ position: { x: 350, y: 220 } });
  await expect(page.locator(".dataWindow")).toContainText("Exness");
  await page.getByTitle("Close data window").click();
  for (const n of [2, 3, 4, 6, 8, 9, 12, 16, 1]) {
    await page.getByTitle("Layout", { exact: true }).click();
    await page
      .getByText(n + " chart" + (n === 1 ? "" : "s"), { exact: true })
      .click();
    await expect(page.locator(".chart .ohlc")).toHaveCount(n);
    if (n === 3) {
      await page.getByTitle("Maximize chart").nth(1).click();
      await expect(page.locator(".chart")).toHaveCount(1);
      await page.getByTitle("Restore grid").click();
      await expect(page.locator(".chart")).toHaveCount(3);
    }
  }
  expect(t.errors).toEqual([]);
});
test("template creation, private import guard, applying and restoring a named chart", async ({
  page,
}) => {
  const t = await fixture(page);
  await page.getByTitle("Templates", { exact: true }).click();
  await expect(page.locator(".templateTitle")).toHaveCount(11);
  await page.getByPlaceholder("Template name").fill("My chart");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByTitle("Manage My chart").click();
  await page.getByText("Set as default", { exact: true }).click();
  await page.getByTitle("Manage My chart").click();
  const started = page.waitForEvent("download");
  await page.getByText("Export", { exact: true }).click();
  expect((await started).suggestedFilename()).toBe("Dominion-X-chart.json");
  await page.locator(".libraryPanel input[type=file]").setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      '{"version":2,"template":{"title":"Bad","__proto__":{"theme":"Light"}}}',
    ),
  });
  await expect(page.locator(".libraryPanel")).toContainText(
    "Invalid or incompatible",
  );
  await page.getByTitle("Apply Pure White").click();
  await expect(page.locator("main.light")).toBeVisible();
  await page.getByTitle("Templates", { exact: true }).click();
  await page.getByText("Load default · My chart").click();
  await expect(page.locator("main.light")).toHaveCount(0);
  await expect.poll(() => t.body()?.defaultLook).toBe("My chart");
  expect(t.errors).toEqual([]);
});

test("named lists keep order and columns in an independent browser and reject foreign symbols", async ({
  page,
  browser,
  baseURL,
}) => {
  const storage: Workspace = { rev: 0 },
    t = await fixture(page, "approved", "watch", storage);
  await expect(page.locator(".ohlc")).toBeVisible();
  page.once("dialog", (d) => d.accept("Metals desk"));
  await page.getByTitle("New watchlist").click();
  for (const name of ["XAUUSD", "XAGUSD"])
    await page.locator(".symbolsGrid").getByText(name, { exact: true }).click();
  await page.getByLabel("Watchlist columns").selectOption("Quotes");
  const rows = page.locator(".instrument");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("121.030121.0500.020");
  await page.getByText("Manual order").click();
  await page.getByTitle("Move up XAGUSD").click();
  await expect(rows.first()).toContainText("XAGUSD");
  const started = page.waitForEvent("download");
  await page.getByTitle("Export watchlist").click();
  expect((await started).suggestedFilename()).toBe("Dominion-X-watchlist.json");
  await page.getByLabel("Import list file").setInputFiles({
    name: "list.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        kind: "watchlist",
        version: 1,
        name: "Bad",
        items: ["XYZ"],
      }),
    ),
  });
  await expect(page.getByText("Invalid Dominion X watchlist")).toBeVisible();
  await expect
    .poll(() => JSON.stringify(t.body()?.lists))
    .toContain('"XAGUSD","XAUUSD"');
  const other = await browser.newPage({ baseURL });
  const t2 = await fixture(other, "approved", "watch", storage);
  await expect(other.locator(".instrument").first()).toContainText("XAGUSD");
  await expect(other.getByTitle("Sort by Ask")).toBeVisible();
  await expect(other.locator(".instrument")).toHaveCount(2);
  expect([...t.errors, ...t2.errors]).toEqual([]);
  await other.close();
});
test("new tool geometry, persistent mode, tree grouping, visibility and locked objects", async ({
  page,
}) => {
  const t = await fixture(page);
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.getByTitle("Stay in drawing mode").click();
  await page.getByLabel("Line tools", { exact: true }).click();
  await page.getByLabel("Favorite Ray", { exact: true }).click();
  await page.locator(".toolMenu").getByText("Ray", { exact: true }).click();
  const b = (await page.locator(".ink").boundingBox())!;
  for (const n of [0, 1]) {
    await page.mouse.move(b.x + 80, b.y + 80 + 100 * n);
    await page.mouse.down();
    await page.mouse.move(b.x + 300, b.y + 160 + 100 * n, { steps: 4 });
    await page.mouse.up();
  }
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Favorite drawing tools")).toBeVisible();
  await page.locator(".rail").getByTitle("Drawings").click();
  const tree = page.locator(".objectTree");
  await expect(tree.getByLabel("Select Ray")).toHaveCount(2);
  await tree.getByLabel("Select Ray").first().check();
  await tree.getByLabel("Select Ray").last().check();
  page.once("dialog", (d) => d.accept("Session"));
  await tree.getByTitle("Group selected", { exact: true }).click();
  await expect(tree.getByTitle("Select group Session")).toHaveCount(2);
  await tree.getByTitle("Hide object").first().click();
  await tree.getByTitle("Show object").click();
  await tree.getByTitle("Lock object", { exact: true }).first().click();
  await tree.getByTitle("Remove selected").click();
  await expect(tree.getByTitle("Unlock object")).toHaveCount(1);
  await expect(tree.getByLabel("Select Ray")).toHaveCount(1);
  await tree.getByTitle("Unlock object").click();
  await tree.locator(".treeName").click();
  await page.getByText("Coordinates · UTC").click();
  await page.getByLabel("Price 1", { exact: true }).fill("119.78");
  await page.getByText("Apply coordinates").click();
  await expect.poll(() => JSON.stringify(t.body()?.draw)).toContain("119.78");
  await page.getByTitle("Close", { exact: true }).click();
  await page.keyboard.press("Control+c");
  await page.keyboard.press("Control+v");
  await page.locator(".rail").getByTitle("Drawings").click();
  await expect(tree.getByLabel("Select Ray")).toHaveCount(2);
  expect(t.errors).toEqual([]);
});
test("study inputs, style, visibility, saved defaults and tablet rotation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  const t = await fixture(page);
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.getByTitle("Indicators", { exact: true }).click();
  await page.getByPlaceholder("Search indicators").fill("ALMA");
  await page.getByText("ALMA", { exact: true }).click();
  await page.getByTitle("Close", { exact: true }).click();
  const chip = page.locator(".studyChip");
  await chip.hover();
  await chip.getByTitle("ALMA settings").click();
  await page.getByLabel("Indicator source").selectOption("HL2");
  await page.locator(".studySwitch").getByText("Style").click();
  await page.getByLabel("Indicator pane").selectOption("Separate");
  await page.locator(".studySwitch").getByText("Visibility").click();
  await page.getByLabel("Visible on").selectOption("15m");
  await page.getByText("Save as default", { exact: true }).click();
  await page.getByTitle("Close", { exact: true }).click();
  await expect
    .poll(() => JSON.stringify(t.body()?.studyDefaults))
    .toContain('"source":"HL2"');
  await expect
    .poll(() => JSON.stringify(t.body()?.studyDefaults))
    .toContain('"pane":"Separate"');
  if (process.env.DX_SHOTS)
    await page.screenshot({ animations: "disabled", path: "../../tablet.png" });
  for (const [width, height] of [
    [1180, 820],
    [844, 390],
    [393, 852],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator(".surface").first()).toBeInViewport();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  expect(t.errors).toEqual([]);
});
test("service worker keeps only public shell resources and serves an offline page", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  const files = await page.evaluate(async () => {
    const urls = [];
    for (const name of await caches.keys())
      for (const req of await (await caches.open(name)).keys())
        urls.push(new URL(req.url).pathname);
    return urls.sort();
  });
  expect(files).toEqual([
    "/icon-192.png",
    "/icon-512.png",
    "/manifest.webmanifest",
    "/mark.svg",
    "/offline.html",
  ]);
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByText(/Offline · Live market data unavailable/),
  ).toBeVisible();
  await context.setOffline(false);
  await page.getByText("Reconnect").click();
  await expect(page.getByPlaceholder("you@example.com")).toBeVisible();
});
test("measure chart frame intervals during zoom in a bounded fixture", async ({
  page,
}) => {
  const t = await fixture(page);
  await expect(page.locator(".ohlc")).toBeVisible();
  console.log(
    "DX interactive fixture ms",
    await page.evaluate(() => Math.round(performance.now())),
  );
  for (const n of [1, 4]) {
    if (n !== 1) {
      await page.getByTitle("Layout", { exact: true }).click();
      await page.getByText(n + " charts", { exact: true }).click();
    }
    await expect(page.locator(".ohlc")).toHaveCount(n);
    const sample = await page
      .locator(".surface")
      .first()
      .evaluate(async (el) => {
        const a: number[] = [],
          b = el.getBoundingClientRect();
        for (let i = 0; i < 61; i++) {
          a.push(await new Promise<number>((r) => requestAnimationFrame(r)));
          el.querySelector("canvas:last-child")?.dispatchEvent(
            new WheelEvent("wheel", {
              bubbles: true,
              cancelable: true,
              deltaY: i % 20 < 10 ? -40 : 40,
              clientX: b.x + b.width / 2,
              clientY: b.y + b.height / 2,
            }),
          );
        }
        const dt = a
          .slice(1)
          .map((x, i) => x - a[i])
          .sort((x, y) => x - y);
        const memory = (
          performance as Performance & { memory?: { usedJSHeapSize: number } }
        ).memory?.usedJSHeapSize;
        return {
          median: dt[30],
          p95: dt[56],
          total: a[60] - a[0],
          heapMiB: memory ? Math.round(memory / 1048576) : undefined,
        };
      });
    console.log("DX sample", n, JSON.stringify(sample));
    expect(sample.total).toBeGreaterThan(0);
  }
  expect(t.errors).toEqual([]);
});
test("screener handles absent studies, thresholds, saved filters, order and symbol selection", async ({
  page,
}) => {
  const t = await fixture(page, "approved", "watch");
  await page.getByTitle("Screener", { exact: true }).click();
  const rows = page.locator(".screenTable tbody tr");
  await expect(rows).toHaveCount(12);
  await page.getByLabel("Screen metric").selectOption("rsi");
  await page.getByLabel("Threshold").fill("50");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText(["XAUUSD"]);
  await page.getByText("Columns and order").click();
  await page.getByTitle("Move right Bid", { exact: true }).click();
  await page.getByText("Columns and order").click();
  await expect(page.locator(".screenTable th").nth(2)).toContainText("Change");
  page.once("dialog", (d) => d.accept("Momentum"));
  await page.getByTitle("Save screen").click();
  await page.getByText("Reset", { exact: true }).click();
  await expect(rows).toHaveCount(12);
  await page.getByLabel("Screener presets").selectOption("Momentum");
  await expect(rows).toHaveCount(1);
  await page.getByLabel("Comparison", { exact: true }).selectOption("<");
  await expect(rows).toHaveCount(1);
  await rows.getByText("XAGUSD", { exact: true }).click();
  await expect(page.locator(".legend b")).toHaveText("XAGUSD");
  expect(t.errors).toEqual([]);
});

test("recorded two-click tools, eight-handle box, transient ruler and floating bars", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1918, height: 946 });
  const t = await fixture(page);
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.getByTitle("Chart settings", { exact: true }).click();
  await expect(page.getByLabel("Bullish body")).toBeVisible();
  await page.getByRole("button", { name: "Canvas", exact: true }).click();
  await page.getByText("Studio grey").click();
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await expect(page.locator(".legend")).toHaveCSS(
    "background-color",
    "rgb(183, 183, 183)",
  );
  const ink = page.locator(".ink"),
    b = (await ink.boundingBox())!;
  const click = (x: number, y: number) => page.mouse.click(b.x + x, b.y + y);
  const fav = page.getByLabel("Move favorites toolbar");
  const start = (await fav.boundingBox())!;
  await page.mouse.move(start.x + 5, start.y + 10);
  await page.mouse.down();
  await page.mouse.move(b.x + 630, b.y + 80, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => t.body()?.favoriteSpot).toBeTruthy();
  await page.getByTitle("Favorite tool · Rectangle").click();
  await click(220, 190);
  await page.mouse.move(b.x + 540, b.y + 370);
  await expect(page.locator(".drawingBar")).toHaveCount(0);
  await click(540, 370);
  await expect(page.locator(".drawingBar")).toBeVisible();
  type Draw = {
    XAUUSD?: {
      points: { t: number; p: number }[];
      detail?: { prices: boolean };
    }[];
  };
  const drawings = () => (t.body()?.draw as Draw)?.XAUUSD ?? [];
  await expect.poll(() => drawings().length).toBe(1);
  const original = drawings()[0].points;
  await page.mouse.move(b.x + 380, b.y + 190);
  await page.mouse.down();
  await page.mouse.move(b.x + 380, b.y + 120, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => drawings()[0].points[0].p).not.toBe(original[0].p);
  expect(drawings()[0].points[1]).toEqual(original[1]);
  await page.getByTitle("Favorite tool · Fib retracement").click();
  await click(590, 175);
  await click(1030, 435);
  await page.getByTitle("Drawing settings").click();
  await page.getByLabel("Level 2", { exact: true }).fill("-0.25");
  await page.getByLabel("Prices", { exact: true }).check();
  await page.getByLabel("Show level 3", { exact: true }).uncheck();
  await page.getByText("Coordinates", { exact: true }).click();
  await expect(page.getByLabel("UTC 1")).toBeVisible();
  await page.getByText("Style", { exact: true }).click();
  if (process.env.DX_SHOTS) await page.screenshot({ path: "../../fib.png" });
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await expect.poll(() => drawings()[1]?.detail?.prices).toBe(true);
  if (process.env.DX_SHOTS) await page.screenshot({ path: "../../studio.png" });
  await page.getByTitle("Measure", { exact: true }).click();
  await click(190, 190);
  await click(370, 290);
  await page.keyboard.press("Escape");
  await page
    .locator(".surface")
    .click({ button: "right", position: { x: 330, y: 212 } });
  await page.getByText("Table view", { exact: true }).click();
  await expect(page.locator(".tableScroll tbody tr")).toHaveCount(100);
  await page.getByText("Older", { exact: true }).click();
  await expect(page.locator(".prefFoot")).toContainText("Page 2");
  await page.keyboard.press("Escape");
  await page.getByLabel("Magnet options").click();
  await page.getByText("Strong magnet").click();
  await expect.poll(() => t.body()?.magnetMode).toBe("Strong");
  await page.getByTitle("Go to date", { exact: true }).click();
  await page.locator(".jumpForm input").fill("2001-01-01T00:00");
  await page.locator(".jumpForm button").click();
  await expect(page.locator(".jumpForm output")).toContainText(
    "Outside loaded history",
  );
  await page
    .locator(".jumpForm input")
    .fill(new Date((time - 3600) * 1000).toISOString().slice(0, 16));
  await page.locator(".jumpForm button").click();
  await expect(page.locator(".jumpForm")).toHaveCount(0);
  await page.getByTitle("Flatten watchlist").click();
  await expect(page.locator(".watch .instrument")).toHaveCount(12);
  await page.getByTitle("Filter instruments").click();
  await page.getByPlaceholder("Find instrument").fill("XAU");
  await expect(page.locator(".watch .instrument")).toHaveCount(2);
  expect(drawings().length).toBe(2);
  expect(t.errors).toEqual([]);
});
test("mobile push device opt-in, delayed test, and revocation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    let sub: any = null;
    Object.defineProperty(Notification, "permission", {
      configurable: true,
      get: () => "granted",
    });
    Notification.requestPermission = async () => "granted";
    const registration = {
      pushManager: {
        getSubscription: async () => sub,
        subscribe: async (options: PushSubscriptionOptionsInit) => {
          sub = {
            options,
            toJSON: () => ({
              endpoint: "https://fcm.googleapis.com/fcm/send/isolated",
              keys: { p256dh: "test", auth: "test" },
            }),
            unsubscribe: async () => {
              sub = null;
              return true;
            },
          };
          return sub;
        },
      },
    };
    Object.defineProperty(navigator.serviceWorker, "ready", {
      get: () => Promise.resolve(registration),
    });
    navigator.serviceWorker.getRegistration = async () =>
      registration as unknown as ServiceWorkerRegistration;
    navigator.serviceWorker.register = async () =>
      registration as unknown as ServiceWorkerRegistration;
  });
  await fixture(page, "approved", "precision");
  let enabled = false,
    tested = false;
  await page.route("**/push/config", (r) =>
    r.fulfill({ json: { publicKey: "BA" + "A".repeat(85) } }),
  );
  await page.route("**/push/device", async (r) => {
    const body = r.request().postDataJSON();
    expect(body.device.endpoint).toBe(
      "https://fcm.googleapis.com/fcm/send/isolated",
    );
    if (body.action === "enable") enabled = true;
    if (body.action === "disable") enabled = false;
    if (body.action === "test") tested = true;
    await r.fulfill({
      json: { active: enabled, testState: tested ? "Queued" : "Not tested" },
    });
  });
  await expect(page.locator(".ohlc")).toBeVisible();
  // The mobile menu exposes the same Alerts panel.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.locator(".topAlert").click();
  const panel = page.getByRole("region", { name: "Web Push" });
  await panel
    .getByRole("button", { name: "Enable push notifications" })
    .click();
  await expect(panel.getByText("Push enabled on this device")).toBeVisible();
  await panel.getByRole("button", { name: "Send test notification" }).click();
  await expect(panel.getByText(/Test queued for 15 seconds/)).toBeVisible();
  expect(tested).toBe(true);
  await panel.getByRole("button", { name: "Disable push" }).click();
  await expect(
    panel.getByText("Push notifications disabled on this device."),
  ).toBeVisible();
  expect(enabled).toBe(false);
});

test("saved server alert appears in History on reopening the app", async ({
  page,
}) => {
  await fixture(page, "approved", "precision");
  await page.route("**/rest/v1/notifications**", (route) =>
    route.fulfill({
      json: [
        {
          id: 41,
          message: "XAUUSD Price above 123 · 124.5",
          created: new Date().toISOString(),
        },
      ],
    }),
  );
  await page.reload();
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.locator(".topAlert").click();
  await expect(
    page.getByText("Server monitoring active", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("XAUUSD Price above 123.000 · 124.500"),
  ).toBeVisible();
});

test("price-axis menu creates moves and confirms removal of private price alerts", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const fill = CanvasRenderingContext2D.prototype.fillText;
    const prices: string[] = [];
    Object.assign(window, { prices });
    CanvasRenderingContext2D.prototype.fillText = function (
      text,
      x,
      y,
      maxWidth,
    ) {
      if (this.canvas.clientWidth < 140 && /^\d+\.\d+$/.test(text))
        prices.push(text);
      if (maxWidth === undefined) fill.call(this, text, x, y);
      else fill.call(this, text, x, y, maxWidth);
    };
  });
  const t = await fixture(page, "approved", "precision");
  await expect(page.locator(".ohlc")).toBeVisible();
  const rows: Record<string, unknown>[] = [];
  await page.route("**/rest/v1/alerts**", (route) => {
    const r = route.request();
    if (r.method() === "GET") return route.fulfill({ json: rows });
    if (r.method() === "POST") rows.push({ ...r.postDataJSON(), id: "rule" });
    if (r.method() === "PATCH") Object.assign(rows[0], r.postDataJSON());
    if (r.method() === "DELETE") rows.pop();
    return route.fulfill({ json: { id: "rule" } });
  });
  const b = (await page.locator(".ink").boundingBox())!;
  await page.mouse.move(b.x + b.width - 55, b.y + 150);
  await page.getByTitle("Price actions").click();
  await page.getByText(/Add alert on XAUUSD/).click();
  await expect(
    page.getByText("Alert saved · Server monitoring active"),
  ).toBeVisible();
  await expect(page.locator(".alertTag")).toHaveCount(0);
  await page.getByTitle("Select price alert").click();
  await expect(page.locator(".alertTag")).toBeVisible();
  const before = Number(rows[0].level);
  const prices = await page.evaluate(
    () => (window as Window & { prices?: string[] }).prices ?? [],
  );
  expect(prices.length).toBeGreaterThan(0);
  expect(prices.every((n) => n.split(".")[1].length === 3)).toBe(true);
  const readout = await page.getByTitle("Drag alert price").textContent();
  expect(readout).toContain(before.toFixed(3));
  const r = (await page.getByTitle("Drag alert price").boundingBox())!;
  await page.mouse.move(r.x + 40, r.y + 10);
  await page.mouse.down();
  await page.mouse.move(r.x + 40, r.y + 85, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => Number(rows[0].level)).toBeLessThan(before);
  await page.getByTitle("Remove price alert").click();
  await page.getByText("Cancel", { exact: true }).click();
  expect(rows.length).toBe(1);
  await page.getByTitle("Remove price alert").click();
  await page.getByText("Delete", { exact: true }).click();
  await expect(page.locator(".alertTag")).toHaveCount(0);
  expect(rows.length).toBe(0);
  expect(t.errors).toEqual([]);
});

test("compact desktop reference, shortcuts, Escape and loaded candle table", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1918, height: 946 });
  const t = await fixture(page);
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.getByTitle("Flatten watchlist").click();
  await page.locator(".favs").getByText("5m", { exact: true }).click();
  await expect(page.locator(".venue")).toContainText("5m");
  await page.getByTitle("Chart settings", { exact: true }).click();
  await page.getByRole("button", { name: "Canvas", exact: true }).click();
  await page.getByText("Studio grey").click();
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await expect(page.locator(".legend")).toHaveCSS(
    "background-color",
    "rgb(183, 183, 183)",
  );
  await expect(page.locator(".watch .instrument")).toHaveCount(12);
  await expect(page.getByTitle("Favorite tool · Rectangle")).toBeInViewport();
  const chart = page.locator(".surface");
  const shot = async (name: string) => {
    if (process.env.DX_SHOTS)
      await page.screenshot({
        path: "../../" + name + ".png",
        animations: "disabled",
      });
  };
  await chart.hover({ position: { x: 830, y: 430 } });
  await shot("dx-recorded");
  await page.getByTitle("Price actions").click();
  await expect(page.locator(".chartMenu")).toContainText("Horizontal line");
  await shot("dx-plus");
  await page.keyboard.press("Escape");
  await chart.click({ button: "right", position: { x: 930, y: 245 } });
  await shot("dx-menu");
  await page.getByText("Lock vertical cursor by time").click();
  await chart.click({ button: "right", position: { x: 930, y: 245 } });
  await page.getByText("Unlock vertical cursor").click();
  await page.keyboard.press("Alt+t");
  await page.locator(".ink").click({ position: { x: 230, y: 230 } });
  await page.keyboard.press("Escape");
  await expect(page.locator(".drawingBar")).toHaveCount(0);
  const b = (await page.locator(".ink").boundingBox())!;
  await page.keyboard.down("Shift");
  await page.mouse.move(b.x + 240, b.y + 200);
  await page.mouse.down();
  await page.mouse.move(b.x + 600, b.y + 390, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect(page.locator(".ink")).toHaveCSS("pointer-events", "none");
  await shot("dx-measure");
  await page.keyboard.press("Escape");
  await chart.hover({ position: { x: 550, y: 300 } });
  await page.keyboard.press("Alt+h");
  await expect(page.locator(".drawingBar")).toBeVisible();
  await expect
    .poll(() => JSON.stringify(t.body()?.draw ?? {}))
    .toContain("Horizontal line");
  expect(JSON.stringify(t.body()?.draw)).not.toMatch(/Measure|Trend line/);
  expect(t.errors).toEqual([]);
});

test("analysis panel saves private plots, detaches, rejects unsupported calls and tests the editor", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1536, height: 970 });
  const t = await fixture(page);
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.getByTitle("Script and strategy tools").click();
  const panel = page.locator(".lab");
  await expect(panel.locator(".cm-content")).toContainText(
    "Moving average envelope",
  );
  await panel.getByText("Add to chart", { exact: true }).click();
  await expect(panel.locator(".labNotice")).toContainText("Added to chart");
  await expect(page.locator(".customPlot")).toContainText(
    "Moving average envelope",
  );
  await expect
    .poll(() => JSON.stringify(t.body()?.programs))
    .toContain("ta.stdev");
  if (process.env.DX_SHOTS)
    await page.screenshot({ path: "../../dx-editor.png" });
  await panel.getByText(/^Detach /).click();
  await expect(page.locator(".customPlot")).toHaveCount(0);
  await panel.locator(".cm-content").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText('indicator("Invalid")\nplot(fetch("no"))');
  await page.keyboard.press("Control+Enter");
  await expect(panel.locator(".labNotice")).toContainText("Line 2");
  page.once("dialog", (d) => d.accept());
  await panel.getByLabel("Open script").selectOption("strategy");
  await panel.getByText("Test script").click();
  await expect(panel.locator(".curve")).toBeVisible();
  await expect(panel.locator(".tradeTable")).toContainText("Signal");
  await panel.getByTitle("Collapse analysis panel").click();
  await expect(panel).toBeHidden();
  expect(t.errors).toEqual([]);
});
test("analysis panel builder shares editable code and updates the tester with new assumptions", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1536, height: 970 });
  const t = await fixture(page);
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.locator(".labLinks").getByText("Strategy Builder").click();
  const panel = page.locator(".lab");
  await panel.getByLabel("Strategy name").fill("EMA reversal");
  await panel.getByLabel("Direction", { exact: true }).selectOption("short");
  await panel.getByLabel("Entry 1 left parameter").fill("7");
  if (process.env.DX_SHOTS)
    await page.screenshot({ path: "../../dx-builder.png" });
  await panel.getByText("Test strategy", { exact: true }).click();
  await expect(panel.locator(".curve")).toBeVisible();
  await expect(panel.locator(".labStatus:visible")).toContainText(
    "EMA reversal",
  );
  await panel.locator("form input[type=number]").first().fill("25000");
  await expect(panel.locator(".curve")).toHaveCount(0);
  await panel.getByText("Run backtest").click();
  await expect(panel.locator(".curve")).toBeVisible();
  if (process.env.DX_SHOTS)
    await page.screenshot({ path: "../../dx-tester.png" });
  await panel.getByTitle("Maximize analysis panel").click();
  await panel.locator("nav").getByText("Pine editor").click();
  await expect(panel.locator(".cm-content")).toContainText("strategy.short");
  await expect(panel.locator(".cm-content")).toContainText("ta.ema(close, 7)");
  await panel.getByRole("button", { name: "Save", exact: true }).click();
  await expect(panel.locator(".labNotice")).toContainText("Saved to workspace");
  await expect
    .poll(() => JSON.stringify(t.body()?.programs))
    .toContain('"plan":');
  await panel
    .getByRole("button", { name: "Strategy Builder", exact: true })
    .click();
  await panel.getByLabel("Entry 1 left parameter").fill("100");
  await panel.getByLabel("Restore saved rules").selectOption({ index: 1 });
  await page.setViewportSize({ width: 390, height: 844 });
  await panel
    .getByRole("button", { name: "Strategy Builder", exact: true })
    .click();
  await expect(panel.getByLabel("Entry 1 left parameter")).toHaveValue("7");
  await expect(
    panel.locator("nav").getByRole("button", { name: "Paper trading" }),
  ).toBeInViewport({ ratio: 0.98 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(390);
  if (process.env.DX_SHOTS)
    await page.screenshot({ path: "../../dx-lab-phone.png" });
  expect(t.errors).toEqual([]);
});
test("analysis panel paper market roundtrip persists quoted fills only after confirmation", async ({
  page,
}) => {
  const t = await fixture(page, "approved", "watch");
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.locator(".labLinks").getByText("Paper trading").click();
  const desk = page.locator(".paperDesk");
  page.once("dialog", (d) => d.dismiss());
  await desk.getByText(/^Buy /).click();
  await expect(desk.getByText(/^Buy /)).toBeVisible();
  page.on("dialog", (d) => d.accept());
  await desk.getByText(/^Buy /).click();
  await expect(desk).toContainText("Long 1 @ 121.05");
  await desk.getByText("Close units").click();
  await expect
    .poll(() => JSON.stringify(t.body()?.paper))
    .toContain('"exit":121.03');
  await expect(desk).toContainText("9,999.98");
  expect(t.errors).toEqual([]);
});
test("analysis panel blocks market fills on closed quotes", async ({
  page,
}) => {
  const t = await fixture(page);
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.locator(".labLinks").getByText("Paper trading").click();
  await expect(page.locator(".paperDesk").getByText("Buy")).toBeDisabled();
  expect(t.errors).toEqual([]);
});
test("analysis panel replay uses only the visible prefix and rewinding clears the isolated account", async ({
  page,
}) => {
  const t = await fixture(page);
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.getByTitle("Replay").click();
  await page.getByText("Pick a candle").click();
  await page.locator(".surface").click({ position: { x: 320, y: 140 } });
  await page.getByTitle("Step", { exact: true }).click();
  await page.getByTitle("Paper trading", { exact: true }).first().click();
  const desk = page.locator(".paperDesk");
  await expect(desk).toContainText("Simulated replay account");
  const stamp = page.locator(".labBar small");
  await expect(stamp).toContainText("REPLAY");
  const count = async () =>
    Number((await stamp.innerText()).match(/(\d+) closed bars/)?.[1]);
  const n = await count();
  expect(n).toBeLessThan(320);
  page.once("dialog", (d) => d.accept());
  await desk.getByText(/^Buy /).click();
  await expect(desk).toContainText("Long 1");
  await page.getByTitle("Restart").click();
  await expect.poll(count).toBe(n - 1);
  await expect(desk).toContainText("Flat");
  await page.getByRole("button", { name: "Exit", exact: true }).click();
  await expect(desk.getByText("Buy")).toBeDisabled();
  await expect(desk).toContainText("Simulated paper account");
  expect(t.body()?.paper ?? {}).toEqual({});
  expect(t.errors).toEqual([]);
});
test("analysis panel opens on a phone and saved plots restore in a new workspace session", async ({
  page,
  browser,
  baseURL,
}) => {
  const storage = { rev: 0 };
  await page.setViewportSize({ width: 390, height: 844 });
  const t = await fixture(page, "approved", "closed", storage);
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.getByTitle("Script and strategy tools").click();
  const lab = page.locator(".lab");
  await lab.getByTitle("Maximize analysis panel").click();
  await lab.getByText("Add to chart", { exact: true }).click();
  await expect.poll(() => JSON.stringify(t.body()?.links)).toContain('"0":');
  const second = await browser.newPage({ baseURL });
  await second.setViewportSize({ width: 1024, height: 768 });
  const b = await fixture(second, "approved", "closed", storage);
  await expect(second.locator(".customPlot")).toContainText(
    "Moving average envelope",
  );
  await second.getByTitle("Script and strategy tools").click();
  await expect(second.locator(".lab .cm-content")).toContainText(
    "basis = ta.sma",
  );
  expect([...t.errors, ...b.errors]).toEqual([]);
  await second.close();
});

test("a slow first script worker download does not consume calculation time", async ({
  page,
  context,
}) => {
  const t = await fixture(page);
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.getByTitle("Script and strategy tools").click();
  const lab = page.locator(".lab");
  await expect(lab.locator(".cm-content")).toBeVisible();
  let delayed = false;
  await context.route("**/_next/static/chunks/*.js", async (route) => {
    if (!delayed) {
      delayed = true;
      await new Promise((resolve) => setTimeout(resolve, 4400));
    }
    await route.continue();
  });
  await lab.getByText("Add to chart", { exact: true }).click();
  await expect(lab.locator(".labNotice")).toContainText("Added to chart", {
    timeout: 15000,
  });
  expect(delayed).toBe(true);
  await expect(page.locator(".customPlot")).toContainText(
    "Moving average envelope",
  );
  expect(t.errors).toEqual([]);
});

test("long and short position settings, colours, quantity and cloud persistence", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const t = await fixture(page);
  await expect(page.locator(".ohlc")).toBeVisible();
  const drawings = () =>
    (
      t.body()?.draw as
        | Record<
            string,
            {
              tool: string;
              points: { p: number; t: number }[];
              detail?: {
                position?: {
                  targetColor: string;
                  stopColor: string;
                  accountSize: number;
                  riskPercent: number;
                };
              };
            }[]
          >
        | undefined
    )?.XAUUSD ?? [];
  for (const [i, tool] of ["Long position", "Short position"].entries()) {
    await page.getByLabel("Measurement tools").click();
    await page.locator(".toolMenu").getByText(tool, { exact: true }).click();
    const b = (await page.locator(".ink").boundingBox())!;
    const x = b.x + b.width * (0.2 + i * 0.27),
      y = b.y + b.height * 0.46;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + b.width * 0.22, y + b.height * 0.11, {
      steps: 6,
    });
    await page.mouse.up();
    await expect(page.getByTitle("Drawing settings")).toBeVisible();
    await page.getByTitle("Drawing settings").click();
    await page.getByLabel("Target colour", { exact: true }).fill("#aaaaaa");
    await page.getByLabel("Stop colour", { exact: true }).fill("#555555");
    await page.getByRole("button", { name: "Inputs", exact: true }).click();
    await page.getByLabel("Account size (quote currency)").fill("5000");
    await page.getByLabel("Account risk %").fill("2");
    await expect(page.getByText("Risk budget", { exact: true })).toBeVisible();
    await expect(page.locator(".objectEditor dd").first()).toHaveText("100");
    await page.getByRole("button", { name: "OK", exact: true }).click();
    await expect
      .poll(() => drawings()[i]?.detail?.position?.riskPercent)
      .toBe(2);
    const d = drawings()[i];
    expect(d.tool).toBe(tool);
    expect(d.detail?.position).toMatchObject({
      targetColor: "#aaaaaa",
      stopColor: "#555555",
      accountSize: 5000,
    });
    expect(d.points[1].t).toBe(d.points[2].t);
    expect(
      (d.points[0].p - d.points[1].p) * (i === 0 ? 1 : -1),
    ).toBeGreaterThan(0);
    expect(
      (d.points[2].p - d.points[0].p) * (i === 0 ? 1 : -1),
    ).toBeGreaterThan(0);
    await page.getByTitle("Deselect drawing").click();
  }
  await page.reload();
  await expect(page.locator(".ohlc")).toBeVisible();
  await expect.poll(() => drawings().length).toBe(2);
  expect(t.errors).toEqual([]);
});

test("position grips, cursor re-selection, drawing swatches and candle opacity", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1918, height: 944 });
  const t = await fixture(page);
  await expect(page.locator(".ohlc")).toBeVisible();
  const plans = () =>
    (
      t.body()?.draw as
        Record<string, import("../src/domain").Shape[]> | undefined
    )?.XAUUSD ?? [];
  await page.getByTitle("Chart settings", { exact: true }).click();
  await page.getByRole("button", { name: "Canvas", exact: true }).click();
  await page.getByText("Studio grey").click();
  await page
    .getByRole("navigation", { name: "Chart settings categories" })
    .getByRole("button", { name: "Symbol", exact: true })
    .first()
    .click();
  await page.getByLabel("Bullish body", { exact: true }).click();
  const palette = page.getByRole("dialog", { name: "Colour palette" });
  await expect(palette).toBeInViewport();
  await expect(palette.locator(".dxSwatches button")).toHaveCount(80);
  await palette.getByTitle("#f34e97").click();
  await palette.getByLabel("Colour opacity").press("ArrowLeft");
  if (process.env.DX_DRAW_SHOTS)
    await page.screenshot({ path: "/tmp/palette.png" });
  await page.keyboard.press("Escape");
  await expect(palette).toHaveCount(0);
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await expect.poll(() => t.body()?.upAlpha).toBe(99);
  expect(t.body()?.up).toBe("#f34e97");
  await page.getByLabel("Measurement tools").click();
  if (process.env.DX_DRAW_SHOTS)
    await page.screenshot({ path: "/tmp/forecast.png" });
  await page.locator(".toolMenu").getByText("Long position").click();
  const box = (await page.locator(".ink").boundingBox())!;
  const x = box.x + box.width * 0.42,
    y = box.y + box.height * 0.54;
  await page.mouse.click(x, y);
  await expect(page.locator(".planTags span:visible")).toHaveCount(3);
  await expect.poll(() => plans().length).toBe(1);
  const orig = plans()[0].points;
  expect(orig[0].p - orig[1].p).toBeCloseTo(orig[2].p - orig[0].p);
  const shift = async (X: number, Y: number, dx: number, dy: number) => {
    await page.mouse.move(X, Y);
    await page.mouse.down();
    await page.mouse.move(X + dx, Y + dy, { steps: 8 });
    await page.mouse.up();
  };
  await shift(x + 90, y - Math.min(180, box.height * 0.21), 25, -65);
  await expect.poll(() => plans()[0].points[2].p).toBeGreaterThan(orig[2].p);
  expect(plans()[0].points[1]).toEqual(orig[1]);
  expect(plans()[0].points[2].t).toBe(orig[2].t);
  const target = plans()[0].points[2].p;
  await shift(x + 175, y, 135, 20);
  await expect.poll(() => plans()[0].points[1].t).toBeGreaterThan(orig[1].t);
  expect(plans()[0].points.map((p) => p.p)).toEqual([
    orig[0].p,
    orig[1].p,
    target,
  ]);
  await page.getByLabel("Position stop colour", { exact: true }).click();
  await palette.getByTitle("#e50077").click();
  await palette.getByLabel("Colour opacity").press("ArrowRight");
  await palette.getByText("Done").click();
  await expect.poll(() => plans()[0].detail?.position?.stopFill).toBe(39);
  expect(plans()[0].detail?.position?.stopColor).toBe("#e50077");
  if (process.env.DX_DRAW_SHOTS)
    await page.screenshot({ path: "/tmp/long.png" });
  await page.getByTitle("Deselect drawing").click();
  await expect(page.locator(".planTags span:visible")).toHaveCount(3);
  await page.mouse.move(x + 70, y + 35);
  await expect(page.locator(".planTags")).toBeVisible();
  await shift(x + 70, y + 35, 50, -20);
  await expect.poll(() => plans()[0].points[0].t).toBeGreaterThan(orig[0].t);
  expect(plans()[0].points[1].p - plans()[0].points[0].p).toBeCloseTo(
    orig[1].p - orig[0].p,
  );
  await page.getByTitle("Deselect drawing").click();
  await page.getByTitle("Favorite tool · Short position").click();
  await page.mouse.click(x + 420, y);
  await expect.poll(() => plans().length).toBe(2);
  const short = plans()[1].points;
  expect(short[1].p).toBeGreaterThan(short[0].p);
  expect(short[2].p).toBeLessThan(short[0].p);
  if (process.env.DX_DRAW_SHOTS)
    await page.screenshot({ path: "/tmp/short.png" });
  expect(t.errors).toEqual([]);
});
test("pattern clicks, path finish, eraser undo and narrow colour palette", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  const t = await fixture(page);
  const drawings = () =>
    (
      t.body()?.draw as
        Record<string, import("../src/domain").Shape[]> | undefined
    )?.XAUUSD ?? [];
  await expect(page.locator(".ohlc")).toBeVisible();
  const select = async (group: string, tool: string) => {
    await page.getByLabel(group + " tools", { exact: true }).click();
    await page.locator(".toolMenu").getByText(tool, { exact: true }).click();
  };
  await select("Pattern", "XABCD pattern");
  const box = (await page.locator(".ink").boundingBox())!;
  const point = (i: number) =>
    page.mouse.click(
      box.x + 95 + i * 80,
      box.y + 165 + (i % 2 ? 100 : 0) + i * 12,
    );
  for (let i = 0; i < 5; i++) await point(i);
  await expect.poll(() => drawings()[0]?.points.length).toBe(5);
  expect(new Set(drawings()[0].points.map((p) => p.t)).size).toBe(5);
  await select("Shapes", "Path");
  for (let i = 3; i < 6; i++) await point(i);
  await page.getByText("Finish", { exact: true }).click();
  await expect.poll(() => drawings()[1]?.points.length).toBe(3);
  await select("Pointer", "Eraser");
  await point(5);
  await expect.poll(() => drawings().length).toBe(1);
  await page.keyboard.press("Control+z");
  await expect.poll(() => drawings().length).toBe(2);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTitle("Drawing tools", { exact: true }).click();
  await select("Measurement", "Short position");
  const ink = page.locator(".ink");
  await ink.click({ position: { x: 85, y: 260 } });
  await page.getByLabel("Position target colour", { exact: true }).click();
  const pal = page.locator(".dxPalette");
  await expect(pal).toBeInViewport({ ratio: 1 });
  await pal.getByLabel("Hex colour").fill("#ad6588");
  await pal.getByTitle("Add custom colour").click();
  await expect(
    pal.locator(".dxSwatches").last().getByTitle("#ad6588"),
  ).toBeVisible();
  if (process.env.DX_DRAW_SHOTS)
    await page.screenshot({ path: "/tmp/phoneDraw.png" });
  await pal.getByText("Done").click();
  await expect
    .poll(() => drawings()[2]?.detail?.position?.targetColor)
    .toBe("#ad6588");
  expect(t.errors).toEqual([]);
});

test("all drawing menu entries can be placed and removed in the browser", async ({
  page,
}) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1440, height: 960 });
  const t = await fixture(page, "approved", "drawing");
  await expect(page.locator(".ohlc")).toBeVisible();
  page.on("dialog", (d) => d.accept("North|South;East|West"));
  const ink = page.locator(".ink");
  const bounds = (await ink.boundingBox())!;
  const point = (i: number) => ({
    x: bounds.x + 90 + i * 68,
    y: bounds.y + 220 + i * 13 + 90 * (i % 2),
  });
  for (const group of toolGroups.slice(1)) {
    for (const tool of Object.values(group.sections).flat()) {
      await test.step(tool, async () => {
        await page.getByLabel(group.name + " tools", { exact: true }).click();
        await page
          .locator(".toolMenu")
          .getByText(tool, { exact: true })
          .click();
        const start = point(0);
        if (strokes.includes(tool)) {
          await page.mouse.move(start.x, start.y);
          await page.mouse.down();
          await page.mouse.move(start.x + 130, start.y + 70, { steps: 4 });
          await page.mouse.up();
        } else {
          const count = tool.endsWith("position")
            ? 1
            : freePaths.includes(tool)
              ? 3
              : anchorCount(tool);
          for (let i = 0; i < count; i++) {
            const p = point(i);
            await page.mouse.click(p.x, p.y);
          }
          if (freePaths.includes(tool)) await page.keyboard.press("Enter");
        }
        await expect(page.getByTitle("Drawing settings"), tool).toBeVisible({
          timeout: 2000,
        });
        await page.getByTitle("Delete drawing", { exact: true }).click();
        await expect(page.locator(".drawingBar")).toHaveCount(0);
        expect(t.errors, tool).toEqual([]);
      });
    }
  }
});
test("position presets persist with separate prices across devices", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  const storage = { rev: 0 };
  const t = await fixture(page, "approved", "closed", storage);
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.getByTitle("Favorite tool · Long position").click();
  await page.locator(".ink").click({ position: { x: 170, y: 280 } });
  await page.getByTitle("Drawing settings").click();
  await page.getByText("Graphite / pink").click();
  await page
    .getByLabel("Use these colours and risk settings for new positions")
    .check();
  await page.getByLabel("Always show statistics").check();
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await expect
    .poll(
      () =>
        (t.body()?.style as import("../src/domain").Style)?.detail?.position
          ?.stopColor,
    )
    .toBe("#e50077");
  const tab = await page
    .context()
    .browser()!
    .newPage({ viewport: { width: 1366, height: 900 } });
  const other = await fixture(tab, "approved", "closed", storage);
  await expect(tab.locator(".ohlc")).toBeVisible();
  await tab.getByTitle("Favorite tool · Short position").click();
  await tab.locator(".ink").click({ position: { x: 330, y: 240 } });
  await expect(
    tab.getByLabel("Position stop colour", { exact: true }),
  ).toHaveValue("#e50077");
  await expect(tab.locator(".planTags time:visible")).toHaveCount(2);
  await expect
    .poll(
      () =>
        (
          (
            other.body()?.draw as Record<
              string,
              import("../src/domain").Shape[]
            >
          )?.XAUUSD ?? []
        ).length,
    )
    .toBe(2);
  const shapes = (
    other.body()!.draw as Record<string, import("../src/domain").Shape[]>
  ).XAUUSD;
  expect(shapes[0].points).not.toEqual(shapes[1].points);
  expect(shapes[1].detail?.position?.alwaysShow).toBe(true);
  await tab.close();
  expect([...t.errors, ...other.errors]).toEqual([]);
});

test("Pine compiler checks a draft without saving, navigates errors and attaches a working function", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const t = await fixture(page);
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.getByTitle("Script and strategy tools").click();
  const panel = page.locator(".lab"),
    editor = panel.locator(".cm-content"),
    status = panel.locator(".labNotice");
  await panel.getByLabel("Open script").selectOption("compiler");
  await expect(editor).toContainText("var int streak");
  await panel.getByRole("button", { name: "Compile", exact: true }).click();
  await expect(status).toContainText(
    "Compiled · v6 subset · Momentum streak · 2 plots",
  );
  await expect(page.locator(".customPlot")).toHaveCount(0);
  expect(t.body()?.programs ?? []).toEqual([]);
  expect(t.body()?.links ?? {}).toEqual({});
  if (process.env.DX_SHOTS)
    await page.screenshot({ path: "/tmp/dx-compile.png" });
  await editor.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(
    '//@version=5\nindicator("Draft")\nplot(missing)\nplot(close)',
  );
  await expect(status).toHaveCount(0);
  await page.keyboard.press("Control+Shift+Enter");
  await expect(status).toContainText("Line 3 · Unknown series missing");
  await status.getByTitle("Go to line 3").click();
  await expect
    .poll(() => page.evaluate(() => getSelection()?.toString()))
    .toBe("plot(missing)");
  await page.keyboard.insertText("plot(ta.ema(close, 3))");
  await page.keyboard.press("Control+Shift+Enter");
  await expect(status).toContainText("Compiled · v5 subset · Draft · 2 plots");
  expect(t.body()?.programs ?? []).toEqual([]);
  page.once("dialog", (d) => d.accept());
  await panel.getByLabel("Open script").selectOption("compiler");
  await page.setViewportSize({ width: 390, height: 844 });
  await panel.getByTitle("Maximize analysis panel").click();
  const button = panel.getByRole("button", { name: "Compile", exact: true });
  await expect(button).toBeInViewport();
  await button.click();
  await expect(status).toContainText("Compiled · v6 subset");
  if (process.env.DX_SHOTS)
    await page.screenshot({ path: "/tmp/dx-compile-phone.png" });
  await panel.getByText("Add to chart", { exact: true }).click();
  await expect(status).toContainText("Added to chart · Momentum streak");
  await expect
    .poll(() => JSON.stringify(t.body()?.programs))
    .toContain("var int streak");
  await panel.getByTitle("Collapse analysis panel").click();
  await expect(page.locator(".customPlot")).toContainText("Momentum streak");
  expect(t.errors).toEqual([]);
});

test("Pine workspace imports a private library, inspects confirmed values, requests only the approved context and draws chart objects", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const t = await fixture(page, "approved", "closed", {
    rev: 1,
    body: { schemaVersion: 2, studyValues: true },
  });
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.getByTitle("Script and strategy tools").click();
  const lab = page.locator(".lab"),
    editor = lab.locator(".cm-content"),
    status = lab.locator(".labNotice");
  const type = async (source: string) => {
    await editor.click();
    await page.keyboard.press("Control+a");
    await page.keyboard.insertText(source);
  };
  await type(
    '//@version=6\nlibrary("Tools")\nexport midpoint(float a, float b) => math.avg(a,b)',
  );
  await lab.getByRole("button", { name: "Save", exact: true }).click();
  await expect(status).toContainText("import local/Tools/1");
  // Local save finishes before the debounced workspace write. Establish the
  // persisted revision before proving that Inspect leaves it unchanged.
  await expect.poll(() => t.body()?.programs).toHaveLength(1);
  const saved = JSON.stringify(t.body()?.programs);
  await lab.getByTitle("New indicator").click();
  const seen: string[] = [];
  page.on("request", (req) => {
    if (req.url().includes("/history?symbol=EURUSD")) seen.push(req.url());
  });
  await type(`//@version=6
indicator("Band study", overlay=true)
import local/Tools/1 as kit
middle = kit.midpoint(high, low)
alt = request.security("EURUSD","15",ta.ema(close,3))
a = plot(middle+1, "Upper")
b = plot(middle-1, "Lower")
fill(a,b,color.new(color.silver,75))
plot(alt, "Secondary",style=plot.style_stepline)
var table tab = table.new(position.top_right,1,1)
if barstate.islast
    line.new(bar_index-15,low[15],bar_index,close,color=color.gray)
    box.new(bar_index-12,high,bar_index,low,bgcolor=#aaaaaa40)
    label.new(bar_index,close,"Last",color=color.black,textcolor=color.white)
    table.cell(tab,0,0,"Observed",text_color=color.white,bgcolor=color.black)`);
  await lab.getByRole("button", { name: "Compile", exact: true }).click();
  await expect(status).toContainText("Band study · 3 plots");
  expect(seen.length).toBe(0);
  await lab.getByRole("button", { name: "Inspect", exact: true }).click();
  await expect(status).toContainText("Previous → last closed bar");
  await expect(status).toContainText("Secondary");
  expect(seen).toHaveLength(1);
  expect(JSON.stringify(t.body()?.programs)).toBe(saved);
  await lab.getByText("Add to chart", { exact: true }).click();
  await expect(status).toContainText("Added to chart · Band study");
  await expect.poll(() => seen.length).toBeGreaterThanOrEqual(3);
  await expect(page.locator(".customPlot")).toContainText("Band study");
  await page
    .locator(".surface")
    .first()
    .hover({ position: { x: 390, y: 250 } });
  await expect(page.locator(".customPlot")).toContainText(/Script\s+\d/);
  expect(
    seen.every(
      (s) => s === "https://test-dx.example/history?symbol=EURUSD&interval=15m",
    ),
  ).toBe(true);
  if (process.env.DX_PINE_SHOTS)
    await page.screenshot({ path: "/tmp/indicator.png" });
  await lab.getByText(/^Detach /).click();
  await expect(page.locator(".customPlot")).toHaveCount(0);
  expect(t.errors).toEqual([]);
});

test("Pine chart reuses its worker across live snapshots and isolates varip", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const t = await fixture(page, "approved", "pine-live", {
    rev: 1,
    body: { schemaVersion: 2, studyValues: true },
  });
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.getByTitle("Script and strategy tools").click();
  const lab = page.locator(".lab");
  await lab.locator(".cm-content").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(`//@version=6
indicator("Updates")
varip int count = 0
if barstate.isnew
    count := 0
count += 1
plot(count,style=plot.style_histogram)`);
  await lab.getByText("Add to chart", { exact: true }).click();
  const label = page.locator(".customPlot");
  await expect(label).toContainText(/Script\s+1/);
  const stamp = Date.now();
  t.tick(130.2, stamp);
  await expect(label).toContainText(/Developing\s+1/);
  t.tick(130.34, stamp + 1);
  await expect(label).toContainText(/Developing\s+2/);
  t.tick(130.5, stamp + 2);
  await expect(label).toContainText(/Developing\s+3/);
  expect(t.errors).toEqual([]);
});

test("Pine marker-only overlays draw to the chart canvas and detach cleanly", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    const native = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, width) {
      if (text === "Marker test label") this.canvas.dataset.marker = "shown";
      if (width === undefined) native.call(this, text, x, y);
      else native.call(this, text, x, y, width);
    };
  });
  const t = await fixture(page, "approved", "closed");
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.getByTitle("Script and strategy tools").click();
  const lab = page.locator(".lab");
  await lab.locator(".cm-content").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(`//@version=6
indicator("Marker events", overlay=true)
plotshape(barstate.islast, "Hit", shape.triangleup, location.belowbar, color.silver, text="Marker test label")
plotchar(barstate.islast, char="X", location=location.top)`);
  await lab.getByText("Add to chart", { exact: true }).click();
  await expect(page.locator(".customPlot")).toContainText("Marker events");
  await expect(
    page.locator('canvas[data-marker="shown"]').first(),
  ).toBeVisible();
  await lab.getByText(/^Detach /).click();
  await expect(page.locator(".customPlot")).toHaveCount(0);
  expect(t.errors).toEqual([]);
});
test("Pine broken lines and conditional fills render while hidden plot references stay out of Inspect", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    const stroke = CanvasRenderingContext2D.prototype.stroke;
    const fill = CanvasRenderingContext2D.prototype.fill;
    CanvasRenderingContext2D.prototype.stroke = function (...args: unknown[]) {
      if (this.strokeStyle === "#454545")
        this.canvas.dataset.brokenLine = "visible";
      Reflect.apply(stroke, this, args);
    };
    CanvasRenderingContext2D.prototype.fill = function (...args: unknown[]) {
      if (this.fillStyle === "#5c5c5c") this.canvas.dataset.band = "visible";
      Reflect.apply(fill, this, args);
    };
  });
  const t = await fixture(page, "approved", "closed");
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.getByTitle("Script and strategy tools").click();
  const lab = page.locator(".lab");
  await lab.locator(".cm-content").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(`//@version=6
indicator("Alternating", overlay=true)
const string section = "Appearance"
const color pen = #454545
enabled = input.bool(true, "Active", group=section)
ok = enabled and bar_index % 4 != 0
a = plot(ok ? high : na, "Upper line", color=pen, style=plot.style_linebr)
b = plot(low, "Hidden helper", display=display.none, editable=false)
fill(a,b,color=ok ? #5c5c5c : na)`);
  await lab.getByRole("button", { name: "Inspect", exact: true }).click();
  const status = lab.locator(".labNotice");
  await expect(status).toContainText("Upper line");
  await expect(status).toContainText("Appearance");
  await expect(status).not.toContainText("Hidden helper");
  await lab.getByText("Add to chart", { exact: true }).click();
  await expect(
    page.locator('canvas[data-broken-line="visible"]').first(),
  ).toBeVisible();
  await expect(
    page.locator('canvas[data-band="visible"]').first(),
  ).toBeVisible();
  expect(t.errors).toEqual([]);
});
test("Minute tuple study loads earlier pages and draws time-anchored zones", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    const native = CanvasRenderingContext2D.prototype.fillRect;
    CanvasRenderingContext2D.prototype.fillRect = function (x, y, w, h) {
      if (
        typeof this.fillStyle === "string" &&
        this.fillStyle.startsWith("rgba(242, 54, 69,") &&
        w > 0 &&
        h > 0
      )
        this.canvas.dataset.zone = "red";
      if (
        typeof this.fillStyle === "string" &&
        this.fillStyle.startsWith("rgba(76, 175, 80,") &&
        w > 0 &&
        h > 0
      )
        this.canvas.dataset.lower = "green";
      native.call(this, x, y, w, h);
    };
  });
  const t = await fixture(page, "approved", "minute-study");
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.getByTitle("Script and strategy tools").click();
  const lab = page.locator(".lab");
  await lab.locator(".cm-content").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(
    readFileSync("tests/fixtures/midnight.pine", "utf8"),
  );
  await lab.getByText("Add to chart", { exact: true }).click();
  await expect(page.locator(".customPlot")).toContainText("Midnight OR");
  await expect(
    page.locator('canvas[data-lower="green"][data-zone="red"]').first(),
  ).toBeVisible();
  expect(t.sourceReads()).toBeGreaterThan(3);
  expect(t.errors).toEqual([]);
});

test("moving an unselected drawing keeps the panned candle viewport fixed", async ({
  page,
}) => {
  const t = await fixture(page, "approved", "closed");
  await expect(page.locator(".ohlc")).toBeVisible();
  const box = (await page.locator(".ink").boundingBox())!;
  const drag = async (x: number, y: number, dx: number, dy: number) => {
    await page.mouse.move(box.x + x, box.y + y);
    await page.mouse.down();
    await page.mouse.move(box.x + x + dx, box.y + y + dy, { steps: 8 });
    await page.mouse.up();
  };
  const drawings = () =>
    (t.body()?.draw as Record<string, import("../src/domain").Shape[]>)
      ?.XAUUSD ?? [];
  await drag(240, 250, 150, 0);
  await page.getByTitle("Favorite tool · Rectangle").click();
  await drag(120, 170, 180, 140);
  await expect.poll(() => drawings().length).toBe(1);
  await page.getByTitle("Deselect drawing").click();
  const before = drawings()[0].points;
  const surface = page.locator(".surface canvas").first();
  const pixels = () =>
    surface.evaluate((el) => (el as HTMLCanvasElement).toDataURL());
  const original = await pixels();
  await drag(210, 240, 70, 40);
  await page.mouse.move(5, 5);
  await expect
    .poll(async () => (await pixels()) === original, { timeout: 3000 })
    .toBe(true);
  await expect
    .poll(() => drawings()[0].points, { timeout: 3500 })
    .not.toEqual(before);
  expect(t.errors).toEqual([]);
});

test("last applied drawing settings survive a reload and stay independent by tool", async ({
  page,
}) => {
  const t = await fixture(page, "approved", "closed");
  await expect(page.locator(".ohlc")).toBeVisible();
  const shapes = () =>
    (t.body()?.draw as Record<string, import("../src/domain").Shape[]>)
      ?.XAUUSD ?? [];
  const place = async (name: string, x: number) => {
    await page.getByTitle("Favorite tool · " + name).click();
    const ink = page.locator(".ink");
    await ink.click({ position: { x, y: 220 } });
    await ink.click({ position: { x: x + 130, y: 370 } });
    await expect(page.getByTitle("Drawing settings")).toBeVisible();
  };
  await place("Rectangle", 130);
  await page.getByLabel("Drawing colour", { exact: true }).fill("#814267");
  await page.getByLabel("Drawing thickness").selectOption("4");
  await page.getByLabel("Drawing line style").selectOption("Dashed");
  await page.getByTitle("Drawing settings").click();
  await page.getByLabel("Middle line").uncheck();
  await page.getByLabel("Background colour", { exact: true }).fill("#923871");
  await page
    .locator(".objectEditor input[type=range]")
    .first()
    .press("ArrowRight");
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await expect.poll(() => shapes()[0]?.detail?.fill).toBe(18);
  await place("Trend line", 290);
  await expect(
    page.getByLabel("Drawing colour", { exact: true }),
  ).not.toHaveValue("#814267");
  await page.getByLabel("Drawing colour", { exact: true }).fill("#efe109");
  await expect.poll(() => shapes()[1]?.color).toBe("#efe109");
  await page.reload();
  await expect(page.locator(".ohlc")).toBeVisible();
  await place("Rectangle", 470);
  await expect.poll(() => shapes()[2]?.color).toBe("#814267");
  expect(shapes()[2]).toMatchObject({
    width: 4,
    dash: "Dashed",
    detail: { midline: false, fill: 18, fillColor: "#923871" },
  });
  expect(shapes()[2].points).not.toEqual(shapes()[0].points);
  await place("Trend line", 200);
  await expect(page.getByLabel("Drawing colour", { exact: true })).toHaveValue(
    "#efe109",
  );
  expect(t.errors).toEqual([]);
});

test.describe("phone touch gestures", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  test("touch drag moves the drawing without scrolling candles, and blank space pans", async ({
    page,
  }) => {
    const t = await fixture(page, "approved", "closed");
    await expect(page.locator(".ohlc")).toBeVisible();
    const shapes = () =>
      (t.body()?.draw as Record<string, import("../src/domain").Shape[]>)
        ?.XAUUSD ?? [];
    const client = await page.context().newCDPSession(page);
    const swipe = async (
      x: number,
      y: number,
      dx: number,
      dy: number,
      beforeRelease?: () => Promise<void>,
    ) => {
      await client.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x, y }],
      });
      for (let i = 1; i <= 10; i++)
        await client.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [{ x: x + (dx * i) / 10, y: y + (dy * i) / 10 }],
        });
      await beforeRelease?.();
      await client.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
    };
    const b = (await page.locator(".ink").boundingBox())!;
    await page.getByTitle("Favorite tool · Rectangle").tap();
    const guide = page.locator(".drawingAim");
    await expect(guide.locator("output")).not.toBeEmpty();
    await expect(guide.locator("time")).not.toBeEmpty();
    await expect(page.locator(".aimHint")).toContainText(
      "Move cursor to start",
    );
    const startPrice = await guide.locator("output").innerText();
    // A first tap only positions the guide. Confirmation can be anywhere.
    await page.touchscreen.tap(b.x + 60, b.y + 210);
    await expect(page.locator(".aimHint")).toContainText("Tap to set first");
    await expect(guide.locator("output")).not.toHaveText(startPrice);
    const firstLabel = await guide.locator("output").innerText();
    const firstPrice = Number(firstLabel);
    await page.touchscreen.tap(b.x + 230, b.y + 415);
    await expect(page.locator(".aimHint")).toContainText("Move to next");
    await swipe(b.x + 95, b.y + 368, 160, 140);
    await expect(page.locator(".aimHint")).toContainText("Tap to finish");
    await expect(guide.locator("output")).not.toHaveText(firstLabel);
    expect(shapes()).toHaveLength(0);
    const lastPrice = Number(await guide.locator("output").innerText());
    if (process.env.DX_SHOTS) await page.screenshot({ path: "/tmp/aim.png" });
    await page.touchscreen.tap(b.x + 60, b.y + 480);
    await expect(guide).toHaveCount(0);
    await expect.poll(() => shapes().length).toBe(1);
    expect(shapes()[0].points[0].p).toBeCloseTo(firstPrice, 2);
    expect(shapes()[0].points[1].p).toBeCloseTo(lastPrice, 2);
    if (process.env.DX_SHOTS)
      await page.screenshot({ path: "/tmp/dx-selected.png" });
    await page.getByTitle("Drawing actions").tap();
    await expect(
      page.getByText("Duplicate drawing", { exact: true }),
    ).toBeVisible();
    await page.getByLabel("Close Rectangle", { exact: true }).tap();
    await page.touchscreen.tap(b.x + 60, b.y + 470);
    await expect(page.locator(".drawingBar")).toHaveCount(0);
    const before = shapes()[0].points;
    const pixels = () =>
      page
        .locator(".surface canvas")
        .first()
        .evaluate((el) => (el as HTMLCanvasElement).toDataURL());
    const original = await pixels();
    await swipe(b.x + 140, b.y + 280, 50, 50);
    await expect
      .poll(() => shapes()[0].points, { timeout: 4000 })
      .not.toEqual(before);
    expect((await pixels()) === original).toBe(true);
    await page.touchscreen.tap(b.x + 60, b.y + 470);
    await swipe(b.x + 70, b.y + 430, 120, 0);
    await expect.poll(async () => (await pixels()) !== original).toBe(true);
    const grip = page.getByLabel("Move favorites toolbar");
    const g = (await grip.boundingBox())!;
    await swipe(g.x + 8, g.y + 13, 2, 105);
    await expect.poll(() => t.body()?.phoneFavoriteSpot).toBeTruthy();
    await page.getByTitle("Drawing tools", { exact: true }).tap();
    await page.getByLabel("Expand sheet", { exact: true }).tap();
    await expect(
      page.getByLabel("Reduce sheet", { exact: true }),
    ).toBeVisible();
    await page.getByLabel("Search drawings").fill("parallel");
    await page
      .getByRole("button", { name: "Parallel channel", exact: true })
      .tap();
    await expect(page.locator(".phoneSheet")).toHaveCount(0);
    await expect(page.locator(".aimHint")).toContainText("1 / 3");
    await swipe(b.x + 145, b.y + 540, -50, -90);
    await expect(page.locator(".aimHint")).toContainText("Tap to set first");
    await page.touchscreen.tap(b.x + 48, b.y + 580);
    await expect(page.locator(".aimHint")).toContainText("2 / 3");
    await page.getByLabel("Cancel drawing", { exact: true }).tap();
    await expect(guide).toHaveCount(0);
    expect(shapes()).toHaveLength(1);
    await page.getByTitle("More tools").tap();
    if (process.env.DX_SHOTS)
      await page.screenshot({ path: "/tmp/dx-hub.png" });
    await page.getByTitle("Chart settings").tap();
    await expect(page.getByLabel("Bullish body")).toBeVisible();
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    const symbol = page.getByTitle("Symbol search", { exact: true });
    const sym = (await symbol.boundingBox())!;
    await swipe(sym.x + 20, sym.y + 15, 0, 32, async () => {
      await expect(page.locator(".wheelPreview .here")).toContainText("NZDUSD");
      await expect(page.locator(".legend b")).toHaveText("XAUUSD");
      const labels = await symbol
        .locator(".rollingValue b")
        .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().y));
      expect(labels[1] - labels[0]).toBeCloseTo(22);
      expect(labels[2] - labels[1]).toBeCloseTo(22);
      if (process.env.DX_SHOTS)
        await page.screenshot({ path: "/tmp/wheel.png" });
    });
    await expect(symbol).toHaveText("NZDUSD");
    await expect(page.locator(".legend b")).toHaveText("NZDUSD");
    for (const title of ["Intervals", "Symbol search"]) {
      const picker = page.getByTitle(title, { exact: true });
      const v = await picker.innerText();
      const r = (await picker.boundingBox())!;
      await swipe(r.x + 18, r.y + 20, 0, -32);
      await expect(picker).not.toHaveText(v);
      await expect(page.locator(".wheelPreview")).toHaveCount(0);
      await expect(picker).not.toHaveText(v);
    }
    await expect(symbol).toHaveText("XAUUSD");
    await symbol.tap();
    await expect(page.getByPlaceholder("Search symbols")).toBeVisible();
    expect(t.errors).toEqual([]);
  });
});

test("manual scale holds through drawing placement, movement and edit", async ({
  page,
}) => {
  const t = await fixture(page, "approved", "closed");
  await expect(page.locator(".ohlc")).toBeVisible();
  const b = (await page.locator(".ink").boundingBox())!;
  const drag = async (x: number, y: number, dx: number, dy: number) => {
    await page.mouse.move(b.x + x, b.y + y);
    await page.mouse.down();
    await page.mouse.move(b.x + x + dx, b.y + y + dy, { steps: 8 });
    await page.mouse.up();
    await page.mouse.move(5, 5);
  };
  const pixels = () =>
    page
      .locator(".surface canvas")
      .first()
      .evaluate((el) => (el as HTMLCanvasElement).toDataURL());
  const initial = await pixels();
  await drag(b.width + 16, 170, 0, 135);
  await expect.poll(async () => (await pixels()) !== initial).toBe(true);
  await drag(300, 250, 50, -80);
  await page.getByTitle("Favorite tool · Rectangle").click();
  const manual = await pixels();
  await drag(150, 170, 200, 120);
  await expect(page.getByTitle("Drawing settings")).toBeVisible();
  const first = () =>
    (t.body()?.draw as Record<string, import("../src/domain").Shape[]>)
      ?.XAUUSD?.[0];
  await expect.poll(() => first()?.tool).toBe("Rectangle");
  expect(
    (await pixels()) === manual,
    "placement reset manual price scale",
  ).toBe(true);
  const prior = first()!.points;
  await drag(250, 230, 60, 40);
  await expect.poll(() => first()?.points).not.toEqual(prior);
  expect((await pixels()) === manual, "moving changed candle pixels").toBe(
    true,
  );
  await page.getByLabel("Drawing thickness").selectOption("4");
  await expect.poll(() => first()?.width).toBe(4);
  expect((await pixels()) === manual, "style edit changed candle pixels").toBe(
    true,
  );
  expect(t.errors).toEqual([]);
});
test("wheel on price axis zooms prices without stretching time", async ({
  page,
}) => {
  const t = await fixture(page, "approved", "closed");
  await expect(page.locator(".ohlc")).toBeVisible();
  const b = (await page.locator(".ink").boundingBox())!;
  const pixels = () =>
    page.locator(".surface canvas").evaluateAll((els) =>
      (els as HTMLCanvasElement[])
        .filter((el) => el.width > 250)
        .filter((_, i) => i % 2 === 0)
        .map((el) => el.toDataURL()),
    );
  const [candles, time] = await pixels();
  expect(time).toBeTruthy();
  await page.mouse.move(b.x + b.width + 15, b.y + 210);
  await page.mouse.wheel(0, -120);
  await expect.poll(async () => (await pixels())[0] !== candles).toBe(true);
  expect(
    (await pixels())[1] === time,
    "time axis changed during price zoom",
  ).toBe(true);
  await page.mouse.move(b.x + 140, b.y + 210);
  await page.mouse.wheel(0, -120);
  await expect.poll(async () => (await pixels())[1] !== time).toBe(true);
  expect(t.errors).toEqual([]);
});

test("left log price scale supports inverted wheel zoom and honors the lock", async ({
  page,
}) => {
  const t = await fixture(page, "approved", "closed", {
    rev: 1,
    body: { mode: "Log", scaleSide: "Left", invert: true },
  });
  await expect(page.locator(".ohlc")).toBeVisible();
  const b = (await page.locator(".ink").boundingBox())!;
  expect(b.x).toBeGreaterThan(60);
  const capture = () =>
    page.locator(".surface canvas").evaluateAll((els) =>
      (els as HTMLCanvasElement[])
        .filter((el) => el.width > 250)
        .filter((_, i) => i % 2 === 0)
        .map((el) => el.toDataURL()),
    );
  const initial = await capture();
  await page.mouse.move(b.x - 18, b.y + b.height / 2);
  await page.mouse.wheel(0, 120);
  await expect.poll(async () => (await capture())[0] !== initial[0]).toBe(true);
  const after = await capture();
  expect(after[1] === initial[1]).toBe(true);
  expect(after[0].length).toBeGreaterThan(initial[0].length * 0.6);
  await page.getByTitle("Chart settings", { exact: true }).click();
  await page.getByRole("button", { name: "Scales", exact: true }).click();
  await expect(page.getByLabel("Scale", { exact: true })).toHaveValue("Log");
  await page.getByLabel("Lock scale dragging").check();
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await page.mouse.move(b.x - 18, b.y + b.height / 2);
  const locked = await capture();
  await page.mouse.wheel(0, -120);
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  const final = await capture();
  expect(final[0] === locked[0] && final[1] === locked[1]).toBe(true);
  expect(t.errors).toEqual([]);
});

test("switching symbols resets price digits on the chart and watchlist", async ({
  page,
}) => {
  const t = await fixture(page, "approved", "watch", {
    rev: 1,
    body: { pricePrecision: 1 },
  });
  const rows = page.locator(".watch .instrument");
  await expect(rows).toHaveCount(12);
  for (const [symbol, n] of [
    ["EURUSD", 5],
    ["USDJPY", 3],
    ["BTCUSD", 2],
    ["XAGUSD", 3],
    ["GBPUSD", 5],
    ["XAUUSD247", 3],
  ] as const) {
    const row = rows.filter({ hasText: symbol });
    const pattern = new RegExp("^\\d+\\.\\d{" + n + "}$");
    await expect(row.locator("button > span").first()).toHaveText(pattern);
    await row.click();
    await expect(page.locator(".legend b")).toHaveText(symbol);
    await expect(page.locator(".ohlc strong")).toHaveText([
      pattern,
      pattern,
      pattern,
      pattern,
    ]);
  }
  expect(t.errors).toEqual([]);
});

test("drawing settings preview instantly, cancel restores, and OK persists", async ({
  page,
}) => {
  const t = await fixture(page, "approved", "closed");
  await expect(page.locator(".ohlc")).toBeVisible();
  const shapes = () =>
    (t.body()?.draw as Record<string, import("../src/domain").Shape[]>)
      ?.XAUUSD ?? [];
  await page.getByTitle("Favorite tool · Rectangle").click();
  const ink = page.locator(".ink");
  await ink.click({ position: { x: 140, y: 160 } });
  await ink.click({ position: { x: 380, y: 300 } });
  await expect.poll(() => shapes().length).toBe(1);
  const original = shapes()[0];
  const pixels = () =>
    ink.evaluate((canvas: HTMLCanvasElement) => {
      const { data } = canvas
        .getContext("2d")!
        .getImageData(0, 0, canvas.width, canvas.height);
      let total = 0;
      for (let i = 0; i < data.length; i += 4)
        if (
          data[i] > 210 &&
          data[i + 1] < 40 &&
          data[i + 2] < 40 &&
          data[i + 3] > 100
        )
          total++;
      return total;
    });
  await page.getByTitle("Drawing settings").click();
  const dialog = page.getByRole("dialog", { name: "Rectangle" });
  await dialog.getByLabel("Colour", { exact: true }).fill("#ff0000");
  await expect.poll(pixels).toBeGreaterThan(30);
  const before = await pixels();
  await dialog.getByLabel("Width", { exact: true }).fill("8");
  await expect.poll(pixels).toBeGreaterThan(before * 2);
  expect(shapes()[0]).toEqual(original);
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect.poll(pixels).toBe(0);
  expect(shapes()[0]).toEqual(original);
  await page.getByTitle("Drawing settings").click();
  await dialog.getByLabel("Colour", { exact: true }).fill("#ff0000");
  await dialog.getByRole("button", { name: "OK", exact: true }).click();
  await expect.poll(() => shapes()[0].color).toBe("#ff0000");
  expect(t.errors).toEqual([]);
});

test("live candle price and countdown share a single scale label", async ({
  page,
}) => {
  const t = await fixture(page, "approved", "delayed");
  await expect(page.locator(".ohlc")).toContainText("144.33");
  t.resume();
  const label = page.getByLabel("Current price and candle close countdown");
  await expect(label).toBeVisible();
  await expect(label.locator("span").first()).toHaveText("144.330");
  await expect(label.locator("span").last()).toHaveText(/^\d{2}:\d{2}$/);
  const before = await label.locator("span").last().textContent();
  await expect(label.locator("span").last()).not.toHaveText(before!);
  expect(t.errors).toEqual([]);
});

test("chart fixes · Shift, temporary magnet, templates, Ctrl selection and undo", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1660, height: 960 });
  const t = await fixture(page);
  await expect(page.locator(".ohlc")).toBeVisible();
  const b = (await page.locator(".ink").boundingBox())!;
  const items = () =>
    (t.body()?.draw as Record<string, import("../src/domain").Shape[]>)
      ?.XAUUSD ?? [];
  const mouse = page.mouse,
    k = page.keyboard;
  await page.getByTitle("Favorite tool · Trend line").click();
  await mouse.move(b.x + 160, b.y + 230);
  await mouse.down();
  await mouse.move(b.x + 395, b.y + 260, { steps: 5 });
  await k.down("Shift");
  await mouse.up();
  await k.up("Shift");
  await expect.poll(() => items().length).toBe(1);
  expect(items()[0].points[0].p).toBe(items()[0].points[1].p);
  await k.down("Control");
  await expect(page.getByTitle("Magnet", { exact: true })).toHaveClass(/on/);
  await k.up("Control");
  await expect(page.getByTitle("Magnet", { exact: true })).not.toHaveClass(
    /on/,
  );
  await page.getByTitle("Drawing templates", { exact: true }).click();
  await page.getByText("Save drawing template as…").click();
  await page.getByLabel("Template name").fill("My line");
  await page.locator(".quickTemplates form button").click();
  await page.getByLabel("Drawing thickness").selectOption("5");
  await page.getByTitle("Drawing templates", { exact: true }).click();
  await page.getByText("My line", { exact: true }).click();
  await expect(page.getByLabel("Drawing thickness")).toHaveValue("2");
  await page.getByTitle("Favorite tool · Rectangle").click();
  await mouse.move(b.x + 200, b.y + 330);
  await mouse.down();
  await mouse.move(b.x + 380, b.y + 421, { steps: 4 });
  await mouse.up();
  await expect.poll(() => items().length).toBe(2);
  await page.getByTitle("Deselect drawing").click();
  await k.down("Control");
  await mouse.move(b.x + 100, b.y + 150);
  await mouse.down();
  await mouse.move(b.x + 450, b.y + 470, { steps: 6 });
  await mouse.up();
  await k.up("Control");
  await expect(page.locator(".groupSelection")).toContainText("2 selected");
  await page.getByTitle("Layout", { exact: true }).click();
  await k.press("Delete");
  await k.press("Escape");
  await expect(page.locator(".groupSelection")).toContainText("2 selected");
  await k.press("Delete");
  await expect.poll(() => items().length).toBe(0);
  await k.press("Control+z");
  await expect.poll(() => items().length).toBe(2);
  await k.press("Control+y");
  await expect.poll(() => items().length).toBe(0);
  expect(t.errors).toEqual([]);
});

test("chart fixes · independent symbols, folded studies and persistent position prices", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1918, height: 946 });
  const t = await fixture(page);
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.getByTitle("Indicators", { exact: true }).click();
  await page.getByText("RSI", { exact: true }).click();
  await page.getByTitle("Close", { exact: true }).click();
  await page.getByTitle("Collapse studies").click();
  await page.getByTitle("Favorite tool · Long position").click();
  const box = (await page.locator(".ink").boundingBox())!;
  await page.mouse.click(box.x + 300, box.y + 310);
  await page.getByTitle("Deselect drawing").click();
  await expect(page.locator(".planTags span:visible")).toHaveCount(3);
  await page.locator(".favs").getByText("5m", { exact: true }).click();
  await expect(page.getByTitle("Expand studies")).toBeVisible();
  await expect(page.locator(".planTags span:visible")).toHaveCount(3);
  await page.getByTitle("Layout", { exact: true }).click();
  await page.getByText("2 charts", { exact: true }).click();
  const names = page.locator(".legendName b");
  await expect(names).toHaveText(["XAUUSD", "XAGUSD"]);
  await page.locator(".legendName").nth(1).click();
  await page
    .getByRole("dialog", { name: "Symbol search" })
    .getByRole("button", { name: /^BTCUSD/ })
    .click();
  await expect(names).toHaveText(["XAUUSD", "BTCUSD"]);
  await expect
    .poll(
      () => (t.body()?.cells as { symbol: string }[] | undefined)?.[1].symbol,
    )
    .toBe("BTCUSD");
  await page.reload();
  await expect(names).toHaveText(["XAUUSD", "BTCUSD"]);
  await expect(page.getByTitle("Expand studies")).toBeVisible();
  expect(t.errors).toEqual([]);
});

test.describe("chart fixes · mobile", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  test("hold crosshair and tap plus for price actions, export chart", async ({
    page,
  }) => {
    const t = await fixture(page);
    await expect(page.locator(".ohlc")).toBeVisible();
    const b = (await page.locator(".ink").boundingBox())!;
    const client = await page.context().newCDPSession(page);
    await client.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: b.x + 145, y: b.y + 310 }],
    });
    await expect(page.getByTitle("Price actions")).toBeVisible();
    await client.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await page.getByTitle("Price actions").tap({ timeout: 3500 });
    await expect(page.getByText(/Add alert on XAUUSD/)).toBeVisible();
    await page.getByText(/Horizontal line at/).tap();
    await expect(page.locator(".drawingBar")).toBeVisible();
    await page.getByTitle("Deselect drawing").tap();
    await page.getByTitle("Image options").tap();
    const file = page.waitForEvent("download");
    await page.getByText("Save chart image").tap();
    const image = await file;
    expect(image.suggestedFilename()).toBe("XAUUSD-15m.png");
    const png = readFileSync(await image.path());
    expect(png.readUInt32BE(16)).toBeGreaterThan(b.width);
    expect(png.readUInt32BE(20)).toBeGreaterThan(b.height + 80);
    if (process.env.DX_SHOTS) await image.saveAs("../../check/snapshot.png");
    expect(t.errors).toEqual([]);
  });
  test("Midnight OR inputs, graphic style, visibility and cancel", async ({
    page,
  }) => {
    const source = readFileSync("tests/fixtures/midnight.pine", "utf8"),
      title = "Midnight OR - Auto STDV Zones";
    const t = await fixture(page, "approved", "minute-study", {
      rev: 1,
      body: {
        schemaVersion: 2,
        programs: [{ id: "a", source, title }],
        links: { 0: "a" },
      },
    });
    const gear = page.getByTitle(title + " settings");
    await gear.tap({ timeout: 6000 });
    await expect(page.getByLabel("Timezone Mode")).toBeVisible();
    if (process.env.DX_SHOTS)
      await page.screenshot({
        animations: "disabled",
        path: "../../check/inputs.png",
      });
    await page.getByLabel("Midnight Opening Range start").fill("00:05");
    await page.getByText("Cancel", { exact: true }).tap();
    await gear.tap();
    await expect(page.getByLabel("Midnight Opening Range start")).toHaveValue(
      "00:01",
    );
    await page.getByLabel("Extend Zones (Hours)").fill("12");
    await page.locator(".studySwitch").getByText("Style").tap();
    await page.getByLabel("Boxes", { exact: true }).uncheck();
    await page.locator(".studySwitch").getByText("Visibility").tap();
    await page.getByLabel("Visible on").selectOption("15m");
    await page.getByRole("button", { name: "Ok", exact: true }).tap();
    await expect
      .poll(() => JSON.stringify(t.body()?.scriptOptions))
      .toContain('Extend Zones (Hours)":12');
    await expect(page.locator(".customPlot")).toContainText(title);
    expect(t.errors).toEqual([]);
  });
});

test("opt-in interval and instrument sync leaves inactive slots unchanged", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1918, height: 946 });
  const t = await fixture(page);
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.getByTitle("Chart settings", { exact: true }).click();
  await page
    .getByRole("button", { name: "Synchronization", exact: true })
    .click();
  for (const name of ["Instrument", "Interval"])
    await page.getByRole("checkbox", { name, exact: true }).check();
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await page.getByTitle("Layout", { exact: true }).click();
  await page.getByText("2 charts", { exact: true }).click();
  await page.locator(".legendName").nth(1).click();
  await page
    .getByRole("dialog", { name: "Symbol search" })
    .getByRole("button", { name: /^EURUSD/ })
    .click();
  await expect(page.locator(".legendName b")).toHaveText(["EURUSD", "EURUSD"]);
  await page.locator(".favs").getByText("5m", { exact: true }).click();
  await expect
    .poll(() =>
      (t.body()?.cells as { symbol: string; frame: string }[] | undefined)
        ?.slice(0, 3)
        .map((c) => [c.symbol, c.frame]),
    )
    .toEqual([
      ["EURUSD", "5m"],
      ["EURUSD", "5m"],
      [symbols[2], "15m"],
    ]);
  expect(t.errors).toEqual([]);
});

test("toolbar cycles every configured symbol, chart type and preset interval", async ({
  page,
}) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 1918, height: 946 });
  const t = await fixture(page, "approved", "precision");
  const loaded = async () => expect(page.locator(".ohlc")).toBeVisible();
  await loaded();
  for (const symbol of symbols) {
    await page.getByTitle("Symbol search", { exact: true }).click();
    await page.getByRole("searchbox", { name: "Search symbols" }).fill(symbol);
    await page
      .locator(".symbolRows")
      .getByRole("button", { name: new RegExp("^" + symbol + "\\b") })
      .click();
    await expect(page.locator(".legendName b")).toHaveText(symbol);
    await loaded();
  }
  for (const type of chartTypes) {
    const selector = page.getByTitle("Chart type", { exact: true });
    await selector.selectOption(type);
    await expect(selector).toHaveValue(type);
    await loaded();
  }
  const intervals = page.getByTitle("Intervals", { exact: true });
  const input = page.getByLabel("Search or enter interval");
  await intervals.click();
  await input.fill("invalid");
  await input.press("Escape");
  const inputs: Record<string, string> = {
    " 7H ": "7h",
    "240": "4h",
    "1440m": "1d",
    "48H": "2d",
  };
  for (const frame of [...frames, ...Object.keys(inputs)]) {
    await intervals.click();
    await expect(input).toHaveValue("");
    await input.fill(frame);
    await input.press("Enter");
    await expect(page.locator(".venue")).toContainText(inputs[frame] ?? frame);
    await loaded();
  }
  expect(t.errors).toEqual([]);
});

for (const width of [390, 1920]) {
  test.describe("Restore drawing favorites at " + width, () => {
    test.use({ viewport: { width, height: 844 }, hasTouch: width === 390 });
    test("hidden toolbar can be restored on chart and stays after reload", async ({
      page,
    }) => {
      const t = await fixture(page, "approved", "closed", {
        rev: 1,
        body: {
          schemaVersion: 2,
          showFavorites: false,
          favoriteTools: ["Trend line", "Rectangle"],
        },
      });
      const restore = page.getByRole("button", {
        name: "Restore favorite drawing tools",
      });
      const bar = page.getByRole("toolbar", { name: "Favorite drawing tools" });
      await expect(restore).toBeVisible();
      if (width === 390) await restore.tap();
      else await restore.click();
      await expect(bar).toBeVisible();
      await expect.poll(() => t.body()?.showFavorites).toBe(true);
      await page.reload();
      await expect(bar).toBeVisible();
      const chart = (await page.locator(".charts").boundingBox())!;
      const rect = (await bar.boundingBox())!;
      expect(rect.y).toBeGreaterThanOrEqual(chart.y);
      expect(rect.y + rect.height).toBeLessThanOrEqual(chart.y + chart.height);
      await expect(bar.getByTitle("Favorite tool · Rectangle")).toBeVisible();
      await bar.getByTitle("Favorite tool · Trend line").click();
      expect(t.errors).toEqual([]);
    });
  });
}
