# Test results

23 December 2026 · Professional chart workspace candidate

## Isolated release build

| Check | Result | Scope |
| --- | --- | --- |
| TypeScript, ESLint, Next production build | Passed | Node 24, local test origins. |
| Frontend unit tests | 21 passed | Frame boundaries, aggregation, late and duplicate ticks, replay, study prefix stability, drawing anchors, sync conflicts, configuration compatibility and rejection of invalid files. |
| Independent numerical reference | 21 of 21 output series passed | TA-Lib 0.8.4, 420 deterministic bars per series, warm-up included, relative and absolute tolerance 1e-8. See frontend/tests/reference.py for the exact definitions. |
| Python and Ruff | 46 tests passed, lint passed | Includes two parameterized sets of eleven symbols, closed-bar screening, credentials withheld from logs, origins, roles, delivery, heartbeats and reconnect handling. One Starlette test-client deprecation warning. |
| Local PostgreSQL security harness | Passed | Ownership, roles, approval, suspension, session expiration, alerts and duplicate rejection. |
| Chromium Playwright | 23 passed in 55.5 s | Isolated auth, intercepted HTTP and socket fixtures. No production credentials or quotes in tests. |
| PWA | Passed in desktop Chromium | Activated service worker stored only five public resources. Offline navigation and reconnect restored sign-in. Installation on a real phone remains unverified. |

The independent series were SMA, EMA, WMA, DEMA, TEMA, linear regression, KAMA, ATR, RSI, ROC, momentum, Williams %R, CCI, standard deviation, TRIX, Chande Momentum Oscillator, Balance of Power, Ultimate Oscillator, accumulation/distribution, MFI and EMA-based PPO. All 60 studies produced finite values on the fixture and passed a prefix comparison. The latter checks future leakage, not numerical equivalence.

Browser tests include a pending user, password-form states, admin member controls, all eleven chart renderers, all nine grid counts, maximize and restore, drawing edit, grouping, lock and undo, named lists across two sessions, study style, saved defaults, template export, invalid import, data inspector, screener and single-pane replay. Reviewed dark desktop, phone and tablet output in Chromium. Sizes include 1280×720, 390×844, 360×780, 820×1180, 1180×820, 844×390 and 393×852. Responsive emulation cannot establish real hardware, iOS or Safari behavior. No exhaustive click or pixel-by-pixel comparison is claimed.

## Short performance sample

The test loads 320 bars per chart with intercepted responses. Time from navigation through an automated fixture login to the first visible OHLC line was 1,039 ms. Sixty animation-frame intervals were sampled while dispatching wheel events in the first chart.

| Charts | Median | 95th percentile | Total | Reported JS heap |
| --- | --- | --- | --- | --- |
| 1 | 16.7 ms | 16.8 ms | 999.9 ms | 12 MiB |
| 4 | 16.7 ms | 16.7 ms | 1,083.3 ms | 12 MiB |

These samples measure browser scheduling, not individual completed repaints. Heap estimates can be quantized. This is not a sustained 60 FPS, full-market load, startup latency or memory certification.

## Baseline and deployment checks

Before promotion the existing Vercel production revision was 430409f and the active Railway service was ab0b30c. Develop f1118dd passed Actions run 51274245788 and the initial Vercel preview built successfully. Read-only Supabase checks showed one approved administrator, five RLS-protected public tables and eight policies. The applied migrations were 20261222153031 (dominion) and 20261223003326 (first_administrator). No SQL or authentication change is required.

On the previous Railway process each of XAUUSD, XAGUSD, BTCUSD, ETHUSD, EURUSD, GBPUSD, USDJPY, USDCHF, USDCAD, AUDUSD and NZDUSD had individual resolved, fresh_tick and ohlc events. A failure_stream event at 09:20 UTC made initial milestones insufficient evidence of ongoing delivery. The candidate adds separate bounded evidence for a valid two-sided quote, fresh ticks at least 60 seconds apart and post-disconnect progression. Recheck all symbols against the new deployment before reporting production status.

Follow [release checks](DEPLOYMENT.md) and the latest [progress record](DEVELOPMENT_PROGRESS.md) for promotion status. Open acceptance items include an actual signed-in price comparison, native device installation, end-to-end external notification delivery and full security and performance reviews.
