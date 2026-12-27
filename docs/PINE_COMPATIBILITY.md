# Pine compatibility matrix · 27 December 2026

Dominion X reads saved or pasted source directly. This release is a **subset** for private studies and historical simulations. A successful compile validates supported operations. It cannot certify equivalence to TradingView. See [user guide](SCRIPTING.md), [source and license review](PINE_RESEARCH.md), [security limits](SECURITY.md) and [test results](TEST_RESULTS.md).

**Implemented** means the narrow behavior in the row has deterministic tests. **Partial** means important restrictions or semantic differences remain. **Unsupported** means there is no implementation for this feature. **Unverified** means no trustworthy end-to-end comparison is available. Unlisted calls are outside the contract. Diagnostics for code in unused functions are limited.

## Language

| Capability | Status | Scope and restrictions |
| --- | --- | --- |
| v1, v2 | Partial | Accept version comments and selected legacy spellings with warning. Modern time series behavior only. No legacy self-referencing declarations or old security rules. |
| v3, v4 | Partial | Basic study and selected unqualified TA and math aliases. Tested v4 HMA. No complete historical migration or legacy compiler. |
| v5 | Partial | Typed user functions, basic declarations, named arguments, eager logical operators, named when for simulated orders. No complete qualifier or missing-boolean model. |
| v6 | Partial | Explicit boolean conditions, lazy logical and ternary reads, strict selected operations, false for missing boolean history, negative array indexes. Reject when on orders. No dynamic requests or arbitrary loop bounds. |
| Source boundaries | Implemented | One version directive, comments, strings, hexadecimal colors, balanced continuation inside calls and brackets, indentation and line diagnostics. Reject version numbers outside 1–6. |
| Lexer, AST and compiler | Partial | Pine statement reader and expression tokens, Acorn expression trees, static binding, mode and argument checks, constant folding and typed numeric instructions. No general Pine AST interchange, formal type lattice or v1–v6 grammar completeness. |
| Data and series | Implemented | Loaded OHLC, tick volume when supplied, hl2, hlc3, hlcc4, ohlc4, time in ms, bar_index, last_bar_index and constant nonnegative history. No future lookup. |
| Scalar types and inputs | Partial | Numeric and boolean values, int, float, bool, na, nz, comparisons, arithmetic, typed declarations and input defaults including source. Limited string literals for selected APIs. Input dialog, string series, complete overload/type checking and const/simple/series enforcement absent. |
| Variables and branches | Partial | Global assignments, :=, compound updates, if / else if / else, ternary and basic history of mutable series. Inactive branches skip guarded operations. History sampled inside a branch can differ from Pine's call-local history. |
| Functions and loops | Partial | Typed or untyped parameters, expression bodies or local declarations with a final expression. Bounded top-level for with constant steps and ascending or descending endpoints. No recursion, methods, while, break, continue, for-in, switch or general block return values. |
| Arrays | Partial | Numeric new, new_float, new_int, from. Index, set, size, push, pop, shift, unshift, first, last, clear, sum, min, max, avg. Mutations are statements. |
| Matrices and maps | Partial | Fixed numeric grids with get, set, rows, columns and reductions. Numeric maps with integer or literal string keys, put, get, contains, size, remove and clear. No algebra package or nested references. |
| Custom types | Partial | Scalar records with typed fields, constructor, persistent instances and field updates. No reference alias semantics, inheritance, exported types or user-defined methods. |
| Private libraries | Partial | Up to four versioned local imports. Each v5/v6 library exposes 1–16 typed scalar expressions with restricted operators and math. Types checked at use. No remote resolution, transitive imports, global state or access to indicators from the library. |
| Public, protected or invite-only scripts without source | Unsupported | No remote compiler, scraping, extraction or private TradingView service. |

## Execution and data

| Capability | Status | Scope and restrictions |
| --- | --- | --- |
| Historical and replay execution | Implemented | Recompute in source order over at most 5,000 loaded bars. Replay uses revealed prefix. Prior loaded data and window shifts affect warm-up and persistent values. |
| var, varip, rollback | Partial | Rebuild the committed prefix and evaluate the active bar. Scalar varip carries previous successful observed state. Ignore repeated timestamps for counting advances. Confirmation replays the final sample once. No intrabar state after reload or chart replacement. No varip objects. |
| barstate | Partial | isfirst, islast, isnew, ishistory, isrealtime, isconfirmed and islastconfirmedhistory. Derived from the loaded window, received timestamps and clock boundaries. Closed sessions, missing updates, delayed closes and historical corrections may differ. |
| Repainting | Partial | Attached indicators show Developing when a fresh snapshot is in progress. Current values may change. Confirmed-only inspection does not reconstruct prior tick paths. Backfilled bars and feed corrections can change past outputs. |
| request.security | Partial | Four calls per script. Configured Exness symbols and equal or higher configured frames, explicit names, chart context or empty string. Supports OHLC, tick volume, hl2, hlc3, ohlc4, SMA or EMA with constant length and optional trailing history offset. Align by close time with gaps_on/off. Only confirmed values, even in live mode. |
| Request restrictions | Unsupported | No lookahead_on, developing secondary series, lower timeframes, tuples, arbitrary expression trees, ticker modifiers, dynamic contexts, nested requests, outside providers, dividends, economic or fundamental data. |
| Live Exness equivalence | Unverified | Browser tests use isolated authenticated history and WebSocket fixtures. No production member session or raw exchange tick comparison. Secondary history is bounded by the existing endpoint. Missing overlapping history can yield na. |
| Full realtime parity | Unverified | The app coalesces updates. Running the same code on a different feed or using different sessions, timestamps, timeframes, startup history or aggregation can change results. Reload cannot recover unrecorded ticks. |

## Built-ins, visuals and tools

| Capability | Status | Scope and restrictions |
| --- | --- | --- |
| ta | Partial | sma, ema, wma, rma, hma, vwma, linreg, atr, tr, rsi, roc, mom, change, range, dev, rising, falling, highest, lowest, stdev, variance, stoch, cum, barssince, valuewhen, cross, crossover, crossunder. Three-result bb and macd. Selected signatures only. No full missing-sample or session parity. |
| math | Partial | pi, e, min, max, abs, sum, avg, pow, sqrt, round, floor, ceil, log, log10, exp, sign, sin, cos, tan, asin, acos, atan, toradians and todegrees. Host double precision. |
| input, color, str | Partial | Defaults for int, float, bool and source. Named colors, hex and color.new transparency. Literal titles and drawing text or one-argument str.tostring for numeric marks. Typed const declarations support scalar, string and color constants. Input group names appear in diagnostics. Conditional choices can change plot and fill colors per bar. No general string API or editable input groups. |
| syminfo, timeframe, barmerge, position | Partial | ticker, tickerid and period inside request selectors, supported gaps and lookahead constants, four table corners. No general instrument metadata or time-zone namespace. |
| plot and hline | Partial | One script per slot, eight plots, overlay or separate pane, conditional colors and fixed line widths, solid horizontal levels, step line, linebr and display.none helper plots. Hidden values can drive fills and are excluded from the legend, Inspect and autoscaling. Both columns and histograms use chart bar spacing with a warning. |
| fill, line, box, label, table | Partial | Four fills between matching named types. Current or prior bar-index anchors. Most recent 100 marks combined. Four corner tables up to 8 by 8. No graphic IDs, setters, explicit deletion, future anchors, time anchors or exact style/geometry parity. Marker-only overlays are supported. Other indicators require a plot. |
| plotshape and plotchar | Partial | Eight global calls and the latest 500 markers total. Literal size, color, title, text and a single character. Above/below price bars, absolute values, top and bottom. A separate pane maps above/below to its edges. No shifting or dynamic styling. |
| alertcondition | Partial | Eight literal conditions/messages, in-app notification on an attached indicator's previously observed candle close. Only ticker and exchange placeholders. No historical delivery, alert(), background execution, webhooks or emails. |
| strategy | Partial | strategy.long, short, entry and close. One position, next eligible open, chronological reversals, configured costs and simple stop/target simulation. No per-order quantity, strategy.exit, dynamic account variables, tick fills, limit/stop engine, pyramiding, margin or automation. See simulator assumptions. |
| Other namespaces | Unsupported | Including chart APIs, session calculations, time functions, polylines, linefill objects, plotcandle, bgcolor, barcolor, log, runtime, ticker construction, financial requests and remaining undocumented-in-this-matrix functions. |
| Editor | Partial | CodeMirror syntax coloring, suggestions, source errors, keyboard actions, examples, private save, Inspect on last two completed bars and data window. No breakpoint debugger, variable watch or profiler. |
| Isolation | Implemented | Allowlisted instruction execution in a terminable worker. No eval or dynamic script imports. Fixed authenticated history route outside the worker, validated requests, finite resource budgets. See security documentation. |
| External assurance | Unverified | No independent security assessment or certified equivalence. Compare more real, redistributable scripts before broad compatibility claims. |

## What the numbers measure

The [compatibility suite](../frontend/tests/compatibility.test.ts) builds **435 distinct program variants**, with multiple assertions inside grouped tests. These are original generated cases from a small number of patterns, not hundreds of unrelated community studies. The 375 indicator variants cover 15 formulas, five source series and five lengths. They compare 36,000 points including warm-up against separate reference calculations and rerun prefixes. The 60 crossover strategies check both signal streams, first entry timing and prefix stability. This measures only the selected cases. It provides no estimate of what proportion of all scripts will run.

The [optional external comparison](../frontend/scripts/compare-hma.mjs) takes the unmodified [recorded HMA fixture](https://github.com/be-thomas/OpenPineScript/blob/3ce6cf3600dc76c4f024e208cf7fad29ad87a83e/conformance/common/golden/hma_floor_BTCUSDT.1D.json) from a separate local checkout. Run from frontend with `node --import tsx scripts/compare-hma.mjs /absolute/path/to/hma_floor_BTCUSDT.1D.json`. It uses the same 100 daily BTCUSDT bars for all six series. No third-party bars or outputs are bundled. The maintainers attribute the reference to TradingView. This is not an independently captured TradingView session.

Next comparisons should use authorized exports with matching instrument, provider, timestamp, chart type, initial history, timeframe, session calendar, precision and costs. Check each missing value and first finite bar separately, mutate future data, repeat after reload and compare closing timestamps. Report discrepancies per script and feature. Do not infer tick paths from OHLC or treat a successful compile as a numerical match.

### Additional local reference comparisons

Use a separate [PineTS data checkout](https://github.com/LuxAlgo/PineTS/tree/607c95113eab4b450cdd329929504fe5f670ff43/tests/namespaces/ta/data) at the pinned revision. From frontend run `node --import tsx scripts/compare-series.mjs /absolute/path/to/PineTS/tests/namespaces/ta/data`. The [runner](../frontend/scripts/compare-series.mjs) reads only two JSON fixtures and does not run third-party source. It creates individual studies for supported expressions. It does not claim that Dominion X can run the original, larger probe scripts. Data and reference values are attributed to the maintainers. This is an optional check outside CI and the live market path.

| Reference | Compared outputs | Absolute tolerance |
| --- | --- | --- |
| ta-coverage-btcusdt.json | Last 60 of 999 hourly bars, including 700 warm-up bars. ATR, TR in two forms, barssince, valuewhen, RMA, three MACD outputs and a date-anchored cumulative sum. | 0.000001 |
| na-window-btcusdt.json | Last 12 of 60 hourly bars, with three specified patterns of missing samples. 19 output series covering SMA, sum, WMA, variance, mean absolute deviation, VWMA and standard deviation. | 0.000001 except 0.0001 for variance to account for differences in floating-point accumulation. Missing outputs must match exactly. |

These tests found a discrepancy in sparse windows. The VM now keeps a bounded sample buffer per call site per execution. For tested sums and simple averages it counts eligible samples. A weighted moving average has no output on a missing bar and uses the previous finite sample at that position in subsequent windows. The engine never changes or fills missing market candles. Other functions and sparse conditional histories still need reference tests.

### Unmodified external source acceptance

To measure copy-and-paste limitations, the [offline smoke runner](../frontend/scripts/check-corpus.mjs) read local public source files from pinned [pine-transpiler](https://github.com/Opus-Aether-AI/pine-transpiler/tree/5f3b682936d2fc56d4f96e2a7da60f57c609ccc8/tests/corpus) and [OpenPineScript](https://github.com/be-thomas/OpenPineScript/tree/3ce6cf3600dc76c4f024e208cf7fad29ad87a83e) checkouts. To repeat from frontend, place the two checkouts under the same parent with those directory names. Use `node --max-old-space-size=512 --import tsx scripts/check-corpus.mjs /absolute/path/to/parent` in an isolated environment. Do not vendor, distribute or publish these fixtures. Only the Dominion X compiler reads them. No upstream test code or data provider is executed.

| Folder | Sources | Compiled | Ran without error |
| --- | ---: | ---: | ---: |
| Community | 190 | 84 | 84 |
| Other transpiler fixtures | 43 | 25 | 25 |
| v2 documentation examples | 26 | 3 | 3 |
| v3 documentation examples | 18 | 5 | 5 |
| v4 documentation examples | 148 | 24 | 24 |
| v5 documentation examples | 571 | 36 | 35 |
| v5 parity directory | 21 | 3 | 2 |
| v6 golden directory | 7 | 0 | 0 |
| **All selected folders** | **1,024** | **180** | **178** |

Files were selected by extension and script declaration and deduplicated within each folder. The unmodified files include partial examples, negative tests and programs beyond the safety limits. Some successes produce warnings. Runs used 256 deterministic test bars in a one-minute chart context with no external history or private libraries. The two runtime failures were an unavailable secondary history and an out-of-range collection access. Of 25 files explicitly marked v6, three community studies compiled and executed. None of the seven v6 golden harnesses compiled. Failures include oversized scripts, unhandled declaration and input options, dynamic strings and complex broker or drawing APIs. Short generated v6 cases and the editor examples exercise a smaller supported surface.

These are development samples, not a representative market survey. Compiling 180 files (17.6%) and running 178 (17.4%) quantifies acceptance on these folders only. No output match is implied for those 178 files. Keep these results separate from numerical comparisons and the generated regression suite.

## 28 December 2026 · Minute tuple drawing indicators

A bounded v6 drawing interpreter now handles a single global chart-symbol
`request.security_lower_tf` tuple for interval "1". This path executes a scalar
loop over recent confirmed minute history as a batch. It supports session time,
IANA and fixed GMT offsets, local calendar components, timestamps, input
defaults, typed drawing arrays, bounded loops, deletion and time-based boxes
and lines. These are exceptions to the general limitations above. It does not
provide arbitrary lower-timeframe expressions, per-chart-bar tuple histories,
mixed plots and tuple programs, overnight sessions or an input settings UI.

The editor reads up to 26 hours through the existing authenticated history route.
Seconds charts deliberately use the same confirmed one-minute source.
The first confirmed minute outside the session triggers drawing. Missing
partial ranges are rejected. A closed market or a day without session bars can
yield no drawings. On weekly and monthly charts a single day can be narrower
than one pixel. Check a shorter interval to inspect details.

Run the original study with npm test from frontend and run the Playwright
"Minute tuple" scenario against an isolated test build. The test suite checks
32 intervals, DST, local resets, missing data, drawing geometry, history paging
and canvas paints. Fixture checks do not establish live feed or TradingView parity.
