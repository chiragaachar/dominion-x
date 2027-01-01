# Dominion X implementation checklist

23 December 2026 · Professional chart workspace release

[Parity review](FEATURE_PARITY.md) · [Test evidence](TEST_RESULTS.md) · [Known limitations](KNOWN_LIMITATIONS.md) · [Next work](DEVELOPMENT_PROGRESS.md)

Each row covers the named subset of the numbered brief. Verification applies to the environments and samples in the test report. It does not imply every combination, device or production permission was tested. An omitted subfeature has no completion claim.

| Reference | Scope | Status | Boundary or next test |
| --- | --- | --- | --- |
| 1–2 | Monochrome shell, original mark, two-line motto, brief boot, dark default, light and system mode | Implemented and verified | Chromium render, tablet and phone sizes, independent session theme restore. Chart colours are editable. |
| 1–2, 28 | Complete accessibility, all mobile browsers and native splash behavior | In progress | Manual contrast, touch, keyboard and screen reader review still needed. |
| 3 | Account preservation, owner gates, read-only broker integration and strategy neutrality | Implemented and verified | No profile or permission writes in release. Existing policy checks pass. |
| 4 | Search, intervals, favourites, tools, toolbar, sidebar, saves, snapshots and focus | Implemented and verified | Representative browser exercises. Right watchlist width persists. |
| 4, 6 | Symbol overlays, performance comparisons, detached charts | Not started | Independent comparison baseline and session handling still needed. |
| 5 | Exness mapping, signed stream, time checks, bid, optional ask and spread, heartbeat, stale detection, reconnect, OHLC, history pagination and fan-out | Implemented but not fully verified | See individual server evidence. Requires signed-in chart checks, exact contract specifications, price reconciliation, ongoing latency and reconnect soak. |
| 5 | Missing-bar recovery, holiday schedules, explicit delay classification and authoritative session alignment | In progress | Gaps counted and history refreshed on reconnect. No inferred backfill or inferred closures. |
| 5, 25 | Distribution to members, retention and financial-data publishing | Blocked | Account-specific rights have not been established. No substitute feed or new distribution. |
| 6 | Candles, hollow candles, Heikin Ashi, OHLC, HLC, high-low, line, markers, steps, area, baseline | Implemented but not fully verified | Eleven renderer paths exercised. Heikin Ashi labelled synthetic. Pixel and independent numerical checks outstanding. |
| 6 | Renko, Kagi, point and figure, line break and range | Not started | Need a verified series, reversal, wick and timestamp policy. |
| 6–7, 10 | True volume candles, aggressor delta, cumulative delta and trade-level profiles | Not supported by available data or licensing | No validated trade-size or aggressor feed. Tick counts are identified separately. |
| 6–7 | Time charts, zoom, pan, scaling, magnet, countdown, inversion, indexed/percentage/log scales, time zones, price labels, favourites, recent intervals, keyboard entry and custom intervals | Implemented but not fully verified | 32 presets. Construction depends on available source history. Range commands use loaded history. General jump-to-date outside replay remains pending. |
| 7 | 1, 10, 100, 1000 and custom tick bars | Not supported by available data or licensing | Requires complete tick history and verified retention. Never reconstruct individual ticks from candles. |
| 8 | Symbol, status line, scales, lines, canvas, crosshair, sync, apply, cancel, restore and defaults | Implemented and verified | Tested representative control paths including persisted appearance, axis side and scale. Verify each setting in combination before full acceptance. |
| 8 | Full trading, event, gradient, pane and session appearance options | Not started | Depends in part on simulation and licensed event records. |
| 9 | Manual lines, channels, Fibonacci, Gann, patterns, shapes, annotations, measurements, magnet, favourites and persistent drawing | Implemented but not fully verified | 88 drawing entries. Chromium placed and removed each. Editing, geometry and persistence checks cover representative cases. |
| 9 | Pattern and wave anchors, curves, projections, risk sizing, eraser and annotation variants | Implemented but not fully verified | Manual tools with no automatic pattern detection. Geometry and settings vary by tool. |
| 9 | Chart-local drawing sets and image attachments | Not started | Drawings remain scoped to the selected symbol. |
| 9 | Traded volume profiles | Not supported by available data or licensing | The current bar feed lacks volume at individual traded prices. |
| 10 | 60 studies, search, favourites, inputs, style, visibility, sources where applicable, instances, pane selection, defaults, worker and data values | Implemented but not fully verified | All pass prefix tests. 21 first output series checked with TA-Lib. Missing-volume safeguards. Per-plot styles and independent scale choices incomplete. |
| 10 | Additional pivots, levels, channels, oscillator variants, Zig Zag, Fractals, Alligator and Gator, session studies and anchored volume tools | Not started | Define confirmation timing and volume support before adding. |
| 11 | 11 built-in chart presets, saved appearance, candle style, studies, naming, default, duplicate, deletion, validation and JSON workflow | Implemented and verified | Named chart round trip, bad import rejection and default restore exercised. Applying preserves drawings. |
| 12–13 | Independent indicator combinations, drawing styles, star, manage, reusable defaults, private sync and validated file transfer | Implemented but not fully verified | Style snapshots omit coordinates. Defaults explicitly load, they never replace a person's saved chart on sign-in. Tool-specific extended properties pending. |
| 14 | 1, 2, 3, 4, 6, 8, 9, 12 and 16 chart selections, independent cells, grid/rows/columns, maximize and restore | Implemented and verified | Browser count and focus checks. Sixteen charts can be costly. |
| 14 | Time range, symbol, interval and crosshair linking, named layouts, restore and cloud saves | In progress | Appearance shared, drawings per symbol. Full workspace lifecycle, separate drawing scopes, splitter sizing, separate time/range sync and comprehensive backups pending. |
| 15 | Multiple watchlists, naming, favourites, filtering, collapsible built-in groups, sorting, drag and manual order, bid/ask/spread view, JSON and cloud storage | Implemented but not fully verified | Independent session list and ordering tests. Missing arbitrary groups, labels, custom widths per column, column drag and list alerts. |
| 16 | Server price thresholds, supported study crossings, history, repeats, duplicate suppression, in-app and browser notifications | Implemented but not fully verified | Engine requires market distribution authorization and a configured worker secret. Production evaluation remains gated. |
| 16 | Full channel, movement, drawing, economic event and session rules, durable retry, advanced management, email, push, sound and webhook delivery | Not started | No arbitrary outgoing webhook endpoints enabled. |
| 17 | Single-chart candle or date start, play, pause, speed, step forward/back, restart, indicators, drawings and return to live | Implemented but not fully verified | Bounded history tests. Verify backward scrub and sparse intervals further. |
| 17–18 | Synchronized multi-chart replay, session history, limit/stop/stop-limit, margin and advanced execution controls | Not started | Needs contract and conversion data and documented pending-order semantics. |
| 19 | Twelve-symbol screener, live quote and spread fields, daily technical filters, status, trend, watchlists, saved presets, column order, quick switch | Implemented but not fully verified | One threshold plus scope, state and search. Daily metrics use completed sessions ending at 5 PM New York time. Production visual checks pending. |
| 20–21 | Calendar and news adapters, licensed display, search and filters | Blocked | Provider approval and keys absent. No events or stories invented. |
| 20–21 | Countdown, event reminders, chart markers and detailed instrument coverage | Not started | Need authorized timestamps and entities first. |
| 22 | Searchable object list, stacking, drawing groups, lock, hide, rename, multi-select, coordinates, study management, crosshair data window | Implemented but not fully verified | Per-object visibility, deletion and locks exercised. No nested pane tree or multi-select directly on chart. |
| 23–24 | Chart menu, floating editing bar, drag, touch navigation, search, interval and drawing shortcuts, save and searchable help | In progress | Complete long-press and per-scale, object and watchlist menus, custom bindings and full keyboard navigation pending. |
| 25 | PNG and optional branding, validated chart, study, drawing style, layout and list files | Implemented but not fully verified | No private credentials in files. Dedicated drawing and workspace backup, clipboard image, high-DPI selection and privacy-controlled sharing remain pending. |
| 26 | Existing registration, confirmation, recovery, account profile, session refresh, member approval, RLS, owner autosave, versioning and conflicts | Implemented but not fully verified | Local policy and independent session checks. Real confirmation, recovery and multi-device sign-in still need authenticated acceptance. |
| 27 | Admin member decisions, permissions, feed health, instrument ages, history and queue counters | Implemented but not fully verified | Role checks on server. Role delegation, audit viewer, maintenance flags, infrastructure and deployment metrics remain pending. |
| 28–29 | Responsive rail, mobile drawing drawer, portrait/landscape, manifest, icons, service worker, offline shell and reconnection | Implemented but not fully verified | Chromium emulation and offline tests. Native installations and device gestures outstanding. |
| 30 | Incremental drawing and prices, workers, request sharing, lazy loading, stream coalescing and bounded queues | In progress | Short frame-time measurements only. No sustained performance or memory-leak guarantee. |
| 31 | Auth, origin and role enforcement, RLS, CSP, headers, rate controls, validation, secret separation and CI audits | Implemented but not fully verified | No independent security assessment, external webhook or full audit trail. |
| 32–34 | Existing GitHub, Vercel, Railway, Supabase, preview checks, cloud schema upgrade, recovery, health and rollback | Implemented but not fully verified | Deployment evidence maintained in test results. No SQL migration in this release. |
| 33 | Library decision, original Canvas extensions and required attribution | Implemented and verified | Retained existing open-source renderer. No private Advanced Charts entitlement assumed. |
| 35–38 | Functional, market, data policy, browser, visual and production tests, comparison and delivery | In progress | Test matrix is sampled. A final parity certification has not been made. |
| 3, 36 | Automated or dedicated ICT/SMC systems, journals, personal performance analytics and reports | Explicitly excluded | No related modules or tables added. Real-money routing, automation, unrelated publishing and social features also outside scope. |

## Recording release · 23 December 2026

| Scope | Status | Evidence or remaining check |
| --- | --- | --- |
| Compact header and tool rails, flat list toggle, filtering, grey canvas, grouped chart settings | Implemented and verified | Chromium desktop, phone and tablet viewports. See recording timeline in FEATURE_PARITY.md. |
| Price axis at two to three decimals, precision retained on detailed values, price menu | Implemented and verified | Formatter tests, five-decimal browser fixture, canvas label and alert assertions. |
| Click-click and drag tools, rectangle handles, Fib editor, temporary ruler, keyboard controls, movable favorites | Implemented and verified | Gesture tests, coordinate tests, template schema tests and captured browser states. |
| Additional style options, pinning, time navigation and drawing template application on all devices | Implemented but not fully verified | Some paths exercised in Chromium. Cross-browser and physical device checks pending. |
| Price alert create, drag, confirm delete | Implemented and verified | Isolated API and policy tests. Live delivery blocked pending the distribution agreement. |
| Complete recorded menu and settings parity | In progress | See per-sequence gaps. No trading or community controls added. |

## Script and simulation release · 23 December 2026

| Scope | Status | Verification boundary |
| --- | --- | --- |
| Open-source review, chart reuse, MIT editor stack and component notices | Implemented and verified | Pinned metadata and notice check. Reassess when changing packages or redistribution model. |
| Editor, syntax help, private storage, generated rules, study attachment and restore | Implemented but not fully verified | Isolated Chromium and expression tests. Signed-in physical device acceptance remains. |
| Strategy rules and single-position backtest on completed bars | Implemented and verified | Numerical fixtures and browser tests for the documented subset. Full broker emulator parity remains open. |
| More Pine-compatible constructs and comprehensive execution modeling | In progress | See SCRIPTING.md for the supported grammar and assumptions. No PineTS commercial grant assumed. |
| Full PineTS hosted integration | Blocked | Requires a source licensing decision or commercial permission. |
| Per-symbol simulated market fills, cash and partial closes, isolated replay account | Implemented but not fully verified | Fixture tests. A fresh two-sided authorized quote is required for real-time mode. |
| Pending orders, historical cost model, instrument contracts, FX conversion and margin | Not started | No inferred contract metadata. |
| Personal performance reports, journals, dedicated ICT/SMC tools, strategy automation and broker orders | Explicitly excluded | No personal analytics or broker order path. |

## Pine-compatible compiler · 26 December 2026

| Capability | Status | Evidence or gap |
| --- | --- | --- |
| Compile without saving, line navigation and chart attachment | Implemented and verified | Isolated desktop and mobile Chromium viewports. |
| Functions, var, prior-bar state, if branches, bounded for and new built-ins | Implemented but not fully verified | Numerical and rejection fixtures in frontend/tests/compiler.test.ts. No full language conformance suite. |
| Full v5/v6 compatibility | In progress | See SCRIPTING.md for implemented grammar and exclusions. |

## Pine compatibility · 27 December 2026

| Capability | Status | Evidence or gap |
| --- | --- | --- |
| Static compilation, new numerical cases and private import workflow | Implemented and verified for tested cases | Unit and isolated browser tests, see [matrix](PINE_COMPATIBILITY.md). |
| Intrabar updates, secondary history, graphics, collections and alert conditions | Implemented but not fully verified | No production tick or direct TradingView comparison across this surface. |
| Complete built-ins, legacy language semantics, dynamic contexts, debugger and broker parity | In progress | Individual unsupported features are enumerated in the matrix. |
| Public remote code loading and automated orders | Explicitly excluded | Private workspace and manual simulation boundary. |
