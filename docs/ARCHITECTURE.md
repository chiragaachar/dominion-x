# Dominion X 4.0
One private repository, one market process, two independent release targets. The frontend is a Next.js App Router application on Vercel. A public sign-in screen loads the client workspace only after Supabase Auth and a profile lookup. A protected user must hold an active, verified Supabase session and an approved membership. PostgreSQL is authoritative for private data. RLS policies consult the current session, never a user-supplied role. Private workspaces use optimistic concurrency and owner-only reads. Shares contain explicit snapshots of selected settings. Alerts and notification events are separate records. A dedicated server-only alert credential is scoped to enabled rules and event insertion.
 
The Railway process handles read-only Exness requests via the Lab 1.4 Python signer, discovery and ticks protocol. Only this process sees broker credentials. A shared upstream supplies event-time aggregation. Browser sockets authenticate on their first frame after an exact Origin check. An account-specific symbol resolver admits only the eleven requested names. Public health checks omit account information. Distribution, caching, retention and provider feeds require independent permissions. No synthetic data enters the application.

Milestones follow sections 26–28 in SPECIFICATION.md. Work proceeds from membership and data boundaries through feed adapters, interactive analysis, cloud sync, tests and staged release. Keep the current ledger in IMPLEMENTATION_CHECKLIST.md and evidence in TEST_RESULTS.md. Verify database changes with PostgreSQL before applying. Verify remote settings and live behavior separately.

## Chart and replay data flow

HTTP requests for the same history page share pending work inside the same browser session. The backend authenticates and authorizes each caller before joining concurrent broker reads. At most 64 distinct broker history calls may be pending. Completed requests leave the pending map immediately. The permission-gated history cache is separate.

The socket starts with an instrument snapshot. Later heartbeats carry status while quotes follow FIFO order. A full outbound queue triggers a reconnect and history refresh. Each quote contains the current one-second bid candle. The browser folds ticks within a second and keeps a short delivery window across renders. For candles updated during a history read, the chart combines historical opens and extrema with the latest streamed close. A history load cannot erase newer streaming bars.

Replay mounts its own chart. Secondary interval requests cover a bounded window. The worker filters to fully closed source candles at the cursor and applies each value only at or after the corresponding close. Only one worker request and the newest pending request are kept per chart. Restart clears plots and drawing selection beyond the cursor. The chart never extrapolates prices into empty intervals.

## Alerts and workspace writes

Alert evaluation isolates failures by rule. Failed history reads for the same symbol and interval back off for ten seconds. A separate bounded delivery queue retries the same notification up to twice with the original rule ID, version and event timestamp. Database uniqueness protects against duplicate inserts. In-flight work can be lost on process restart or queue exhaustion.

A workspace write compares its base revision with the database. On a conflict the client reads the current version, compares independent groups to the base, and combines non-overlapping edits. An overlapping group needs an explicit choice. The next save still checks the new revision. Polling pauses during replay to keep a remote layout from changing the selected instrument. No account data is saved to an offline workspace cache.

## Professional chart workspace

The prior release record is archived in STATUS.md. Use IMPLEMENTATION_CHECKLIST.md for current coverage. Lightweight Charts handles timed data and native pane transforms. Chart.tsx overlays a device-scaled Canvas with price and time anchors. Drawing hit testing and painting share geometry in drawing.ts. Only the selected instrument's drawing array is modified. Shared appearances and symbol-scoped drawings are deliberate compatibility constraints in the current schema.

The factory in appearance.ts supplies the monochrome palette, typed values and setting bounds. Preferences.tsx keeps an uncommitted draft until Apply, Save as default or OK. Templates.tsx and workspace.ts validate snapshot fields, intervals, study configuration, style and shape. Version 2 reads prior eight-cell documents into sixteen slots, replaces recognized legacy stock colours, and retains customized chart colours and existing drawings. A saved workspace retains its active chart. A named default is available for explicit restore. Browser storage is never used for a broker secret.

The alert worker sees only rules authorized by its database RPC. The optional screener payload is independent. The existing daily bid history read produces last-completed UTC bar metrics in screen.py. Each permitted WebSocket sends a snapshot at bootstrap and subsequent changes. A day field identifies the source bar. RSI and ATR use Wilder smoothing. Volatility uses 20 daily log returns with sample deviation and a 252-session assumption. MACD uses independent 12 and 26 period EMA seeds. Trend is SMA20 minus SMA50. Live change uses the last daily close and current bid. Session change measures the previous completed bar from open to close. The client combines these only while the relevant quote is fresh and clears feed state on disconnect. No new vendor request, credential, order endpoint or historical database is involved.

Screen choices and list membership reside in the user's workspace. Derived values and raw quotes do not. The UI sends no replay cursor or saved screen to the broker. Technical studies use a worker per chart, bounded pending work, and prefix-only replay input. The frontend and backend accept an absent ask. The web application can deploy before the new service, in which case two-sided fields or metrics stay unavailable.

## Recording-driven chart interactions

The chart maps pointer coordinates through the active Lightweight Charts series and logical time scale. Both the first-click preview and drag gesture use the same draft and commit path. Temporary guides and measurements stay local. A rectangle stores two time/price anchors and derives eight screen handles. Fib retracement levels interpolate prices before coordinate projection so a logarithmic scale changes only their positions.

Studio.tsx holds the two clamped floating strips and the transactional drawing editor. Drawing templates whitelist optional detail fields and omit IDs, coordinates and membership state. Existing version 2 workspace JSON accepts missing optional fields. A shared alert list supplies the sidebar and all live chart layers. ChartLayers.tsx projects private price rules into the chart pane and presents paginated source bars, bounded by the replay cutoff. Display rounding occurs in the scale formatter.

## Script and simulation layer

The terminal lazy-loads the analysis panel and CodeMirror on first use. Chart slots publish raw source candles to the active workspace. Replay supplies a slice ending at the cursor. The completion filter removes unfinished candles for inspection and simulation. Attached indicators can additionally process one developing candle. The [worker](../frontend/src/lab/compute.worker.ts) receives source, private library text, bounded candle data, context, snapshot time and optional cost assumptions. Attached plots and interactive tests share the same parser and numeric operations. Each editor action uses its own cancellable worker. Attached charts reuse one worker per program and chart context. A ready message starts the execution budget after loading the worker and its imports. A separate 30-second deadline covers startup. Built-in studies and custom plots allocate distinct panes.

[The Pine reader](../frontend/src/lab/pine.ts) groups wrapped lines and parses expressions with Acorn. [The compiler](../frontend/src/lab/script.ts) resolves variables, expands user functions and bounded loops, and emits a fixed instruction sequence. [The runtime](../frontend/src/lab/runtime.ts) uses private numeric registers for each run. Operations execute in source order per bar. Historical reads reference the committed prior bar and mutable variables can carry forward their final value. Compile-only sends an empty candle array to the worker, so no historical calculations or simulated fills occur. The worker never receives credentials.

The rule builder emits readable source. A saved generated program retains its visual plan if unedited. Restore checks regeneration against source. The simulation engine takes aligned vectors and OHLC data and returns a per-run report. The separate paper ledger accepts only manual confirmed actions. There is no strategy-to-order adapter.

The version 2 workspace accepts four additive fields. Programs and per-slot links form one conflict group. Paper balances and dock height use the existing revision protocol. Older profiles initialize the new fields without a migration. No shared template contains the library or paper accounts. See [script reference](SCRIPTING.md).

## Drawing workspace · 26 December 2026

The shared registry in frontend/src/toolkit.ts assigns tool groups, anchor counts and pattern labels. Stored names remain stable. ToolIcons.ts supplies original paths and Lucide icons. Chart.tsx collects time and price anchors and routes pointer events to drawing.ts and geometry.ts. Hit testing uses the same paths as rendering. Position grips are derived from the three stored coordinates. The fourth grip controls the shared end time. Calculations receive the chart's raw bars through the visible replay boundary. A user-drawn projection stays on the overlay and never enters the price series, alerts or order book.

Colour.tsx places its swatches in the closest active dialog or terminal. RGB hex values stay separate from the bounded opacity fields. Workspace defaults fill missing fields on older charts. Position styles remain inside the existing validated drawing detail structure. No new packages, backend routes, provider settings, database tables or migrations are required.

## Pine data flow · 27 December 2026

See [research decisions](PINE_RESEARCH.md) and [support matrix](PINE_COMPATIBILITY.md). Compile once per attached worker. Keep one active calculation and coalesce pending snapshots. The worker reports static history needs to the host. The host revalidates symbols and frames, deduplicates contexts and loads bounded secondary history through the member API. Cache reuse is limited to the same interval bucket for under one minute. Merge by close time in a forward pass. Replay rewinds discard obsolete pending results.

At each sample the VM replays the bounded prefix to rebuild committed state. A per-bar journal stages scalar varip inputs and outputs and commits on success. The final observed update is re-evaluated at confirmation. This costs CPU proportional to history size and does not recreate a tick stream. A Lightweight Charts primitive attached to the first script plot draws marks, fills and tables. Strategy testing remains isolated. Library versions occupy the existing program collection. No backend, permission, CSP or storage schema change.
