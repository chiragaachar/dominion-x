# Dominion X parity audit

23 December 2026 · Baseline production revision 430409f · Private, independent analysis terminal. This inventory records the pre-implementation comparison. [Implementation checklist](IMPLEMENTATION_CHECKLIST.md) supersedes its delivery status as changes are verified.

## Public reference and engineering decision

Reviewed TradingView's public help for [Supercharts](https://www.tradingview.com/support/solutions/43000746464-getting-started-with-supercharts/), [chart settings](https://www.tradingview.com/support/solutions/43000748166-how-to-configure-your-supercharts/), [layouts](https://www.tradingview.com/support/solutions/43000746975-tradingview-layouts-a-quick-guide/), [multi-chart sync](https://www.tradingview.com/support/solutions/43000629990-leveraging-multi-chart-layouts-in-your-analysis/), [chart types](https://www.tradingview.com/support/solutions/43000703407-chart-types-available-on-tradingview/), [drawing tools](https://www.tradingview.com/support/solutions/43000703396-drawing-tools-available-on-tradingview/), [replay](https://www.tradingview.com/support/solutions/43000474024-how-do-i-turn-bar-replay-on/), [watchlist alerts](https://www.tradingview.com/support/solutions/43000739708-watchlist-alerts-your-trading-edge/) and [paper trading](https://www.tradingview.com/support/solutions/43000516466-paper-trading-main-functionality/). Use comparable workflows with original UI and rendering code. Parity is behavioral, measured by working actions.

Retain the installed Apache 2.0 Lightweight Charts engine for timed OHLC and single-value series, scales, coordinate mapping and panes. Retain its required attribution. Extend it with original Canvas primitives, workers and validated configuration. A separate chart engine would duplicate gesture handling and coordinate math. Reconsider a custom series renderer for irregular synthetic bars and profiles after measuring real data. The public [library comparison](https://www.tradingview.com/free-charting-libraries/) and [FAQ](https://www.tradingview.com/charting-library-docs/latest/resources/Frequently-Asked-Questions/) do not establish a private Advanced Charts license for Dominion X. No proprietary libraries, code, assets or private APIs were used.

| Capability | Baseline | Difference or dependency |
| --- | --- | --- |
| Identity, loading and access | Dark member landing, mint brand, illustration | Replace colour-coded UI and extend the quote to loading and offline states. Add system appearance and monochrome icons. |
| Header, rails and footer | Search, grouped intervals, indicator picker, replay, layout, snapshots, alerts, sync status and settings | Missing comparison, direct save, searchable shortcuts, trading panel and custom panel positions. |
| Price service | One authorized upstream, authenticated history, bid candles, event ordering, reconnect, heartbeat, staleness and gap detection | Ask is dropped at ingest. Duplicate handling ignores ask-only changes. Contract size, holiday calendar, gap repair, tick archive, reliable latency and distribution rights need independent evidence. |
| Time chart styles | Candles, line and Heikin Ashi | Add hollow candles, OHLC, HLC, markers, step, area, baseline and high-low. Separate synthetic from actual prices. |
| Price-driven charts | None | Renko, Kagi, range, P&F and line break require independent transformations, path policy and timestamp mapping. Never infer actual intrabar order from OHLC. |
| Tick and volume | Seconds and optional explicit tick volume | Tick-count aggregation needs complete uncoalesced history. Volume candles, volume profiles and true order flow require source-appropriate data. |
| Intervals and navigation | Preset and custom time bars, favourites, loaded-range buttons, scroll, zoom, reset | Missing recent intervals, number-key entry, search, date navigation and explicit live edge. |
| Settings and scales | Immediate global panel, right scale, linear/log/percent, custom colours | Missing transaction boundaries, reset/defaults, separate line, grid, wick, scale, status and event options. Left scale needs coordinate correction for Canvas. |
| Study engine | 31 built-ins, worker, existing prefix tests, stars, second intervals, editable parameters | No independent validation across all series, general source, multi-plot styles, movement across panes, visibility scopes or defaults. |
| Analysis tools | 18 tools including lines, simple shapes, Fib, risk measurements, labels, magnet, undo, lock | Missing extended geometry, Gann, manual wave and pattern anchors, advanced Fib properties, object grouping, selection set and clipboard. |
| Inspector | OHLC hover and editable study legend | Missing synchronized tabular values, per-object visibility, search, grouping, stacking and drag order. |
| Saving and reuse | Layout, indicator and drawing snapshots, indicator JSON and permissioned sharing | Missing versioned appearance templates, named factory profiles, management operations, backup validation and type isolation. |
| Workspaces | One private autosaved document, optimistic revision handling and named layout snapshots | No independent workspace lifecycle. Saved layout covers cells, not separate instruments' drawing sets. |
| Grid and linking | 1, 2, 4, 8 panes. Symbol, frame, range and crosshair switches | No maximize/restore, independent resizable splits, large-grid cost measurements or pane-specific settings. |
| Lists and screening | One sortable grouped list, favourites, search, day change and width control | Width resets. Need independent named lists, imports, columns and a screener scoped to eleven symbols. |
| Alerts | Server price and selected study thresholds, browser notifications, history and repeat handling | No channels, trend lines, session or event rules, durable retry, external delivery or safe webhook egress. |
| Replay | Single pane, date or candle start, forward play, step, restart, speed, bounded studies | No backwards step, synchronized multi-chart replay, saved replay sessions or independent replay account. |
| Simulated trading | Long and short measurement drawings only | All orders, positions, fills, costs, margin, conversions, balances and history need an independent simulator. Do not treat a drawing as a trade. |
| Events | Calendar and news adapters with filters, missing-provider states | No authorized feeds currently configured. No event markers, countdowns or reminders. |
| Import and export | PNG, validated study JSON, explicit template sharing | No general backup workflow, clipboard image or licensed CSV/share pipeline. |
| Interaction | Wheel, pinch, touch drawing drawer, desktop chart menu, basic hotkeys | Missing context actions on scales, objects and lists, long press parity, keyboard reference and custom shortcuts. |
| Accounts and operations | Supabase approval, recovery, admin membership and market health, private revisioned workspace | Need deeper audit, logs, flags, maintenance controls, alert telemetry, monitoring and physical-device validation. |
| Reliability | Offline fallback, lazy terminal, worker coalescing, bounded streams and request deduplication | Application unloads workspace when offline. Preserve unsaved edits, distinguish disconnected from closed and avoid stale prices. |
| Performance | No measured FPS guarantee | Measure frame intervals, multi-pane interaction, startup and memory. Validate on physical phones and sustained streams. |

Additional workflows identified in the references include selecting the active pane before applying a preset, independent chart and study templates, a persistent drawing mode, synchronized versus chart-local drawings, and quickly focusing a pane then returning to the grid. Also track price/time scale context actions and keyboard access to the data inspector. Series unsupported by the feed must remain unavailable.

## Constraints

A private admin stream does not establish redistribution or export permission. The public [Exness client agreement example](https://www.exness.com/cdn/media/exnesssc/exness_sc_client_agreement.pdf) cannot establish the agreement or API grant for this account. Obtain account-specific written permission before any community data release. Existing distribution settings are untouched. No third-party feed substitution, paid provider, real-money routing, automated order placement, ICT/SMC features, journal or personal performance analytics. The revised scope permits private scripting and historical simulations.

## Release comparison

The baseline above stays intact so that changes can be traced. [The current checklist](IMPLEMENTATION_CHECKLIST.md) covers all sections of the brief. The original timed renderer grew from 3 to 11 views. The drawing registry grew from 18 to 34 tools. Study registration grew from 31 to 60. A single layout now holds up to 16 chart cells. New controls include draft-based preferences, a data inspector, keyboard interval search, drawing favourites, object management, named lists, reusable chart profiles and a watchlist-aware screener.

### Implemented study inventory

- Averages and overlays include SMA, EMA, WMA, HMA, DEMA, TEMA, SMMA, ALMA, KAMA, RMA, Moving Average Ribbon, Linear Regression, Moving Average Envelopes, Donchian Channels, ADX, DMI, Supertrend, Ichimoku Cloud, Parabolic SAR and Aroon. RMA and SMMA are related smoothing conventions. Ichimoku omits the lagging span.
- Momentum includes RSI, MACD, Stochastic, Stochastic RSI, Momentum, ROC, CCI, Williams %R, Awesome Oscillator, Accelerator Oscillator, TRIX, Chande Momentum Oscillator, PPO, Balance of Power, True Strength Index, Coppock Curve, Ultimate Oscillator, Know Sure Thing and Fisher Transform.
- Volatility includes Bollinger Bands, ATR, Keltner Channels, Standard Deviation, Bollinger Band Width, Bollinger %B, ATR Percentage, Chandelier Exit, Chaikin Volatility and Historical Volatility.
- Tick-volume-dependent studies include Volume, Volume MA, VWAP, OBV, MFI, VWMA, Chaikin Money Flow, Accumulation/Distribution, Volume Oscillator, Price Volume Trend and Ease of Movement. Tick activity cannot establish trade size or direction.

### Implemented drawing inventory

- Lines include trend, horizontal, horizontal ray, vertical, ray, extended, cross, information, angle and arrow. Channels include parallel and flat-boundary variants.
- Fibonacci includes retracement, extension, time zones, fan, circles and channel. Gann includes a subdivided box and anchor-relative fan. Cyclic lines and time cycles use chart spacing. Angles, radii and fan slopes are screen-relative, so their visual angles can change under unequal zoom.
- Shapes and annotations include rectangle, ellipse, triangle, circle, brush, freehand and text. Measurements include long position, short position, price range, date range and combined date and price range.

### Additional comparison priorities

The remaining professional workflows include independent pane drawing sets, comparing normalized price performance from a common timestamp, docking, context-specific touch menus, inserting points on a path and choosing the active chart for replay synchronization. Complete these as working flows with coordinate, boundary, keyboard and persistence tests. Keep the exclusions in the checklist.

## Recording review · 23 December 2026

The supplied desktop capture contains 4,744 frames at 1918 × 946 and 30 fps, lasting 158.13 s. Every frame was decoded in presentation order. For each of the 4,743 transitions we measured luma changes over 18 on a 480 × 236 grid. 2,917 transitions crossed the threshold in at least one sample, including 809 with more than 400 changed samples. We reviewed representative full-resolution frames and crops around the changes. Frame ranges below are approximate, zero-based landmarks. The recording and its market data stay outside the repository.

| Frames | Reference behavior | Dominion X implementation and boundary |
| --- | --- | --- |
| 0–51 | Compact black chrome, instrument, intervals, quotes, chart and two rails | Condensed header, white mark, configurable favorite intervals, dark shell, outline selection, collapsible large-screen details and an optional flat list. Canvas → Studio grey matches the neutral chart area. Black remains available. Only valid live bid and ask values populate quote boxes. |
| 52–239 | Crosshair action beside price and shortcut menu | Price actions follow the pointer at either price scale. Add a horizontal line or a private touch-price alert with the account permission. No order entry. |
| 240–614 | Alert level, drag and delete confirmation | Dashed line, draggable label, cancel and delete. Creation and changes go through existing Supabase permissions. An authorized upstream feed is necessary for evaluation. |
| 637–795 | Chart context actions | View reset, clipboard, same-symbol paste, alert, price line, pinned vertical guide, loaded-bar table, object tree, chart templates, screenshot, confirmed bulk removal and settings. Templates open in the library. |
| 796–2205 | Left settings navigation and right grouped rows | Symbol, Status line, Scales and lines, Canvas, Alerts, Events and Synchronization. Paired colour controls, previous-close direction, quote boxes, study opacity, plus button, price precision, watermark, margins, templates and save/reset. Native colour picker. Event breaks use UTC. Broker settings and licensed events remain absent. |
| 2258–2633 | Scale, pan and two-point trend line | Existing chart gestures plus first click, moving preview and second click. Direct drag remains available. Escape cancels pending work. |
| 2640–3240 | Fib retracement, floating editing, style menu and tabs | Two movable strips with saved placement, style templates, level visibility, colour, reverse, label mode, prices, fill and extensions. Coordinate inputs use UTC and price. Visibility covers all intervals or one. |
| 3348–3900 | Categorized shapes, rectangle and handles | Section labels and favorites, rectangle fill and center line, four corners and four edge midpoints. The longer reference shape catalog remains incomplete. |
| 3901–4104 | Magnet and temporary measure | Weak snaps within ten screen pixels, strong snaps to the nearest OHLC, off uses the pointer. Measure and Shift-drag show signed price and percent, logical bars and time. Tick totals require complete reported counts. No ruler is saved. |
| 4212–4743 | Rescale, width change, move inspector and delete object | Price and time anchors reproject, toolbar supports width and line style, lock and removal. Standard selectors replace the reference's line preview picker. |

The price axis displays a maximum of three decimals and suppresses a redundant third zero. The data window, price-copy command and alert editor retain detailed readouts. Use those values when several prices would round to the same label.

## Script and simulation release · 23 December 2026

The new request adds private scripting, manual rules and testing. See [public TradingView strategy behavior](https://www.tradingview.com/pine-script-docs/concepts/strategies/), [software license review](THIRD_PARTY.md) and [exact supported operations](SCRIPTING.md).

| Area | Implemented now | Still different |
| --- | --- | --- |
| Editor | Monochrome CodeMirror, examples, line diagnostics, completion, syntax help, undo and shortcuts | Bounded compiler with Inspect and private, versioned libraries. No PineTS, public imports or arbitrary loops. |
| Custom studies | One private program per slot, multiple plots, optional pane, history and observed live updates, legend, crosshair, confirmed Exness requests and limited drawings | No raw tick parity, dynamic requests, full drawing API or strategy markers. |
| Rules | All/any groups, technical operands, long or short direction, editable generated code and stored visual rules | No inverse compiler for freeform source or live automation. |
| Strategy tests | Next-open fills, spread, slippage, commissions, exits, dates, equity, drawdown and fills | Single position, no tick path, exchange rules, order book, pyramiding, margin or historical conversion. Results describe strategy simulations only. |
| Paper and replay | Per-instrument market orders, confirmations, partial close and reset. Separate replay state. | No pending orders or externally routed orders. Replay is single-chart. |

### Drawing workspace · 26 December 2026

The two screenshots and sampled frames from the 110.6 second reference informed the group order, tool affordances, selected and unselected position display, and palette. Both directions use the same editor and mirrored price logic. New vector paths and licensed Lucide icons retain the Dominion X shell. This is a functional comparison. Exact glyphs, fills, scale algorithms and proprietary calculations can differ.

| Group | Current scope |
| --- | --- |
| Lines | Nine line tools, four channels including regression and disjoint, and four pitchfork variants |
| Fibonacci and Gann | Retracement, extension, channel, time zones, fan, trend-based time, circles, spiral, arcs, wedge, Pitchfan, box, fixed and resizable squares, Gann fan |
| Patterns | Six manual pattern paths with labels, five Elliott tools, cyclic lines, time cycles and sine line |
| Forecasting, measures and volume | Two position directions, position forecast, projected source bars, manually drawn ghost scenario, sector, three range measurements and tick-weighted anchored VWAP |
| Shapes | Brush, freehand, highlighter, four arrows, rectangle, rotated rectangle, path, circle, ellipse, polyline, triangle, arc, curve and double curve |
| Text and symbols | Text, note, price note, pin, table, callout, comment, price label, signpost, flag and five vector marks |

The registry contains 88 drawing entries plus the cursor, select and eraser modes. The temporary ruler is separate. Object controls vary by type. Editing each drawing on every scale, full per-level options, independent drawing sets by pane, external content embeds and volume profiles remain outside this release.


## Private compiler · 26 December 2026

The standalone Compile action, source navigation, persistent variables, conditional reassignments, bounded loops and functions follow a subset of the public [declaration](https://www.tradingview.com/pine-script-docs/language/variable-declarations/) and [function](https://www.tradingview.com/pine-script-docs/language/user-defined-functions/) workflows. [Script coverage](SCRIPTING.md) describes exact limits. There is no claim of language conformance. See the [27 December compatibility matrix](PINE_COMPATIBILITY.md) for version differences and authorized request support.
