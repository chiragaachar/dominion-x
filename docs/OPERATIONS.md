# Production operations and administrator guide

## Ownership and access

- [Private source](https://github.com/chiragaachar/dominion-x) uses main for production and develop for integration.
- [Vercel](https://vercel.com/chiragaachar/dominion-x) builds frontend with Next.js. [Production](https://dominion-x-gules.vercel.app/) serves the application. [Deployments](https://vercel.com/chiragaachar/dominion-x/deployments) shows preview and production builds.
- [Railway project](https://railway.com/project/fde15c51-f52e-4db6-8066-91d524d95c2d) runs one Python service in Singapore. [Health](https://market-data-backend-production-0dc3432b.up.railway.app/healthz) confirms process health only. A successful response cannot confirm a working feed.
- [Supabase](https://supabase.com/dashboard/project/wyjwjqnosyangyrhttfn) hosts authentication and PostgreSQL in Mumbai. Keep email confirmation enabled. In [URL Configuration](https://supabase.com/dashboard/project/wyjwjqnosyangyrhttfn/auth/url-configuration), use the production origin and its exact trailing-slash redirect. Test the confirmation and password recovery emails in the browser that started the request. Check sender quotas and approved SMTP arrangements before inviting a community.

In the app, an approved administrator sees the users icon. Check the address before approving, rejecting or suspending a member. Sharing and alert rights can be changed independently. Registered users cannot change their own membership, privileges or role. Profiles and workspace queries use RLS. The backend revalidates active sockets every five seconds. A suspended session can remain connected for that interval plus a network round trip. The page also refreshes its own membership every 15 seconds.

Use **Administration → Refresh** for a new health snapshot. **Resolved** counts mapped symbols. **Live now** counts fresh instruments at the time displayed in UTC. **History seen** counts instruments that returned candles since the current process started. Expand **Instrument status** to compare tick ages and history by symbol. Gap counts include gaps over 60 seconds and can include scheduled market closures. The member search filters by email or membership status. Approvals, suspensions and sharing permissions apply to member accounts only.

The first administrator must be the owner-designated Auth user. For a fresh installation, a database owner can update exactly one verified member by matching both the user's UUID and confirmed address in auth.users and public.profiles. Never assign the role to the first person to register. For an existing unconfirmed user the private first_admin table can hold a single nomination bound to the UUID and SHA-256 digest of the lowercase email. Only a confirmed address match can activate it. A consumed nomination is deleted. The public app has no write privileges to this table. To revoke an outstanding nomination, remove the corresponding row as database owner. A profile email, address hash or user ID should never be committed to source.

## Private market verification

Open [Railway service variables](https://railway.com/project/fde15c51-f52e-4db6-8066-91d524d95c2d/service/36e31047-74f4-4053-885c-2af8e745e305/variables?environmentId=4d1956b5-0782-4e04-adb5-50873899b99b). Confirm **Dominion X → production → Market Data Backend → Variables**.

| Variable | Value and handling |
| --- | --- |
| EXN_API_KEY | Read-only key identifier from Exness API Management |
| EXN_PRIVATE_KEY | Complete matching Ed25519 PKCS#8 private PEM, with real or escaped line breaks, or the verified 128-character hexadecimal key format |
| EXN_ACCOUNT_ID | Numeric account ID linked to this key |
| EXN_DISCOVERY_BASE_URL | Default https://api.exness.com. Check the Gateway listed in DNS Hostnames for this account. Use that HTTPS origin before discovery, without a path. |

Enter these only on Railway. Keep keys, IDs and signed requests out of chat, GitHub, Vercel, browser storage and logs. Use only read-only scope. Use the variable menu to seal sensitive values. Keep a secure owner-controlled copy before sealing. Apply staged changes and deploy. Do not copy values from the diagnostic site. The four fields above are the only broker credential settings. Additional switches below are approvals, never credentials.

1. When permitted for owner testing, set EXN_PROCESSING_APPROVED=true. Leave EXN_DISTRIBUTION_APPROVED=false. Leave EXN_CACHE_SECONDS=0 and EXN_TICK_RETENTION_SECONDS=0. Deploy and wait for Railway success. Open Administration as the verified owner. The data gateway performs a signed GET for discovery, checks limits, resolves instruments and signs the tick handshake. The same bid source forms OHLC bars and live chart updates. Ask and spread are shown only with a valid two-sided tick.
2. Examine only bounded market milestones in the Railway deployment logs. Look for discovered, signed_limits, resolved, handshake, fresh_tick, two_sided, tick_progress_60s and ohlc. The service reports canonical symbols only. A subscription acknowledgement alone cannot confirm live prices. Verify each of the eleven symbols, timestamp progression, OHLC values versus the source and an authenticated chart. Validate seconds bars against genuine second data. Check gaps, stale transitions, closed symbols, reconnection and reopening. A broker 429 stops automatic retries. Review the account limits and wait for the permitted window before restarting.
3. If no permission exists to process or share quotes, keep processing or distribution off respectively. Get written authorization covering this account, the intended members, storage and caching. Only then set EXN_DISTRIBUTION_APPROVED=true for members. Configure independent retention limits within that permission. At present the optional tick buffer is volatile and bounded at 20,000 entries per instrument and 24 hours. The historical cache holds up to 96 closed pages for at most one hour. A restart clears both. Historical seconds come from broker S1, S5 or S15 bars. Larger custom intervals use compatible source bars, never interpolation.
4. The current instance uses a single feed and bounded queues. Do not scale the replica or worker count until data sharing, quota coordination, persistent alert ownership and cost have been reviewed. Keep health checks on /healthz and disabled HTTP access logs. To stop processing, turn off the switches, redeploy and revoke the credential with Exness if necessary.

## Other environment settings

The production frontend only needs NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and NEXT_PUBLIC_API_URL. They are public endpoints and a publishable key. Preview deployments receive no production values and display a locked sign-in view. Use a dedicated sandbox to exercise a preview. Railway requires SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, APP_ORIGINS (exact browser origin, no trailing slash) and ALERT_WORKER_SECRET. The worker uses a dedicated random value paired with a digest in dx_private.worker. It can list enabled rules and record notifications through a restricted procedure. Keep this secret sealed. For rotation, provision the new digest, switch the backend variable and confirm service health before removing the old digest. A Supabase service-role key is unnecessary.

The calendar expects a licensed Trading Economics feed with TE_KEY and TE_DISTRIBUTION_APPROVED=true. News expects FMP_KEY and FMP_DISTRIBUTION_APPROVED=true for Financial Modeling Prep forex and crypto headlines. Check the provider timestamp zone before setting FMP_TIMEZONE. Confirm coverage for gold, silver and all instruments. No paid provider has been activated. The adapters fail closed without approval. Respect news link attribution, usage, display and rate terms.

## Releases and recovery

1. Use a development branch or develop. Review the [GitHub checks](https://github.com/chiragaachar/dominion-x/actions) and Vercel preview. The workflow builds, lints, runs TypeScript, browser and backend tests, audits dependencies and applies the migrations to an isolated PostgreSQL runtime. There are no privileged CI variables. Confirm green results before merging.
2. The Git integrations watch main. Railway watches /backend/**. Root is /backend and runtime is Python 3.12. The start command is uvicorn main:app with one worker on port 8080 and no access log. Vercel uses frontend, npm ci, npm run build. Confirm READY or SUCCESS and the expected Git revision, then check HTTP responses. Confirm anonymous history is rejected, inspect the session origin and test sign-in with a test member. Avoid approving a release on a queued build alone.
3. The connectors do not expose branch protection or Railway's Wait for CI switch. In GitHub Settings → Rules → Rulesets require pull requests and the checks job on main where the plan supports it. In Railway Settings → Source enable Wait for CI once the workflow is detected. Until enabled, direct pushes can deploy before the checks finish. Do not upgrade the plan automatically.
4. Apply only reviewed, locally tested SQL through Supabase migrations, in file order. Keep production migration records with their SQL. No destructive SQL runs during application deployment. Review RLS and the security advisor after every migration. For production backup and recovery, confirm the project's available database backup options before editing live data.
5. For a faulty release, disable distribution and processing first if data safety is at risk. Use Vercel's prior known-good production deployment, Railway's successful deployment history and a reviewed Git revert to restore matching code. Verify health, authentication and anonymous denial. Leave additive database changes in place if compatible. For incompatible changes, review a forward repair or an isolated restore before changing production. Never drop user data automatically.

## Cost and licenses

No paid plan or subscription was authorized or activated. Supabase quoted USD 0/month, Vercel is Hobby, Railway used trial credits (USD 5 available at setup). The approved incremental cash budget is USD 0. Trial credits and free limits do not guarantee continuous background processing. Confirm Hobby eligibility for intended use before any commercial rollout. Paid subscriptions, custom SMTP, storage expansion or licensed market distribution require owner approval.

Next.js, React, Tailwind CSS, FastAPI and much of the supporting stack use permissive licenses. Lightweight Charts and the Python websocket-client use Apache 2.0. Inter and IBM Plex Mono are OFL fonts. Lucide has ISC and its included Feather notice. See THIRD_PARTY.md for the package metadata and license references. Preserve the TradingView attribution and all applicable notices. Software licenses provide no market-data rights.

## Documentation

- [Exness API key and host setup](https://www.exness-api.com/)
- [Exness host discovery](https://www.exness-api.com/trading/get-started/access-point-host-discovery)
- [Exness candle history](https://www.exness-api.com/reference/trading/get-candle-history)
- [Exness WebSocket subscriptions](https://www.exness-api.com/trading/get-started/subscribe-to-websocket-events)
- [Railway Git deployments](https://docs.railway.com/deployments/github-autodeploys)
- [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)
