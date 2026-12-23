# Dominion X 4.0
One private repository, one market process, two independent release targets. The frontend is a Next.js App Router application on Vercel. A public sign-in screen loads the client workspace only after Supabase Auth and a profile lookup. A protected user must hold an active, verified Supabase session and an approved membership. PostgreSQL is authoritative for private data. RLS policies consult the current session, never a user-supplied role. Private workspaces use optimistic concurrency and owner-only reads. Shares contain explicit snapshots of selected settings. Alerts and notification events are separate records. A dedicated server-only alert credential is scoped to enabled rules and event insertion.
 
The Railway process handles read-only Exness requests via the Lab 1.4 Python signer, discovery and ticks protocol. Only this process sees broker credentials. A shared upstream supplies event-time aggregation. Browser sockets authenticate on their first frame after an exact Origin check. An account-specific symbol resolver admits only the eleven requested names. Public health checks omit account information. Distribution, caching, retention and provider feeds require independent permissions. No synthetic data enters the application.

Milestones follow sections 26–28 in SPECIFICATION.md. Work proceeds from membership and data boundaries through feed adapters, interactive analysis, cloud sync, tests and staged release. Keep the full feature ledger and evidence in STATUS.md. Verify database changes with PostgreSQL before applying. Verify remote settings and live behavior separately.

## Chart and replay data flow

HTTP requests for the same history page share pending work inside the same browser session. The backend authenticates and authorizes each caller before joining concurrent broker reads. At most 64 distinct broker history calls may be pending. Completed requests leave the pending map immediately. The permission-gated history cache is separate.

The socket starts with an instrument snapshot. Later heartbeats carry status while quotes follow FIFO order. A full outbound queue triggers a reconnect and history refresh. Each quote contains the current one-second bid candle. The browser folds ticks within a second and keeps a short delivery window across renders. For candles updated during a history read, the chart combines historical opens and extrema with the latest streamed close. A history load cannot erase newer streaming bars.

Replay mounts its own chart. Secondary interval requests cover a bounded window. The worker filters to fully closed source candles at the cursor and applies each value only at or after the corresponding close. Only one worker request and the newest pending request are kept per chart. Restart clears plots and drawing selection beyond the cursor. The chart never extrapolates prices into empty intervals.

## Alerts and workspace writes

Alert evaluation isolates failures by rule. Failed history reads for the same symbol and interval back off for ten seconds. A separate bounded delivery queue retries the same notification up to twice with the original rule ID, version and event timestamp. Database uniqueness protects against duplicate inserts. In-flight work can be lost on process restart or queue exhaustion.

A workspace write compares its base revision with the database. On a conflict the client reads the current version, compares independent groups to the base, and combines non-overlapping edits. An overlapping group needs an explicit choice. The next save still checks the new revision. Polling pauses during replay to keep a remote layout from changing the selected instrument. No account data is saved to an offline workspace cache.
