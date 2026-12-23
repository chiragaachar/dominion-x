> Historical baseline. For the professional workspace see [implementation status](IMPLEMENTATION_CHECKLIST.md) and [verification](TEST_RESULTS.md).

# Dominion X v4.0 · release and verification report

23 December 2026 · Private analysis workspace. The login site and API service are deployed. The owner account has a verified email, an approved profile and the administrator role. Community market distribution remains disabled. The private Exness check below was a point-in-time server check.

## Feature checklist

Each row states the strongest evidence for its scope. “Tested” includes isolated fixtures. Production checks are listed separately. The original requirements are in SPECIFICATION.md.

| Milestone | Status | Evidence and remaining limits |
| --- | --- | --- |
| 1. Lab integration | Implemented | Reused the v1.4 Python key parsing, origin validation, signed GET, discovery, authenticated Python WebSocket handshake and subscription. The diagnostic project was left untouched. |
| 2. Infrastructure | Verified in production | Independent GitHub, Supabase, Vercel and Railway resources. Supabase reported healthy. Vercel served the sign-in site and Railway responded at /healthz. |
| 3. Source control and checks | Tested | Private main and develop branches. GitHub Actions validates frontend, backend, SQL, browser interactions and audits. Vercel preview and production builds observed. Enforced branch protection and Railway Wait for CI remain unverified or disabled. |
| 4. Membership and database | Verified in production | Owner registration, email confirmation, sign-in record, admin approval and single-use nomination consumption checked in Supabase. RLS enabled on five public tables. Anonymous direct data reads returned 401. |
| 5. Live prices | Tested | A private production gateway check observed fresh ticks for all eleven instruments. Continuous availability and the signed-in browser display still need verification. |
| 6. History and aggregation | Tested | Unit coverage for native seconds sources, aggregation, UTC calendar alignment, duplicate handling, cross-second batching, late history responses and concurrent requests. The private gateway returned OHLC data for all eleven symbols. Closed-market fields, precision, rate policies and every interval still need live comparison. |
| 7. Chart workspace | Tested | Browser tests exercise candles, line, Heikin Ashi, symbol search, chart menus, dark and light themes, desktop and phone sizing, history retry and a PNG download. Manual verification still needed for long scroll sessions, full-screen and scales across devices. |
| 8. Drawings | Tested | Timestamp and price anchors, selection, movement, editing, styles, locks, templates and undo. Tests cover tool creation, magnet, risk/reward, a browser drag saved through an intercepted workspace request, selecting a line, lock controls, undo, redo and the phone Fibonacci menu. Verify every handle and device combination manually. |
| 9. Standard indicators | Tested | All 31 calculations checked for prefix invariance with future bars appended and finite output on test data. Eight numerical checks and higher-timeframe alignment. Full independent reference validation remains open. Ichimoku uses conversion, base and two displaced span lines with a filled cloud. No lagging line. Parabolic SAR uses point markers. Tick volume requires explicit broker data. |
| 10. Manual replay | Tested | Selected-bar replay, single step, date selection, play, speed, restart and exit. Browser tests cover start, single steps at all six speed settings, history reuse, restart and exit. Date mode retrieves a bounded window. Live feed data is separate. Verify all speeds and long custom windows with broker history. |
| 11. Layout and watchlist | Tested | Eleven symbols in three categories, stars, search, 1/2/4/8 layouts and sync switches. Two- and eight-chart loading passed in Chromium. Different-session crosshair alignment still needs testing. |
| 12. Cloud sync | Tested | Independent browser sessions with intercepted storage combined separate edits and resolved overlapping edits using revision checks. PostgreSQL owner isolation tested. Two physical devices, real concurrent writes and sign-out storage review remain open. |
| 13. Alerts | In progress | Server-side price and SMA, EMA, RSI, momentum and ROC comparisons with a fixed level. Alerts use tick crossings. Cross-over and cross-under use the configured threshold. No indicator-to-indicator comparisons. Unique event keys, one-time actions, independent rule failures and delivery retries tested. Background execution depends on service uptime and authorized data. Browser notifications need a running page. |
| 14. News and calendar | Blocked | Trading Economics calendar and Financial Modeling Prep headline adapters tested with intercepted vendor responses. No licensed feed or paid provider activated. |
| 15. Session clock | Tested | Sydney, Tokyo, London and New York use local session hours, IANA time zones and weekend rules. DST tests passed. Indicative hours do not assert broker availability. |
| 16. Administrator | Tested | Owner's active role verified in PostgreSQL. Privileged controls and backend health restricted by membership. An isolated phone browser tested per-symbol health, member search, status filtering, approval, suspension, restoration, sharing access and rejection. Confirm with a real second account before onboarding. |
| 17. Community sharing | Implemented | Explicit template publication with private-by-default workspaces. Policy tests include ownership and shared read access. Validate imports and revocation with multiple real users. |
| 18. PWA and touch | Tested | Chromium tests at desktop, 360 px and 390 px. Manifest, icon, service worker and offline document served over HTTPS. Installation and OS-level notification delivery on physical Android and iOS devices remain open. |
| 19. Security and performance | In progress | RLS, session checks, denial tests, CSP, restricted origins, secret separation, queue bounds, lint and dependency audits. No production capacity benchmark or independent security audit. |
| 20. Releases | Verified in production | [Website](https://dominion-x-gules.vercel.app/) served the sign-in page. [Railway](https://market-data-backend-production-0dc3432b.up.railway.app/healthz) reported version 4.0. The protected history API returned 401 anonymously. |
| 21. Secure setup | Implemented | See OPERATIONS.md for Railway-only credentials, activation switches and rollback. No Exness setup controls exist in the site. |
| 22. Genuine market verification | In progress | On 23 December 2026, the private production check observed authenticated Exness connectivity, ticks and OHLC data across eleven instruments. This does not establish ongoing availability or redistribution rights. |
| 23. Final acceptance | In progress | See the test record below. Remaining work includes authenticated browser checks, licensing, a second member and physical-device tests. |

## Test record and production evidence

- Backend suite passed 22 tests locally. Coverage includes an isolated signing round trip, adapter protocol, reconnect after failure, denied access, socket revocation, event-time deduplication, alerts and provider parsing. Two deprecation warnings were observed in test tooling.
- Frontend suite passed 16 unit tests and 14 isolated Chromium scenarios. Lint, strict TypeScript and Next.js production build passed. CI uses intercepted data and a restricted test origin. No generated market samples ship in the application.
- PGlite executed both migrations against an isolated Auth schema and tested authorization, denied self-promotion, account-bound activation, private information isolation, suspension, session deletion and notification deduplication. Real Supabase migrations and RLS grants were checked separately.
- An initial GitHub run failed because Ruff classified backend imports differently from the repository root. The explicit source directory fixed it. [Run 51209019470](https://github.com/chiragaachar/dominion-x/actions/runs/51209019470) passed. The follow-up release is tracked in [PR 2](https://github.com/chiragaachar/dominion-x/pull/2). Current evidence is in [Actions](https://github.com/chiragaachar/dominion-x/actions).
- The Supabase security advisor reported that two private tables have RLS enabled without public policies. This is intentional. It also flagged disabled leaked-password protection. Review plan eligibility and approve any additional costs before enabling paid protections.
- No plaintext broker secrets were provided, logged or committed. Preview deployments use no production settings. There is no automation for trading, scripts or backtests.

## Limits and next work

- Admin-only private market verification must precede sharing. Confirm specific rights for redistribution, caching and retention. Storage defaults to zero. Optional in-memory tick buffers expire and disappear on restart. A durable tick archive is not implemented. The broker's native second bars are the only source of historical second candles currently served.
- Interval limits depend on source granularity and broker quotas. Bars with missing source periods are not interpolated. Gap counting cannot distinguish every scheduled break from an outage. Replay history is limited to loaded data. Multi-timeframe values are based on closed source bars. Refresh behavior around broker session boundaries needs a live comparison.
- For a new deployment, review pricing and licenses in OPERATIONS.md and THIRD_PARTY.md. No paid infrastructure is authorized. Trial credits can expire or run out.
- Before a larger rollout, test adverse network conditions, real alert delivery and storage growth, require branch checks, harden provider quotas, and measure latency, cross-device behavior and eight-chart resource consumption. Prioritize data quality and account isolation in future upgrades.
