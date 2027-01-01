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

## Production acceptance · 23 December 2026

[PR 4](https://github.com/chiragaachar/dominion-x/pull/4) merged the tested candidate f9f1bf7 as [98dbac1](https://github.com/chiragaachar/dominion-x/commit/98dbac14d8a81e27e86aff8b7370a6f5241ab6d8). GitHub compared the candidate and merge and found zero changed files. The full [develop](https://github.com/chiragaachar/dominion-x/actions/runs/51319372083), [PR](https://github.com/chiragaachar/dominion-x/actions/runs/51319454896) and [main](https://github.com/chiragaachar/dominion-x/actions/runs/51320011800) workflows passed. These include npm high-severity audit, pip-audit, the PostgreSQL harness, frontend build, browser and backend checks. A local pattern scan of 83 tracked files and 25 built JavaScript files found no matching private-key blocks, common token formats, JWTs or literal broker/worker credentials. These are bounded checks, not a comprehensive secrets audit.

- Preview dpl_GcFtSe2xCtbJZwXxQBWK2shXj8wT reached READY. The preview response contained the new brand text, mark and manifest.
- Production Vercel deployment dpl_4TBamxUJFUaVPSyRTiTLkMAoi4qu reached READY on the merge SHA. The public origin returned HTTP 200 for the page, mark, manifest, both icons, offline page and worker. The response included the new quote, terminal and screener styles, CSP, no-sniff and framing protection. The manifest is standalone with a black theme.
- The headless browser did not trust the test environment's HTTPS proxy directly. For the public page check, Chromium loaded 12 assets fetched by a TLS-verifying HTTP client from the production origin. Sign-in and registration navigation rendered without page errors. Sign-in had no horizontal overflow at 1440, 820 and 390 px. No production form was submitted. Authenticated charts used isolated fixtures only.
- Railway deployment e55c1133-3c34-4c3b-af86-cd2aa410b113 reached SUCCESS on the same merge. Public health returned HTTP 200 and ok. Both protected history and administrator health returned HTTP 401 without credentials.
- The post-deploy read-only database query confirmed the same two migrations, five RLS-enabled tables, eight policies and one approved administrator. No database change was applied.

### Production Exness verification

The read-only backend completed discovery, signed limits, symbol resolution and the tick handshake. Each row is an individual server observation from the new process. Times are Railway log receipt times in India (UTC+05:30). The last column requires a fresh accepted tick with an Exness event timestamp at least 60 seconds beyond the first fresh timestamp. Receipt times may be closer together when the initial snapshot predates subscription. Two-sided means a positive bid and finite ask at least as high as bid. OHLC means a nonempty validated historical response.

| Instrument | Mapped | Fresh tick | Two-sided | OHLC | Later tick |
| --- | --- | --- | --- | --- | --- |
| XAUUSD | 16:53:43.193 | 16:53:43.559 | 16:53:43.559 | 16:53:47.805 | 16:54:43.559 |
| XAGUSD | 16:53:43.193 | 16:53:43.559 | 16:53:43.559 | 16:53:52.902 | 16:54:40.558 |
| BTCUSD | 16:53:43.193 | 16:53:43.559 | 16:53:43.559 | 16:53:58.061 | 16:54:44.059 |
| ETHUSD | 16:53:43.193 | 16:53:43.559 | 16:53:43.559 | 16:54:03.169 | 16:54:42.616 |
| EURUSD | 16:53:43.193 | 16:53:43.558 | 16:53:43.559 | 16:54:08.284 | 16:54:43.558 |
| GBPUSD | 16:53:43.193 | 16:53:43.559 | 16:53:43.559 | 16:54:13.389 | 16:54:43.559 |
| USDJPY | 16:53:43.193 | 16:53:43.559 | 16:53:43.559 | 16:54:18.480 | 16:54:44.059 |
| USDCHF | 16:53:43.193 | 16:53:43.559 | 16:53:43.559 | 16:54:23.592 | 16:54:44.059 |
| USDCAD | 16:53:43.193 | 16:53:43.559 | 16:53:43.559 | 16:54:28.708 | 16:54:43.558 |
| AUDUSD | 16:53:43.193 | 16:53:43.559 | 16:53:43.559 | 16:54:34.020 | 16:54:43.558 |
| NZDUSD | 16:53:43.193 | 16:53:43.559 | 16:53:43.559 | 16:54:39.185 | 16:54:43.558 |

This verifies fresh two-sided server delivery and a nonempty historical result for each symbol during the release window. It does not certify tick-by-tick continuity, exact spreads, all timeframes, numerical history parity or current availability in any specific user's browser. No price payloads, secrets or customer IDs were recorded in these milestones. Community market data remains disabled. Separate authorization is required for redistribution.

## Recording release · 23 December 2026

- Clean TypeScript and ESLint, Next production build, 24 frontend unit tests, 46 backend tests and PostgreSQL policy checks passed. Backend emitted a Starlette test client deprecation warning.
- 25 Chromium workflows passed together, then the additional compact desktop shortcut test passed on the same build. Tests use isolated account, history, quote and alert fixtures. No member alert was created. Browser coverage included phone, tablet and 1918 × 946 desktop viewports. The first run caught ambiguous control labels and the delete prompt inheriting disabled pointer events. Both were fixed. Screenshots also exposed a narrow mobile rail and low-contrast default drawings on grey. Retests passed.
- Fixture diagnostics measured 1,367 ms to interaction. During bounded zoom, one chart recorded a 16.7 ms median and 16.7 ms p95 frame interval. Four charts recorded 16.7 ms median and 16.8 ms p95. Both samples reported approximately 11 MiB JS heap. This does not establish sustained device performance or production latency.
- No upstream or database changes. Earlier per-symbol evidence remains dated to its own run. This phase did not retest the private live feed or verify distribution rights.

## Script and simulation release · 23 December 2026

- TypeScript, ESLint, production build, npm audit (zero reported vulnerabilities), MIT closure and notice checks and 34 frontend tests passed. Ten new tests cover rolling and tuple functions, backward offsets, replay prefix invariance, unsupported language operations, workload limits, builder parity, timing, costs, date filters, gaps, stops, partial closes and workspace defaults.
- All 32 Chromium scenarios passed together. Six new scenarios cover private plots, rejection and recovery, the builder and tester, confirmation and quote gates, replay rewind and cross-session phone-to-tablet restoration. The 390 × 844 and 1024 × 768 sessions used isolated authentication, storage, price history and quotes. No real user or broker account was modified.
- The existing 46 backend tests, Ruff checks and PostgreSQL policy harness passed. The Starlette testing client emitted a deprecation warning. The connected project reported healthy and row-level security enabled on all five public tables. No migrations or profile updates.
- Local Chromium measured 1,175 ms to interaction on the test fixture. During the short zoom samples the median frame interval was 16.7 ms for both one and four charts, with p95 of 16.7 ms and 16.8 ms respectively. The samples exclude sustained streaming, the sixteen-chart case and heavy concurrent scripts. No guaranteed frame rate.
- Verification of the private market stream remains dated to the earlier eleven-symbol check above. Health and anonymous page availability alone cannot verify current tick delivery. Full script parity, live authenticated account acceptance and native device testing remain open. See deployment history for the candidate's integration and production status.

### Additional verification and worker startup regression

- On the published 58fdfa7 frontend the login document, updated styles, notices, manifest, worker and offline page returned HTTP 200. License bytes matched the checked file. CSP disallowed unsafe evaluation and framing. The active Railway service returned health 200 and denied anonymous history and administrator requests with 401.
- Rechecked the active Railway deployment's bounded logs on 23 December. All eleven symbols individually have resolution, fresh tick, two-sided, OHLC and 60-second progress records at the times listed above. The backend emits these only once per process. These observations alone cannot guarantee delivery at the current instant.
- Independent numeric comparison with pandas 2.2.3 and NumPy on 5,000 seeded test candles (20261223) matched eight series, 109 closed trades and every equity sample to absolute tolerance 1e-8. Series were MACD 12/26/9 and Bollinger 20/2 (three outputs each), stochastic 14 and WMA 10. The 9/21 EMA example used 3 units, 0.10 per fill, 0.03 spread and 0.02 slippage. After one warmup the median of 30 Node runs including parsing was 2.55 ms, p95 13.05 ms. No worker startup or rendering included.
- Loading the published worker through a high-latency proxy exposed an issue where the download consumed the calculation budget. One first load required consecutive 2.25 and 2.65 second requests. The fix starts the four-second execution clock on worker readiness, with a separate 30-second startup timeout and explicit connection error.
- Local startup fix passed a production build, type and lint checks, all 34 unit tests and seven analysis panel browser tests, including an intentional 4.4 second worker download delay.

## Final release checks · 23 December 2026

The [worker fix](https://github.com/chiragaachar/dominion-x/pull/7) passed the [develop workflow](https://github.com/chiragaachar/dominion-x/actions/runs/51383402843) and [PR workflow](https://github.com/chiragaachar/dominion-x/actions/runs/51383432165). The authenticated preview returned the branded page and license file. All 33 local Chromium scenarios passed in one run including the 4.4-second cold-start case. The final local interaction sample was 1,131 ms with median 16.7 ms and p95 16.8 ms in both chart workloads. This is a short browser fixture.

- [Production commit a443368](https://github.com/chiragaachar/dominion-x/commit/a4433687032f40959381ecc84838ef5eecbe44a0) is attached to the production alias on Vercel deployment `dpl_138pWBRASxxJtZNJ84zKnBrvffhs`. Home, license file, manifest, service worker and offline page returned 200. Deployed notices matched the repo byte for byte. CSP and no-store headers were present.
- A Chromium check retrieved 28 public assets from the production origin through a TLS-verifying HTTP client. Supabase identity and storage, history and WebSocket data were isolated fixtures. The worker and its dependency took 2.02 and 2.52 seconds on the first load. The editor attached the envelope, a generated backtest displayed equity and trades, and a closed market disabled paper fills. Zero page errors. No real login or live account orders were attempted.
- Railway skipped the frontend-only commits. The service at 98dbac1 returned healthy. Anonymous administrator and history requests returned 401. No additional database migrations. Verify private two-device behavior with the owner and compare tick timestamps before certifying live use. Redistribution remains gated.
- The [main workflow](https://github.com/chiragaachar/dominion-x/actions/runs/51384270982) passed on the deployed revision after merge.

## Long and short position drawing update · 24 December 2026

Local typecheck, lint, production build and all 36 frontend unit tests passed. The targeted Chromium scenario passed for both long and short tools, including independent colours, risk budget, correct direction and persisted workspace settings. The calculation tests independently cover opposite trade directions and reject invalid preferences on drawing-template import. Browser fixtures use isolated synthetic data, not live Exness prices or real members. See GitHub CI for regression and deployment status.

## XAUUSD247 catalog update · 24 December 2026

Local production build, TypeScript, ESLint, 36 frontend unit tests, 52 backend tests, Ruff and the PostgreSQL permission/constraint harness passed. Regression cases cover exact and suffixed gold symbols, ambiguous/missing names, independent ticks and status, historical routing and alert ownership. Browser and production evidence must be checked in CI and Railway. All local market fixtures are synthetic and do not prove account-specific live availability.

## Drawing workspace · 26 December 2026

- Next production build, TypeScript, ESLint and whitespace checks passed. No dependency or database changes.
- 40 frontend unit tests passed. New cases exercise separate controls for both directions, invalid price crossings, ambiguous candles, bounded history, regression, tick weighting, candle opacity validation and the 88 drawing entries.
- 38 Chromium scenarios passed locally across a 36-case run and two additional drawing tests. All 88 drawing entries were selected by name, placed through UI pointer actions and removed. Other cases covered independent price and width drags, cursor re-selection, four- and five-point tools, finish, eraser undo, colour selection, persistence of a preset across two browser contexts, mobile and tablet layouts and existing workspace regressions. The all-entry pass checks placement and deletion. It does not prove numerical parity with a proprietary implementation.
- Desktop and 390 × 844 captures were inspected. The existing synthetic wheel benchmark measured 16.7 ms median and 16.8 ms p95 frame intervals for one and four charts. It measures animation-frame callbacks under headless Chromium. Physical devices, high drawing counts, actual exchange latency and production member sessions were outside this test.
- The browser suite uses isolated authentication, database and market fixtures. For hosted results, consult the GitHub workflow and Vercel deployment attached to the release commit.

## Pine-compatible compiler · 26 December 2026

- The final production build, separate TypeScript check and ESLint passed. All 48 frontend unit tests passed. Eight new compiler tests cover independent reruns, state, multiline functions, conditional orders, window calculations, loop expansion, data availability, error locations and unsafe or unsupported operations.
- The targeted Playwright test passed at 1440 × 900 and 390 × 844. Inspected both captures. The test checks compile without save or attachment, click-to-select diagnostics, keyboard recompilation, mobile compilation and explicit attachment. All three code samples from SCRIPTING.md ran against isolated fixtures.
- In Node 24, 11 timed executions after three warm-ups on 5,000 synthetic closed bars gave median runtimes of 11.5 ms for Momentum streak, 4.1 ms for EMA crossover and 7.5 ms for Moving average envelope. These measurements exclude compilation, worker startup, network and rendering. No device or live data performance guarantee.
- Browser tests use isolated fixtures. Production member sign-in and equivalence to TradingView across arbitrary scripts remain unverified. Check the commit's GitHub Actions runs for full regression and backend results, and Vercel for the associated deployments.

## Pine compatibility expansion · 27 December 2026

- Frontend ESLint, TypeScript, dependency notice verification (36 components), 75 unit tests and the optimized build passed. Seven examples in [SCRIPTING.md](SCRIPTING.md) compiled and ran with isolated daily bars or as a private library.
- The unit suite groups 375 generated v5/v6 indicator programs and 60 v6 strategy variants. All 435 passed the defined checks. See [matrix and methodology](PINE_COMPATIBILITY.md). This is a controlled regression set with 15 numerical families and one crossover pattern. It cannot estimate population compatibility.
- The optional external HMA comparison matched all 507 post-warm-up points with maximum absolute error 0. HMA(8) produced 92 values per version and HMA(21) produced 77 per version across v4–v6 on the same 100 BTCUSDT daily bars. This checks one indicator against maintainer-reported output. No direct TradingView session was used.
- Boundary tests cover first and subsequent live samples, duplicate and out-of-order updates, rollback, confirmation, gaps, closed-time alignment, mutation of future bars, malformed inputs, restricted library expressions, type errors, guarded collection reads, version differences and order rejection. Browser coverage uses isolated authentication, workspace, history and WebSocket fixtures. No production Exness verification or independent sandbox certification.
- Node 24.24.0 benchmark with 5,000 deterministic bars, 3 warm-ups and 11 samples. Reproduce with `node --import tsx scripts/benchmark-pine.mjs` in frontend. Medians exclude worker startup, network, broker simulation and chart rendering.

| Program | Compile median | Execution median |
| --- | ---: | ---: |
| Momentum streak | 1.04 ms | 5.96 ms |
| EMA crossover | 0.28 ms | 3.62 ms |
| Moving average envelope | 0.25 ms | 4.71 ms |

All 41 local Playwright cases passed against the initial production build in headless Chromium (2.5 minutes). New scenarios exercise a saved local library and secondary series with Inspect, attachment, chart marks and detachment, and three observed updates in one candle. Inspected the 1440 × 900 band study capture. For hosted regression, backend and dependency results, consult the GitHub Actions runs for this exact revision.

### Missing-sample correction and expanded comparison

The [second reference runner](../frontend/scripts/compare-series.mjs) compared 828 additional outputs in two PineTS fixtures. Initially 150 of 228 sparse values differed. After correction all 228 sparse values and all 600 continuous-series values agreed within tolerance. Maximum absolute errors were 0.00002191 for variance, under 0.000000149 for other sparse outputs and under 0.000000000044 for the continuous series. The 507 HMA values still matched exactly. Total across all external comparisons is 1,335 observations, including repeated inputs and expected missing results. These were used during development, not blind independent validation. See the [scope and reproducible commands](PINE_COMPATIBILITY.md). Check the final revision's Actions runs for the regression suite after this fix.

### External workloads and chart markers

The 1,024-file offline source run initially compiled 107 and executed 103 files. After repairing zero-argument map operations and adding plotshape and plotchar, 154 compiled and 152 ran. See the [breakdown and limitations](PINE_COMPATIBILITY.md#unmodified-external-source-acceptance). No third-party source was committed. The marker-only browser test verifies actual canvas text and removal. Both hosted jobs on intermediate commit 63a8e61 detected a race in the library test. The assertion now waits for the debounced save before checking that Inspect leaves the persisted program unchanged.

### v6 constants, grouping and conditional chart output

The hosted [push](https://github.com/chiragaachar/dominion-x/actions/runs/52107123641) and [pull-request](https://github.com/chiragaachar/dominion-x/actions/runs/52107129229) runs on 48e816a passed 74 frontend, 42 browser and 52 backend tests with PostgreSQL role checks and both dependency audits. The follow-up adds a separate numerical regression and a canvas test for segmented lines and conditional fills. Check the workflow for the latest revision before promotion.

After adding the v6 features, the same unmodified external run compiled 180 and executed 178 of 1,024 files. Three of 25 external v6 files ran. Their outputs have no verified TradingView reference. In the community subset 84 of 190 ran, up from 64. These counts include warning-bearing programs. An unavailable secondary series and a bounds error still stop two otherwise compiled programs. See the [matrix](PINE_COMPATIBILITY.md).

The targeted browser check passed on the optimized build. In an extra prefix check, the unmodified v6 Chandelier Exit, Supertrend and NRTR examples in the external community fixture set each produced finite plot values, both fill states, markers and conditional alert events. The first 256 bars of plots and signal streams stayed identical after extending the synthetic input to 512 bars. This checks repeatability on these inputs only. All 1,335 external reference comparisons were rerun successfully.

## 28 December 2026 · Phone workspace and per-tool settings

- The new mouse regression failed on the previous release. After panning and deselecting a rectangle, dragging it changed the underlying candle canvas. The updated build passes the same test, which also requires changed drawing coordinates.
- The optimized build, lint, type check and all 113 unit tests passed locally. Coverage includes every registered tool's settings round trip, invalid settings, independent cross-device changes and conflicting edits.
- Nine targeted Chromium checks passed on the final local build. They cover the phone toolbar and picker, workspace and replay, watchlist, patterns and palette, position controls and preset sync, mouse drag, settings after reload and touch input. The 390 × 844 touch test uses browser touch events, checks the underlying candle canvas, pans on blank space, moves favorites, opens drawing actions, expands and searches the drawing sheet, opens chart settings and switches symbol and interval by swiping.
- Data and account responses in browser tests are isolated fixtures. These tests do not establish live market delivery, real member sync or native Android and iOS behavior. The full checks and release status are recorded in GitHub Actions and Vercel.

The first full local browser run passed 46 of 47 tests. The new compact phone study list hid the script name when leaving the editor. The follow-up keeps attached scripts and diagnostics visible by default and respects manual collapse. Rerun the original Pine compiler test together with the new gesture and persistence tests, then use the full workflow result on the revised commit for promotion.

## 28 December 2026 · Manual scales and phone gestures

- On the source tree deployed as `88d70b5`, placing a rectangle reset the manually adjusted scale and a wheel gesture over the price axis changed the time axis. Both regression tests now pass. The first compares underlying candle pixels through placement, translation and style editing. The second checks both price-axis and plot-area wheel gestures.
- The local production build passed lint, TypeScript, 113 unit tests and six focused Chromium tests. Additional checks cover inverted left log scale and lock, phone layout, drawing tools, a 390 × 844 touch screen with crosshair placement and cancellation, and the vertical watchlist wheel. The wheel test checks both directions across the wrap boundary, row alignment and the unchanged symbol before release.
- Browser tests use isolated market and authentication fixtures. Touch input was emulated in Chromium. Physical-device testing and actual account access are outside these results.

## 1 January 2027 · Session boundaries and history recovery

- The earlier code used different historical sources and candle start times for 240m and 4h. The new tests check matching sources, live updates and closing boundaries for equivalent intervals in winter, summer and both US clock changes.
- With 300 and 1,000 hourly records per page, the watchlist and screener tests verify that the current trading day is excluded, the previous close rolls over at 5 PM New York time and the SMA 20 and 50 comparison survives opening the daily chart. The alert tests cover the first valid moving average, a 50-day crossover, short history and failure of an older page.
- The browser suite reproduced two failures on the earlier build. Retrying older history lost the page cursor, and a reconnect kept the last observed price as a completed candle's close. The new build passes both tests, including preservation of the current live price.
- Local checks passed for 861 backend tests, 124 frontend tests, 65 Chromium tests, lint, type checking, the optimized build and PostgreSQL policies. Market and account inputs in these tests were isolated fixtures. Phone gestures were emulated. These checks do not establish live quote availability.
