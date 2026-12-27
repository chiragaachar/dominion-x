# Release and maintenance runbook

## Build and promotion

1. Inspect current main and develop in the existing private repository. Start from the current implementation and preserve unrelated work. Use the [local commands](../README.md) and the isolated origins in [quality.yml](../.github/workflows/quality.yml). Keep credentials out of CI.
2. Run TypeScript, ESLint, frontend unit tests, optimized build and Playwright. Run Ruff, pytest and the PostgreSQL policy harness. Run npm audit and pip-audit in CI. For an independent calculation check install NumPy and TA-Lib 0.8.4 in an isolated Python environment, then run the frontend tests/reference.py script. This is an optional test dependency only.
3. Push to develop. Wait for the [Vercel preview](https://vercel.com/chiragaachar/dominion-x/deployments) for that exact revision. Confirm the [workflow](https://github.com/chiragaachar/dominion-x/actions) succeeded and inspect the change set. Merge the reviewed pull request into main with an expected-head check. Avoid force updates.
4. The existing Git integrations deploy the frontend from frontend and the Python service from backend. Railway can skip frontend-only commits. Keep one backend process to avoid duplicate subscriptions. This release uses existing Supabase tables, one versioned private JSON document per owner, and no database migration. Do not reapply historical migrations under new names.
5. Check the exact SHA and production aliases on Vercel. Check the live [app](https://dominion-x-gules.vercel.app/), manifest, mark, service worker, offline shell and document headers. Confirm [Railway](https://railway.com/project/fde15c51-f52e-4db6-8066-91d524d95c2d) deployed the backend and [health](https://market-data-backend-production-0dc3432b.up.railway.app/healthz) returns success. Unauthenticated history and administrator checks must fail closed.
6. For every instrument, inspect resolution, fresh_tick, two_sided, tick_progress_60s and ohlc milestones after the deployment. A handshake or health success is insufficient. Milestones are emitted once per process and symbol. Compare current tick ages and actual prices using a signed-in administrator and the authorized source. Report closed, stale and unavailable states separately.
7. Before broad adoption exercise actual confirmation and recovery, chart and cloud access on two devices, Android/iOS installation, replay and a reconnect cycle. Do not grant redistribution as part of acceptance.

## Maintenance and rollback

Monitor errors, market state, queue pressure, last-update ages, reconnect counts, gaps, quotas and membership changes. Test dependency upgrades on develop. Stop on a rate limit and wait for the authorized window. Review licensed data coverage regularly.

To roll back, identify the prior known-good frontend and backend from the release record, promote that Vercel deployment and use Railway rollback where required. Revert the release through a reviewed commit so Git matches the deployed code. Preserve the Supabase data and existing credentials. A legacy client may discard new settings if it saves a newer document. Suspend editing during rollback and verify compatibility against a private copy before reopening. For future schema changes use additive, backward-compatible migrations tested against both versions. Never delete user data as a rollback step.

See [operations](OPERATIONS.md), [security](SECURITY.md), [environment](ENVIRONMENT_VARIABLES.md) and [release results](TEST_RESULTS.md).

## Desktop recording release

Deploy the frontend through the existing develop preview, run the pull-request checks, then merge the verified head to main. Recheck the production alias, new stylesheet, signed-out boundary and Railway health endpoint. No database changes. A frontend rollback can use the previous Vercel deployment. Existing version 2 workspace rows remain valid. Recheck rendering of the optional drawing fields after a rollback.

## Script and simulation release

Use the existing frontend pipeline. The clean install pins CodeMirror, Lezer and Acorn. The frontend test command verifies dependency notices before running unit tests. Preview the exact develop commit. Confirm the sign-in page, component notices, worker bundles, private plot save and replay isolation. Use the isolated browser suite for authenticated workflows when preview credentials are unavailable. Confirm the main deployment after merge. Railway should skip the unchanged backend. No schema rollback is necessary. On regression roll the frontend back to the recording release (83a1611) and preserve the owner workspace JSON, including newer fields.

### Production delivery note · 23 December 2026

The integration built the develop preview for PR 7. After merging, the new production job was absent from both Vercel and GitHub status. The release used the existing Vercel project and its existing GitHub connection to build the verified main SHA. If this recurs, first verify the merged SHA, preview and CI, confirm there is no active deployment for that SHA, then use the existing project’s Git deployment action. Check the resulting deployment revision, production target and alias as well as the public site. Keep credentials and environment bindings unchanged. See [production verification](TEST_RESULTS.md#final-release-checks--23-december-2026).

## Pine compatibility update · 27 December 2026

Frontend only. No new service, secrets, environment variables, Supabase migration, market permissions or runtime dependency. After the develop build, verify the signed-out preview, component notices, worker loading and existing tests. Test [the guide](SCRIPTING.md) with a private member account before making live-data parity claims. Compare Inspect with the completed chart bar, confirm replay cannot read future secondary data, and detach to stop updates. Check production and CI by revision. The rollback target before this change is main c8e038a. Preserve workspace JSON on rollback. The previous editor cannot interpret new constructs.

## Historical market data verification

The release message tag `[verify-history]` starts a paced, read-only pass on
an enabled Railway process. It reuses each native candle response for derived
intervals. Inspect the Railway structured history_check events for symbol,
intervals and bar counts. Empty results require investigation. The tag
`[check-pages]` checks two non-overlapping one-minute pages per symbol via
the asynchronous history service. Both checks use the normal account rate
limiter and run at startup, including a restart on a tagged release. Omit
both tags on routine releases.

The browser retries failed loads with bounded backoff and keeps a retry
control visible even when ticks arrive. Market events beginning with
history_request, history_envelope or history_ohlc distinguish transport,
payload and validation failures. These diagnostics omit raw bodies and
credentials. Repeated transport or server failures trigger signed route
rediscovery at most once per two minutes. Access denials and explicit
rate limits do not trigger it. Check for history_route_changed or
history_route_unchanged before attributing an incident to stale routing.
