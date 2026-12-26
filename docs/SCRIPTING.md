# Private scripts and simulations

Choose the code icon in the side or bottom rail, or open **Pine editor** from the desktop footer. Drag the divider or maximize the panel. **Syntax** lists available calls. The editor uses a compatible subset of Pine syntax implemented independently in Dominion X. It cannot run arbitrary public-library scripts.

## Compile a draft

Open **Pine editor**, select **Momentum streak** under Examples and click **Compile** or press Ctrl/Cmd+Shift+Enter. Compilation reads only the draft. It leaves saved programs, chart links and the last test unchanged. Click an error to select its line in the editor. For a wrapped statement, the compiler usually reports its opening line. The confirmation lists the title, plot count and strategy rules where applicable. Runtime checks such as tick volume availability still require chart data.

**Add to chart** compiles and runs the draft against completed bars and saves the script if successful. **Test script** sends strategy signals to the historical simulator. Each action compiles the current text so an earlier check can never execute a stale draft.

```text
//@version=6
indicator("Running high", overlay=true)
maxSeen(float prev, float next) =>
    na(prev) ? next : math.max(prev, next)
var float peak = na
peak := maxSeen(peak, high)
plot(peak, "High", color=color.new(color.gray, 25))
```

## Plot an indicator

Choose the envelope example, then **Add to chart** or Ctrl/Cmd+Enter. The button saves the source and attaches it to the active chart slot. **Save** or Ctrl/Cmd+S updates a private script. **Save copy** preserves the original. Change the quoted declaration to rename a script. Wait for the workspace to sync before signing out. Draft text can be lost on reload.

```text
//@version=6
indicator("MACD study", overlay=false)
fast = input.int(12, "Fast", minval=1)
[m, s, h] = ta.macd(close, fast, 26, 9)
plot(m, "MACD")
plot(s, "Signal", linewidth=1)
plot(h, "Difference")
hline(0, "Zero")
```

Select a chart to attach its own study. Each chart slot holds one private program with up to eight plots. The same script can be linked to multiple slots. Above the chart, the script label reopens the editor. The data window reports crosshair values. **Detach** keeps the script in your library. **Delete script** removes its links after confirmation. Standard studies continue to work independently. Script links follow slot numbers when a layout changes and are excluded from exported presets.

## Supported syntax

- The same independent grammar handles unversioned code and the supported subset of v5 and v6. Other version annotations produce a warning. There is no automatic porting. Declare indicator or strategy with a quoted title, optional short title and boolean overlay. Write one statement per logical line. Calls and tuples can span lines within parentheses or brackets. Inline comments and quoted strings are supported.
- Use float, int and bool declarations, var for persistence across completed bars, := for reassignment, compound updates, arithmetic, comparisons, and/or/not, ternaries and constant backward offsets. Nested if / else if / else blocks can reassign variables or issue simulated orders. Top-level for loops with constant integer bounds and optional positive by steps can update existing variables. Descending ranges are supported. Keep orders and plots outside loops.
- Define functions with => and up to 16 positional or named parameters. Use one expression or indented local declarations followed by a result. Each call has separate calculation state. Use input, input.int, input.float, input.source or input.bool defaults. Unused functions receive syntax checks and a warning. Type checks on arguments and results are limited to the implemented numeric and boolean subset.
- Source data includes open, high, low, close, time in milliseconds, bar_index, barstate.isfirst, barstate.isconfirmed, hl2, hlc3, hlcc4, ohlc4 and tick volume when available. Calculations use original completed bid candles even on synthetic views. State starts at the first loaded bar in the capped window. Loading earlier history or moving the window can change a persistent value.
- Available ta calls include sma, ema, wma, rma, atr, tr, rsi, roc, change, highest, lowest, stdev, variance, stoch, cum, barssince, valuewhen, cross, crossover and crossunder. Use three-output assignments for ta.bb and ta.macd. An underscore discards an output. Math calls include math.min, max, abs, sum, avg, pow, sqrt, round, floor, ceil, log, log10, exp and sign. Also available are na, nz and numeric and boolean casts.
- plot and hline produce lines with optional titles, supported color constants, color.new transparency, six- or eight-digit hex colours and widths from 1 to 4. Use overlay=true for the price pane and overlay=false for a separate pane.
- Lengths range from 1 to 500. ta.valuewhen supports occurrences 0–50. See [compiler limits](SECURITY.md). State calculations in conditional expressions evaluate on every bar. Guarded assignments and orders only take effect when their conditions match. EMA starts with the first finite sample. RMA uses a simple average seed. Standard deviation uses the population definition. Missing samples, warm-up, type coercions and conditional history may differ from other runtimes.
- Unsupported features include imports, arrays, recursion, while loops, dynamic iteration bounds, multi-timeframe request.security, tick-by-tick varip, chart objects and most broker-emulator options. This is a private, independent implementation with no TradingView runtime or PineTS dependency.

## Build and test a strategy

1. In **Strategy Builder**, name the strategy and choose long or short. Configure up to five entry conditions and five exits. Choose **All** or **Any** separately. Use **Open in editor** to inspect or **Test strategy** to run. The editor holds the generated text in either case.
2. To keep the rule set, return to the editor and save the generated script. **Restore rules** in the builder retrieves a saved unmodified rule set. Editing the text creates a code-only version. Save a copy before changing it if you need the original.
3. In **Strategy Tester**, select the initial balance, quantity in underlying units, fixed fee per fill, spread, adverse slippage in price units, optional stop and target percentages and UTC dates. Zero disables a protective exit. Run again after changing inputs or history. Inspect equity, drawdown, charges, closed trades, open exposure and the chronological fill table.

```text
//@version=6
strategy("Cross", overlay=true)
a = ta.ema(close, 9)
b = ta.ema(close, 21)
plot(a, "Fast")
plot(b, "Slow")
if ta.crossover(a, b)
    strategy.entry("L", strategy.long)
if ta.crossunder(a, b)
    strategy.close("L")
```

### Execution model

The tester uses at most the latest 5,000 completed bars loaded on the active instrument and interval. Scroll left for history first. Replay restricts the input to the revealed prefix. Prior loaded bars may warm indicators before the selected date. Orders start on the first eligible signal and fill at the next in-range open. Dates use UTC bar opening times and include the last date. A signal on the last bar has no fill.

One position is allowed. Instructions run in source order. Matching identifiers close the position. Same-direction entries do not pyramid. Opposite entries close and reverse. Buys pay the assumed spread above bid. Slippage reduces proceeds or increases cost on each fill. Fees apply to both sides. Stops and targets use percentages of the filled entry. Gaps fill at the open and ambiguous bars use the stop first. Close-of-bar equity includes floating gains or losses and paid fees. Drawdown is the largest fall from a prior equity peak including starting capital. A final open position is marked at the last exit-side close. Closed net includes only completed trades.

Results are in the symbol's quote currency. There is no margin enforcement in this tester, conversion, variable historical spread reconstruction, swap, depth or tick-path simulation. These results describe a hypothetical strategy. No signal can send paper or broker orders.

## Manual paper trading

Select **Paper trading**. Each instrument has a separate virtual 10,000 balance in its quote currency and a one-times entry limit. Choose units and confirm a simulated buy at ask or sell at bid. A missing or stale quote blocks market fills. Close some or all units with **Close units**. The position, cash and latest 100 closes sync to the private workspace. No fees, leverage, financing or slippage apply here. Reset affects only the indicated simulated account after confirmation.

During replay a separate temporary balance uses the last revealed completed candle close and your explicit assumed spread. Rewinding or exiting clears this account. Pending orders, linked protective orders, broker lots, margin conversion, real-money routing and automated execution are unavailable.
