# Deployment settings

Retain existing values. No new credential, service subscription or migration is required for the chart release. The repository's example files contain names and safe defaults only.

| Location | Names | Purpose |
| --- | --- | --- |
| Vercel → dominion-x → Settings → Environment Variables | NEXT_PUBLIC_API_URL, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Public HTTPS service origins and browser publishable key. Build time. Rebuild after a change. Use isolated values for tests. |
| Railway → production → Market Data Backend → Variables | APP_ORIGINS, PORT, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY | Exact trusted origins, platform port and server authentication configuration. |
| Railway only | EXN_API_KEY, EXN_PRIVATE_KEY, EXN_ACCOUNT_ID, EXN_DISCOVERY_BASE_URL | Existing read-only Exness connection. Only use the authorized discovery host. |
| Railway only | EXN_PROCESSING_APPROVED, EXN_DISTRIBUTION_APPROVED | Independent owner processing and member distribution decisions. This change grants no new permission. Community distribution remains disabled. |
| Railway only | EXN_CACHE_SECONDS, EXN_TICK_RETENTION_SECONDS | Permission-gated retention. Keep zero absent explicit authority. |
| Railway and the existing private Supabase worker configuration | ALERT_WORKER_SECRET | Must match the restricted database worker configuration. Rules require the existing distribution permission. |
| Railway only, subject to license approval | TE_KEY, TE_DISTRIBUTION_APPROVED | Trading Economics event adapter. Disabled without approved rights and key. |
| Railway only, subject to license approval | FMP_KEY, FMP_TIMEZONE, FMP_DISTRIBUTION_APPROVED | Financial Modeling Prep headlines. Verify source timestamp semantics and redistribution first. |
| Supabase → Authentication → URL configuration | Site URL and allowed redirects | Keep the existing production URL and exact approved callback targets. |

[Railway variables](https://railway.com/project/fde15c51-f52e-4db6-8066-91d524d95c2d/service/36e31047-74f4-4053-885c-2af8e745e305/variables?environmentId=4d1956b5-0782-4e04-adb5-50873899b99b) · [Supabase Auth](https://supabase.com/dashboard/project/wyjwjqnosyangyrhttfn/auth/url-configuration) · [Operator instructions](OPERATIONS.md)

Never paste secrets into chat, a Git commit, public variables, screenshots or a browser settings panel. Preview builds without public configuration cannot perform production login.

The December recording-based frontend changes use existing public application settings. No new secret, SQL migration, market subscription, distribution approval or provider switch is required to deploy the interface. The ability to save an alert is separate from permission to run it against market data.

The editor, builder, backtests and manual simulations require no additional keys, secrets, hosting project, SQL changes or worker service. Workers are same-origin browser assets. No order gateway is configured. Keep the Exness distribution setting off without written permission.
