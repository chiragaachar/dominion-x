# Development progress

## 23 December 2026 · Audit and design decisions

- Phase 1 inspected the existing private repository, production revision 430409f, preview b150ba1, Railway service and milestones, Vercel deployment and variable names, Supabase project health, migrations, approval role count and policy metadata. No secret values, account rows or user content were exported. The current service logged separate resolution, fresh tick and OHLC milestones for all eleven names at startup. These events are emitted once per process.
- Phase 2 established the [parity inventory](FEATURE_PARITY.md). Keep the approved stack and one privately synced workspace. Use a versioned document reader rather than altering the accounts database for preferences. Keep data-dependent controls honest and unsupported services off.

## First implementation checkpoint

- Phase 3 introduced a neutral token palette, white vector logo, raster PWA icons, responsive sign-in and loading identity, dark, light and system appearance, and offline gating. No splash delay. The authentication workflow remains intact.
- Phase 4 added validation of optional two-sided ticks, 11 time-based price views, 32 preset intervals, typed interval shortcuts, recent selections and more scales. Ask is optional. Source access and retention flags are unchanged.
- Phases 5–6 introduced settings drafts, named presets, management and import, 16-cell versioned preferences, a crosshair data window and grid focus. Existing private drawing data survives upgrades. No new database objects.
- The original 14 browser cases were rerun. Two selectors needed exact matches after Save layout was added. All affected cases passed on rerun. Isolated tests covered 11 price renderers, 9 grid counts, template management and independent session restoration of applied settings. All 21 local frontend tests, 33 backend tests and local SQL policies passed. See TEST_RESULTS.md for final checks.

## Second implementation checkpoint · 23 December 2026

- Phase 4 added bounded price-free milestones to distinguish an initial quote from a subsequent valid event at least a minute later. The earlier process recorded a stream interruption. Post-deployment verification must use new event times.
- Phase 5 expanded to 34 drawings and 60 studies. Added a searchable drawing and study tree, UTC coordinate editing, groups, persistent mode, favourites, stacking, locks, same-symbol clipboard and visibility. Added source, pane and interval control, study descriptions and independent numerical checks. Aligned ATR seeding with the first full set of prior-close ranges.
- Phases 6–7 added named watchlists, list file validation, order and two column sets. Added a screener using completed daily measures derived from authorized reads that the service already performs. Technical snapshots are separate from current quotes. No new upstream subscriptions.
- Phases 8–9 added multi-size, offline/cache, geometry, study, list, screener, performance and security checks. See the test report for scope and the open acceptance matrix. The full local suite passed after disambiguating the Group and Ungroup controls in the browser test.
- Phase 10 is gated on the new candidate's preview, PR and CI, followed by service health, authentication boundaries and all eleven instrument milestones. No credentials, membership records, service subscriptions, database schema or distribution settings changed.

## Next development sequence

1. Check the latest deployment record and the [checklist](IMPLEMENTATION_CHECKLIST.md) before changing code. Confirm private owner chart prices, stale transitions and same-symbol timestamps against the authorized source. Do not infer distribution rights.
2. Add instrument comparison with a shared starting timestamp, pane-specific appearances, manual grid splitters and independent drawing scopes. Migrate the version 2 document additively, preserve default symbol-scoped drawings and extend conflict tests.
3. Finish numerical references and per-plot style controls. Add separate synthetic bar constructors only after defining path, reversal, timestamp and replay policies with no invented intrabar history.
4. Extend the unit-based paper ledger with validated instrument metadata, conversion and cost rules, pending order states and partial fills. Keep existing replay accounts isolated. Do not route any real-money orders.
5. Extend durable server alerts, touch menus and device acceptance. Keep vendor adapters gated until the owner has approved any necessary service and the license covers intended use.

## Phase 10 · Deployed 23 December 2026

- PR 4 merged after both CI runs and an authenticated Vercel preview check. Main 98dbac1 passed CI. Vercel and Railway both deployed this exact version. [Public app](https://dominion-x-gules.vercel.app/) and [backend health](https://market-data-backend-production-0dc3432b.up.railway.app/healthz) returned success. Private endpoints denied anonymous access.
- The new service recorded resolution, fresh prices, valid ask fields, historical candles and at least 60 seconds of event-time progression for all eleven symbols. See [per-symbol results](TEST_RESULTS.md#production-exness-verification). Do not infer member distribution rights, continuous availability or authenticated chart delivery. No new database migration or credential changes.
- The release evidence is a documentation-only follow-up on develop. Start subsequent implementation there. Use the next development sequence above. Full parity and authenticated physical-device acceptance remain open.

## Recording-based interaction release · 23 December 2026

- Analyzed 4,744 frames. See FEATURE_PARITY.md for the time-indexed audit. Shipped code candidate includes compact chrome, gray canvas option, grouped settings, short scale labels, price alert operations, contextual menu and table, draggable drawing strips, Fib details, eight rectangle handles, transient ruler and magnet strength.
- Local release gates passed. No credential or migration change. Check the GitHub pull request and deployment history for production status. Add release evidence after promotion.
- Next, verify a signed-in device against authorized live data, confirm price scale readability for narrow FX ranges, test draggable alert behavior under reconnects and extend the manual shape catalog. Review rights before enabling any additional data access. See KNOWN_LIMITATIONS.md.

## Open-source editor and analysis release · 23 December 2026

The recording release merged in [PR 5](https://github.com/chiragaachar/dominion-x/pull/5) at 83a1611. Preview, both branch checks, production build and main CI passed. Railway retained the prior backend.

The next phase adds private custom indicators, visual rules, simulation results and an isolated paper ledger. It reuses the existing chart library and adds MIT editor and parser dependencies. See [licensing](THIRD_PARTY.md), [supported syntax](SCRIPTING.md) and [test evidence](TEST_RESULTS.md). No new SQL, credentials, subscriptions, user changes or data redistribution.

Next, exercise signed-in owner access across actual devices, verify alerts and streaming under reconnects, and compare custom studies against independent fixtures covering sparse history. Add pending order state transitions only with explicit gap and expiration rules. Keep historical tests separate from live accounts and continue the comparison and chart work above.

### Release verification and follow-up

[PR 6](https://github.com/chiragaachar/dominion-x/pull/6) merged at 58fdfa7 after CI and a protected preview. Vercel served the new production styles and notices. Railway skipped the frontend-only release. A production asset test with isolated accounts and prices exposed a slow first-load timeout. The follow-up separates worker startup from the calculation budget. Retest slow connections on the same public assets after promotion. See [test evidence](TEST_RESULTS.md#additional-verification-and-worker-startup-regression).

### Published worker fix · 23 December 2026

[PR 7](https://github.com/chiragaachar/dominion-x/pull/7) reached [production](https://dominion-x-gules.vercel.app/) at a443368. The asset-level retest passed with a worker load longer than four seconds. See [final checks](TEST_RESULTS.md#final-release-checks--23-december-2026). The production build was triggered through the existing Vercel Git connection after the automatic build did not appear. Check automatic promotion on the next frontend merge. The backend, Supabase and public-market permissions did not change.

The follow-up on develop records this release only. Start the next implementation there. Keep real-user sign-in and instrument quote validation, more simulation order types, shared comparison timestamps and independent pane settings in the next acceptance pass. The live editor supports the bounded subset in SCRIPTING.md. A different hosted scripting license requires a separate decision.

## Position drawing settings · 24 December 2026

Long and short position plans now have independent profit and stop zone colours, fill opacity, label text colour, visibility and a quote-currency account risk budget. The selected-object strip offers quick zone colour changes. The original drawing coordinate, lock, undo, template and sync mechanisms remain in use. Both end handles share the same time when adjusted; existing saved drawings need no migration. See TEST_RESULTS.md for local acceptance and GitHub Actions for release verification. No broker execution, credentials, backend or database changes.

## Seven-day gold instrument · 24 December 2026

XAUUSD247 is supported as a distinct twelfth instrument in the frontend, the Exness adapter and the alert symbol allowlist. Discovery prefers the longest canonical prefix and refuses ambiguous suffixes so the two gold contracts cannot be confused. No provider fallback or fabricated data. Authorized account discovery, fresh tick and OHLC milestones are required before claiming live availability. Migration 202612240001 expands the existing alerts check without changing any saved rows or access policies.

## Drawing workspace · 26 December 2026

Compared the two desktop screenshots and sampled the position sequence, drawing menus and palette from the supplied recording. Expanded the drawing registry from 34 to 88 entries and added cursor erasing, guided multi-point anchors, independent position grips, time and price tags, hover statistics, two appearance presets and reusable colours and risk settings. Kept dark monochrome defaults, the existing market feed and the twelve-symbol universe.

Follow up with physical touch testing, independent numerical checks for the geometric variants, finer per-level editing and per-pane drawing scope. Keep traded volume profiles unavailable unless an authorized source supplies the required data. Use the commit's Actions and Vercel records to verify promotion.

## Private Pine-compatible compiler · 26 December 2026

Replaced direct vector expression evaluation with a source reader, compile step and forward-only numeric runtime shared by the editor, chart and simulator. Added a compile-only action, selected-line diagnostics, a Momentum streak example, user functions, persistent variables, conditional and compound updates, bounded for loops and additional built-ins. Retained private source storage and the current worker, chart, replay, account and feed boundaries.

Next, extend diagnostics for wrapped expressions and unused functions, add per-input controls and compare conditional series against independent numerical fixtures. Review the documented limitations before importing scripts. The deployment uses the existing frontend pipeline. Check the matching commit in GitHub Actions and Vercel for the outcome.

## Pine worker, language and visuals · 27 December 2026

Reviewed five upstream implementations and the public migration, runtime and API documentation. Implemented the [bounded subset](PINE_COMPATIBILITY.md) in the existing compiler. Added completed-bar inspection, static requests, observed-update rollback, private versioned libraries, numeric collections, records, chart primitives, alert conditions and regression coverage. No package or data-provider change.

Next, acquire authorized same-feed reference outputs beyond HMA, test session transitions and coalesced ticks with a signed-in member, expand conditional history and qualifier checks, and validate additional broker order types individually before enabling them. Consult the matching Actions and Vercel records for deployment status.

A second comparison pass exposed discrepancies on sparse series. Added isolated rolling sample buffers and a volume-specific regression for secondary averages. Reference runs include 600 more ordinary series observations and 228 sparse comparisons. The optional harness reads only external JSON and is not part of the product bundle.

External corpus testing prompted a fix for zero-argument map operations and new shape and character rendering, including marker-only overlays. The [external source acceptance table](PINE_COMPATIBILITY.md#unmodified-external-source-acceptance) is the baseline for the next pass. Prioritize the unsupported syntax in real v6 scripts and preserve explicit errors and execution budgets. Never suppress option errors to inflate acceptance.

Added typed constants, input group diagnostics, conditional plot and fill colors, line breaks, hidden helper plots and scoped ticker and exchange alert tokens. Three original v6 community scripts now execute unchanged on the offline fixture. The next target is a reference-checked set of v6 built-ins, more supported input types and explicit session rules. Keep oversized source budgets enforced until measured safely.

## 28 December 2026 · Mobile workspace and drawing gestures

Reviewed the 99-second portrait reference across watchlist, chart, editing, vertical selectors, tool categories, analysis hub, export and study controls. The phone shell reuses the existing chart, watchlists, indicators, scripting tools and account panels. Desktop retains its toolbar layout.

The cursor path previously intercepted position plans only, so a drag starting on an unselected rectangle panned the chart. The surface now hit-tests visible drawings before native chart panning starts. The ink layer captures the active pointer and isolates the corresponding touch start. New drawings use the last confirmed settings for that tool. Additive workspace fields store those styles and separate phone toolbar locations. Concurrent edits on different tool types merge independently.

Frontend release through develop, preview and main. No database migrations, credentials, trading or market feed changes. Physical-device acceptance should cover mobile Safari, Android Chrome, network reconnect, system clipboard and the native share sheet.
