import { test, expect, Page } from "@playwright/test";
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
  mode: "closed" | "delayed" | "unavailable" | "multi" | "admin" = "closed",
  storage: Workspace = { rev: 0 },
) {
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
            time: (Math.floor(time / 900) - 320 + i) * 900,
            open,
            high: Math.max(open, close) + 0.3,
            low: Math.min(open, close) - 0.3,
            close,
          };
        });
    await route.fulfill({ json: { bars, digits: 2 } });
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
    resume,
  };
}
test("access, verification form and phone", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Welcome back")).toBeVisible();
  if (process.env.DX_SHOTS) await page.screenshot({ path: "../../access.png" });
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
  await page.getByTitle("Layout").click();
  await page.getByText("2 charts", { exact: true }).click();
  await expect(page.locator(".chart")).toHaveCount(2);
  await page.getByTitle("Layout").click();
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
    await page.screenshot({ path: "../../workspace.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTitle("Indicators", { exact: true })).toBeVisible();
  await page.getByTitle("Watchlist", { exact: true }).click();
  await page.getByTitle("Watchlist", { exact: true }).click();
  if (process.env.DX_SHOTS) await page.screenshot({ path: "../../mobile.png" });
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
    "111.00",
    "160.70",
    "101.00",
    "144.33",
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
  if (process.env.DX_SHOTS) await page.screenshot({ path: "../../empty.png" });
  await page.getByTitle("More tools").click();
  await expect(page.getByTitle("Screenshot")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Retry history" }).click();
  await expect(page.locator(".ohlc")).toBeVisible();
  expect(t.requests()).toBeGreaterThanOrEqual(2);
  expect(t.errors).toEqual([]);
});

test("eight charts, chart export, and Ichimoku fill", async ({ page }) => {
  const t = await fixture(page);
  await expect(page.locator(".ohlc")).toBeVisible();
  await page.getByTitle("Layout").click();
  await page.getByText("8 charts", { exact: true }).click();
  await expect(page.locator(".chart .ohlc")).toHaveCount(8);
  await page.getByTitle("Layout").click();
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
  if (process.env.DX_SHOTS) await page.screenshot({ path: "../../cloud.png" });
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
  await page.locator(".formGrid select").selectOption("1h");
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
  await page.getByTitle("Administration", { exact: true }).click();
  const panel = page.locator(".panel");
  await expect(panel.locator(".monitor")).toContainText("Community data Off");
  await expect(panel.locator(".healthStats b")).toHaveText([
    "0/11",
    "0/11",
    "0/11",
  ]);
  await panel.getByText("Instrument status").click();
  await expect(panel.locator("tbody tr")).toHaveCount(11);
  await expect(panel.locator("tbody tr").first()).toContainText("Unavailable");
  await panel.getByText("Instrument status").click();
  await expect(
    panel.getByRole("button", { name: "Approve", exact: true }),
  ).toHaveCount(1);
  if (process.env.DX_SHOTS) await page.screenshot({ path: "../../admin.png" });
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
