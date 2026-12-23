# Development progress

## 23 December 2026 · Audit and design decisions

- Phase 1 inspected the existing private repository, production revision 430409f, preview b150ba1, Railway service and milestones, Vercel deployment and variable names, Supabase project health, migrations, approval role count and policy metadata. No secret values, account rows or user content were exported. The current service logged separate resolution, fresh tick and OHLC milestones for all eleven names at startup. These events are emitted once per process.
- Phase 2 established the [parity inventory](FEATURE_PARITY.md). Keep the approved stack and one privately synced workspace. Use a versioned document reader rather than altering the accounts database for preferences. Keep data-dependent controls honest and unsupported services off.

## First implementation checkpoint

- Phase 3 introduced a neutral token palette, white vector logo, raster PWA icons, responsive sign-in and loading identity, dark, light and system appearance, and offline gating. No splash delay. The authentication workflow remains intact.
- Phase 4 added validation of optional two-sided ticks, 11 time-based price views, 32 preset intervals, typed interval shortcuts, recent selections and more scales. Ask is optional. Source access and retention flags are unchanged.
- Phases 5–6 introduced settings drafts, named presets, management and import, 16-cell versioned preferences, a crosshair data window and grid focus. Existing private drawing data survives upgrades. No new database objects.
- The original 14 browser cases were rerun. Two selectors needed exact matches after Save layout was added. All affected cases passed on rerun. Isolated tests covered 11 price renderers, 9 grid counts, template management and independent session restoration of applied settings. All 21 local frontend tests, 33 backend tests and local SQL policies passed. See TEST_RESULTS.md for final checks.
