# Security and permission boundaries

- Supabase handles email confirmation, password recovery and sessions. Authorization uses the verified session, current approved profile and role. Workspace reads and writes are owner scoped. Administrators manage member status and allowed permissions. Neither the interface nor imported JSON can assign the administrator role.
- Railway uses bearer-authenticated history, an authenticated first WebSocket frame, periodic profile revalidation, exact origin checks, per-client limits and bounded queues. Keep the distribution switch off without written rights. Production monitoring logs only bounded stage names and canonical instrument names. Never log signed requests, authentication headers, account IDs, prices, private keys or upstream error bodies.
- Vercel holds the three public settings in ENVIRONMENT_VARIABLES.md. The nonce-based document CSP limits scripts, workers, connections and framing. HTTPS, no-sniff, no-referrer and restricted browser permissions apply. Supabase manages browser sessions. Never put private server credentials in the client, a template or the service worker.
- Templates are size limited, schema checked and treated as data. Watchlist import reconstructs an allowlisted list from a name and supported symbols. Imported names render as text. Files cannot install executable studies. Browser exports should be kept private. Existing explicit sharing can include drawing labels.
- The PWA cache contains only the offline page, mark, icons and manifest. Navigation uses the network first. There is no offline quote or account store in the service worker. Existing unsaved state can remain in memory until the tab closes.
- The alert worker uses a scoped secret. Third-party delivery and user-defined webhooks are absent. Before enabling a webhook add authenticated signing, egress controls against private destinations and redirects, quotas, timeout limits, replay protection and redacted audit events.

## Operator response

If unauthorized access is suspected, suspend the relevant account, disable affected processing or distribution as necessary, revoke upstream access, rotate the affected secrets at the provider and Railway, and verify rejected requests and fresh health after deployment. Preserve sanitized records. Check the database policies after each migration and rerun the security harness and dependency audits in the deployment guide. This review does not certify the absence of security defects.

## Direct price alerts and drawings

The quick menu and price tags reuse the authenticated member's alerts table and its owner and permission policies. Updates request the changed row ID, so a filtered-out update is an error. No alert entry points are exposed during replay. The client never calls the worker with a privileged key. Imported style details are limited to known scalar types, bounded indices and hexadecimal colours. The clipboard action requires a user click. The temporary ruler has no cloud record.

## User-authored expressions

Acorn parses expressions as syntax trees. An allowlisted compiler resolves numeric series and named calls into a finite sequence of operations. It rejects executable JavaScript, unlisted calls, dynamic property traversal, remote imports, recursion and unbounded loops. Only constant ranges are expanded at compile time. No dynamic code generation is used. A worker provides cancellation and a four-second deadline per computation phase after a separate 30-second startup allowance. The compiler and numeric runtime enforce the language boundary. The worker provides cancellation. No script text goes to a broker, third-party compiler or logging service.

Limits per run are 12,000 characters, 180 lines, 5,000 bars per series, 512 instructions, 2,048 expression visits, 128 cumulative for iterations, 12 nested calls or conditional levels, a 12 million rolling-window budget, eight plots and twenty order statements. Keep session tokens and upstream credentials outside worker messages. Users should never put secrets into source. Treat private scripts as user content under the existing owner-only workspace policies. The application saves up to twenty programs. Shared presets exclude scripts and paper records. Run the rejection suite and review any new grammar node before extending the compiler.

## Pine extensions · 27 December 2026

The worker cannot derive a URL or credentials from a script. The host resolves at most four declared requests through the existing authenticated history client, rechecking symbol and interval membership. It limits history waits to 26 seconds. Closed observations are filtered both before secondary delivery and at merge time. Scope the cache and intrabar journal to the running program. Terminate on deadline, detach or context change. Restrict libraries to existing private source rows and validate the pure export expression tree. Render text as text or Canvas glyphs.

Numeric collections allow 16 objects of 512 elements each with a separate 4 million unit work budget. Keep the eight-alert, four-fill, 100-drawing, 500-marker and four 8×8-table limits. These are per program. No user-configured network requests, dynamic JavaScript, account access or trading operations exist in the instruction set. This does not prove the absence of defects. Exercise the rejection cases and probe resource exhaustion after each extension.
