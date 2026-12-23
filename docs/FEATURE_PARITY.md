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

A private admin stream does not establish redistribution or export permission. The public [Exness client agreement example](https://www.exness.com/cdn/media/exnesssc/exness_sc_client_agreement.pdf) cannot establish the agreement or API grant for this account. Obtain account-specific written permission before any community data release. Existing distribution settings are untouched. No third-party feed substitution, paid provider, real-money routing, scripting, strategy automation, ICT/SMC features, journal or performance analytics.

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
