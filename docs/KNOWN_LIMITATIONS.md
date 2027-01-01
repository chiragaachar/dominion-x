# Known limitations

This release is one phase of the professional terminal. The [checklist](IMPLEMENTATION_CHECKLIST.md) classifies scope and the [test report](TEST_RESULTS.md) separates fixture tests from production observations.

- Private Exness connectivity cannot establish redistribution, caching, publication or CSV export rights. No agreement for member distribution was verified. The service gates these operations. Member prices and the existing server alert evaluator remain restricted. Live status depends on tick freshness. Closed status requires source evidence. Gaps can include holidays and weekends. Contract metadata, tick histories, intrabar paths and complete session calendars are unverified.
- Daily screener measures require completed source bars. Session change uses the last completed trading day ending at 5 PM New York time. The screener and indicator alerts each use up to six pages per calculation window. A rule that still lacks the required closes cannot trigger. Short histories can also leave screener measures unavailable. Volatility assumes 252 sessions even for continuously traded instruments. Bid, spread and live comparisons may be absent. The screener supports one numeric threshold at a time. No full-market coverage.
- Technical indicators have partial independent reference validation. Tick-volume calculations need reported counts. No true order flow. Synthetic Heikin Ashi and the long/short tools are for analysis only.
- Chart appearance is shared. Drawings follow the symbol. Named layouts do not capture a completely isolated workspace. Timeframe changes can affect time spacing and projection angles. A full set of manual patterns, advanced drawing properties, price-driven synthetic charts, multi-chart replay and comparison overlays remain outstanding.
- No pending paper orders, broker trades, external webhooks, email alert delivery or premium data subscription was added. Calendar and news cannot display licensed records until separate rights and credentials exist.
- Access and browser testing use isolated accounts and synthetic test fixtures. Production credentials and personal account sessions are never part of CI. A real authenticated cross-device check, physical phones, accessibility evaluation, cross-browser testing, sustained load and long-running reconnect verification remain outstanding. Browser refresh can lose edits that have not synced.

## Recording-specific boundaries

- The comparison in [Feature parity](FEATURE_PARITY.md#recording-review--23-december-2026) identifies matched actions and remaining differences. No proprietary graphics, sample prices or order actions were transferred.
- Studio grey is a canvas choice. Existing chart colours and custom favorites are preserved. Large and small layouts use different positions. Phones dock the strip and scroll it horizontally.
- Axis labels may represent several fine-grained ticks. Check the detailed readout for exact quotes. Go to date navigates loaded history in UTC. A manual measurement across missing bars reports elapsed wall time and the logical bars present. The original source cannot supply missing tick counts.
- Live delivery of price alerts is still gated. Fixture-level CRUD does not verify notifications. A custom application palette, extra shapes, multi-interval drawing filters, native mobile acceptance, and more realistic simulated execution need further work.

## Script and simulation limits

[The supported grammar and execution model](SCRIPTING.md) govern this release. Pine v5/v6 syntax coverage is partial. Compile checks syntax and supported operations without candles. Data availability and rolling-window budgets are checked during execution. Persistent state and bar_index start at the first loaded candle within the latest 5,000. Conditional histories and unused function bodies have limited validation. The [compatibility matrix](PINE_COMPATIBILITY.md) covers scalar varip, snapshot coalescing, limited numeric collections, drawing and library constraints and confirmed Exness requests. No dynamic contexts, unobserved tick recovery, remote libraries, unrestricted language or complete brokerage simulator. Only one custom program is attached per slot. Test settings and reports are local to the mounted panel. Save generated code to retain its rules. Unsaved drafts are lost on reload. No live strategy automation.

The tester uses fixed costs and raw completed source candles. Open prices, intrabar ordering, leverage and variable spread can differ from real fills. Replay accounts clear when rewound or closed. Paper balances use quote currency separately for each symbol, with no broker margin or portfolio conversions. The same data rights and private access gates still apply.

## Position plan scope

Position quantities are illustrative base units computed from the entered account size in the instrument quote currency and the risk percentage. The defaults are 10,000 quote-currency units and 1% risk. The plan does not infer brokerage contract sizes, lot steps, leverage, commissions, spreads, FX conversions or actual account balances. Projected target/stop amounts are not live P&L. At dense zoom levels boundary labels may be suppressed to avoid overlap; coordinates and metrics are available in the settings.

XAUUSD247 has independent Exness pricing and market status, not an extension or synthetic version of XAUUSD. Availability depends on the configured account's instrument catalog and current source conditions. Maintenance can interrupt the seven-day schedule. A missing or ambiguous upstream identifier is shown as unavailable.

## Drawing update · 26 December 2026

- Position results illustrate price movement per base unit within the drawn interval. They use raw loaded OHLC, assume touches at the specified levels, and cannot reconstruct the tick sequence, gaps, fees or fills. The account amount uses unrounded quantity. Displayed values are rounded. Do not use a drawing as proof of execution.
- Patterns are manually anchored. Angles, fans, rotated shapes and projections depend on chart scaling. Ghost feed renders user-defined segments as a marked scenario. Bars pattern reuses loaded source OHLC at a new origin. Neither modifies the market data.
- Anchored VWAP uses reported tick counts and stops at missing volume. No traded-volume profile is inferred from OHLC. Image uploads, social posts and idea embeds are absent. The palette's extra saved swatches are editor-local. Applied colours persist with the workspace.
- Chromium checks cover all menu placements and deletions plus selected interactions. They do not establish every calculation or visual state on every browser, touch device or production account.
