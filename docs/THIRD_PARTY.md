# Third-party components

Direct dependencies are listed below. Keep the complete license text and notices from installed distributions with any redistributed builds. The frontend lockfile records exact transitive versions and integrity data. The backend pins its direct dependencies.

| Package | Version | License |
| --- | --- | --- |
| @codemirror/autocomplete | 6.20.4 | MIT |
| @codemirror/commands | 6.11.2 | MIT |
| @codemirror/language | 6.13.1 | MIT |
| @codemirror/state | 6.7.6 | MIT |
| @codemirror/view | 6.44.4 | MIT |
| @lezer/highlight | 1.2.5 | MIT |
| acorn | 8.19.2 | MIT |
| @fontsource-variable/inter | 5.3.2 | OFL-1.1 |
| @fontsource/ibm-plex-mono | 5.3.2 | OFL-1.1 |
| @supabase/supabase-js | 2.121.0 | MIT |
| lightweight-charts | 5.4.0 | Apache-2.0 |
| lucide-react | 1.95.0 | ISC |
| next | 16.5.3 | MIT |
| react | 19.3.1 | MIT |
| react-dom | 19.3.1 | MIT |
| fastapi | 0.141.1 | MIT |
| httpx | 0.28.1 | BSD-3-Clause |
| uvicorn | 0.52.1 | BSD-3-Clause |
| cryptography | 50.0.0 | Apache-2.0 OR BSD-3-Clause |
| websocket-client | 1.9.0 | Apache-2.0 |
| websockets | 16.0 | BSD-3-Clause |

## Frontend production dependency metadata

Package entries grouped by declared license in package-lock.json, including optional platform distributions.

- MIT — 56
- OFL-1.1 — 2
- Apache-2.0 — 20
- LGPL-3.0-or-later — 10
- Apache-2.0 AND LGPL-3.0-or-later AND MIT — 1
- Apache-2.0 AND LGPL-3.0-or-later — 3
- CC-BY-4.0 — 1
- ISC — 3
- BSD-3-Clause — 1
- 0BSD — 1

TradingView Lightweight Charts™ v5.4.0. Copyright (c) 2026 TradingView, Inc. Apache License 2.0. [TradingView](https://www.tradingview.com/).

The Exness transport uses the owner-supplied ICT Dominions Lab v1.4. Market and editorial feeds require separate permission.

## Open-source selection · 23 December 2026

The evaluated permissions apply to software. Data, trademarks, scripts copied from other authors, and private vendor components require separate rights. [Apache 2.0 section 1](https://www.apache.org/licenses/LICENSE-2.0) expressly includes individuals. The MIT grants used here apply to any person obtaining a copy. Neither requires company registration. No purchase, change to repository visibility or reassignment of project ownership is part of this release.

| Project | License reviewed | Decision |
| --- | --- | --- |
| [TradingView Lightweight Charts](https://github.com/tradingview/lightweight-charts#attribution) | Apache 2.0 plus notice and link | Keep the existing 5.4.0 engine, series, panes and Canvas tool layer. The built-in attribution stays visible and linked. Settings links to the component notices. |
| [LuxAlgo Vela](https://github.com/LuxAlgo/Vela#license-and-attribution) | Apache 2.0 core with visible attribution. [Pro](https://vela.dev/) has separate terms. | Its extensible rendering is promising. Changing engines requires revalidating anchors, hit testing, pan, export, overlays and synchronization. No Pro entitlement assumed. |
| [KLineChart core](https://github.com/klinecharts/KLineChart/blob/main/LICENSE) | Apache 2.0 | Another candidate for built-in overlays and technical indicators. A second renderer would duplicate current data and gesture paths. No KLineChart package bundled. |
| [PineTS](https://github.com/LuxAlgo/PineTS#license) and Vela PineTS adapter | AGPL 3.0 or a separate commercial license for PineTS. See author guidance on network applications. | No code bundled. Hosted member access raises source disclosure obligations. Keep the private repository private. A commercial agreement or releasing project source would require a separate decision. |
| [CodeMirror](https://github.com/codemirror/view/blob/main/LICENSE), [Lezer](https://github.com/lezer-parser/highlight), [Acorn](https://github.com/acornjs/acorn/blob/master/acorn/LICENSE) | MIT | Use the maintained editor, selection, completion, undo, highlighting and expression parser. The numeric evaluator and simulator are local code. No JavaScript execution bridge. |
| [Advanced Charts](https://www.tradingview.com/advanced-charts/) | Separate proprietary agreement | No entitlement assumed. No vendor widget or private API. |

Run `npm test` in frontend after a clean install. The [notice check](../frontend/scripts/notices.mjs) checks the entire new editor/parser dependency closure against the lock and verifies the committed [component notices](../frontend/public/component-licenses.txt) for 36 packages including all direct frontend runtime dependencies. Refresh only after reviewing changes with `node scripts/notices.mjs --write`. The two existing MIT packages client-only and fancy-canvas ship license identifiers without a standalone license file. The notice uses their published metadata and standard MIT permission terms. Keep checking for upstream author notices.

The table above inventories the lock including build tools and alternate platforms. Existing Sharp/libvips binaries and caniuse-lite data have additional requirements if redistributing build environments or binaries. Preserve original notices, check linking and source obligations for any such distribution and review third-party assets separately. Backend direct package licenses were checked against installed metadata. This inventory is scoped to the checked versions and does not certify all possible packaging or distribution models.
