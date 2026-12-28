import { priceText } from "../prices";
import { useState } from "react";
import { stamp, type Quote, type Bar } from "../domain";
import {
  initialPaper,
  paperOrder,
  type Settings,
  type Fill,
  type Report,
  type Paper,
  type Side,
} from "./simulation";
const format = (n: number, d = 2) =>
  n.toLocaleString("en-US", {
    maximumFractionDigits: d,
    minimumFractionDigits: Math.min(2, d),
  });
function Blotter({ fills, symbol }: { fills: Fill[]; symbol: string }) {
  const [page, set] = useState(0),
    index = Math.max(0, Math.min(page, Math.ceil(fills.length / 50) - 1));
  if (!fills.length) return <p>No completed trades.</p>;
  return (
    <>
      <div className="tradeTable">
        <table>
          <thead>
            <tr>
              {[
                "Entry · UTC",
                "Exit · UTC",
                "Direction",
                "Units",
                "Entry",
                "Exit",
                "Net",
                "Reason",
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {fills.slice(index * 50, index * 50 + 50).map((f, i) => (
              <tr key={i}>
                <td>{stamp(f.opened, "UTC", true)}</td>
                <td>{stamp(f.closed, "UTC", true)}</td>
                <td>{f.side > 0 ? "Long" : "Short"}</td>
                <td>{f.units}</td>
                <td>{priceText(symbol, f.entry)}</td>
                <td>{priceText(symbol, f.exit)}</td>
                <td>
                  {f.net > 0 ? "+" : ""}
                  {format(f.net)}
                </td>
                <td>{f.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {fills.length > 50 && (
        <div className="labActions">
          <button disabled={index === 0} onClick={() => set(index - 1)}>
            Previous
          </button>
          {index + 1} / {Math.ceil(fills.length / 50)}
          <button
            disabled={(index + 1) * 50 >= fills.length}
            onClick={() => set(index + 1)}
          >
            Next
          </button>
        </div>
      )}
    </>
  );
}
export function Tester({
  symbol,
  report,
  settings,
  change,
  run,
  busy,
  currency,
}: {
  symbol: string;
  report?: Report;
  settings: Settings;
  change: (v: Settings) => void;
  run: () => void;
  busy: boolean;
  currency: string;
}) {
  const curve = report?.equity ?? [],
    lo = Math.min(...curve),
    hi = Math.max(...curve);
  const names: Record<keyof Settings, string> = {
    capital: "Initial balance",
    units: "Units",
    commission: "Fee per fill",
    slippage: "Slippage · price",
    spread: "Spread · price",
    stop: "Stop %",
    target: "Target %",
    from: "From · UTC",
    to: "Through · UTC",
  };
  return (
    <div className="tester">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run();
        }}
      >
        {(Object.keys(names) as (keyof Settings)[]).map((key) => {
          const v = settings[key];
          return (
            <label key={key}>
              {names[key]}
              {typeof v === "string" ? (
                <input
                  type="date"
                  value={v}
                  onChange={(e) =>
                    change({ ...settings, [key]: e.target.value })
                  }
                />
              ) : (
                <input
                  type="number"
                  required
                  step="any"
                  min={0}
                  value={
                    Number.isFinite(v)
                      ? key === "spread" || key === "slippage"
                        ? priceText(symbol, v)
                        : v
                      : ""
                  }
                  onBlur={(e) => {
                    if (
                      Number.isFinite(v) &&
                      (key === "spread" || key === "slippage")
                    )
                      e.currentTarget.value = priceText(symbol, v);
                  }}
                  onChange={(e) =>
                    change({ ...settings, [key]: e.target.valueAsNumber })
                  }
                />
              )}
            </label>
          );
        })}
        <button disabled={busy} className="primary">
          Run backtest
        </button>
      </form>
      <div className="report">
        {report ? (
          <>
            <div className="labActions">
              <b>{report.bars} completed bars</b>{" "}
              {stamp(report.first, "UTC", true)} –{" "}
              {stamp(report.last, "UTC", true)} UTC · {currency}
            </div>
            <div className="metrics">
              {[
                ["Final equity", format(curve.at(-1)!)],
                ["Realized net", format(report.net)],
                ["Max drawdown", format(report.drawdown) + "%"],
                ["Closed trades", report.fills.length],
                [
                  "Profitable",
                  report.fills.length
                    ? ((report.wins / report.fills.length) * 100).toFixed(1) +
                      "%"
                    : "—",
                ],
                ["Total fees", format(report.fees)],
              ].map(([label, value]) => (
                <div key={label}>
                  {label}
                  <b>{value}</b>
                </div>
              ))}
            </div>
            <svg
              role="img"
              aria-label="Simulated strategy equity by candle"
              className="curve"
              viewBox="0 0 800 88"
              preserveAspectRatio="none"
            >
              <polyline
                vectorEffect="non-scaling-stroke"
                points={curve
                  .map(
                    (v, i) =>
                      (800 * i) / (curve.length - 1) +
                      "," +
                      (hi === lo ? 44 : 82 - (76 * (v - lo)) / (hi - lo)),
                  )
                  .join(" ")}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              />
            </svg>
            {report.open && (
              <p>
                Open {report.open.side > 0 ? "long" : "short"} ·{" "}
                {report.open.units} units at{" "}
                {priceText(symbol, report.open.entry)} · Floating{" "}
                {format(report.unrealized)} {currency}
              </p>
            )}
            <Blotter symbol={symbol} fills={report.fills} />
          </>
        ) : (
          <p>
            Use a strategy script or generate one in Strategy Builder. Run a
            test on up to 5,000 loaded, completed candles.
          </p>
        )}
        <p>
          Simulation in {currency} · Fixed units, one position, no margin
          checks. Orders fill at the next open. Bid candles plus fixed spread
          for buys, adverse slippage both ways. A zero exit disables it. Gaps
          fill at the open. The stop takes priority if both exits touch inside a
          bar. Open positions are marked at the last close.
        </p>
      </div>
    </div>
  );
}
export function PaperPanel({
  symbol,
  account,
  save,
  bar,
  quote,
  live,
  replay,
}: {
  symbol: string;
  account: Paper;
  save: (p: Paper) => void;
  bar?: Bar;
  quote?: Quote;
  live: boolean;
  replay: boolean;
}) {
  const [units, size] = useState(1),
    [spread, setSpread] = useState(0),
    [error, warn] = useState("");
  const p = account.open,
    currency = symbol.slice(-3);
  const market = replay
    ? bar && spread >= 0
      ? { bid: bar.close, ask: bar.close + spread, time: bar.time }
      : undefined
    : live && quote && quote.ask != null && quote.ask >= quote.price
      ? { bid: quote.price, ask: quote.ask, time: quote.stamp / 1000 }
      : undefined;
  const floating =
    market && p
      ? ((p.side > 0 ? market.bid : market.ask) - p.entry) * p.units * p.side
      : p
        ? undefined
        : 0;
  function transact(side: Side | 0) {
    if (!market) return;
    try {
      const next = paperOrder(account, market, side, units);
      if (
        !confirm(
          "Simulate " +
            (side === 1 ? "buy" : side === -1 ? "sell" : "close") +
            " · " +
            units +
            " " +
            symbol +
            " at " +
            priceText(
              symbol,
              side > 0 || (!side && p?.side === -1) ? market.ask : market.bid,
            ) +
            "?",
        )
      )
        return;
      if (!replay && Date.now() / 1000 - market.time > 20)
        throw Error("Quote expired. Request a new simulated fill.");
      save(next);
      warn("");
    } catch (e) {
      warn((e as Error).message);
    }
  }
  return (
    <div className="paperDesk">
      <div className="labActions">
        <b>
          {symbol} · Simulated {replay ? "replay account" : "paper account"}
        </b>
        <div className="spacer" />
        <button
          onClick={() => {
            if (
              confirm(
                "Reset this simulated balance, open position and fill history?",
              )
            ) {
              save(initialPaper());
              warn("");
            }
          }}
        >
          Reset account
        </button>
      </div>
      <div className="metrics">
        <div>
          Balance · {currency}
          <b>{format(account.cash)}</b>
        </div>
        <div>
          Equity
          <b>
            {floating === undefined ? "—" : format(account.cash + floating)}
          </b>
        </div>
        <div>
          Floating P&amp;L
          <b>{floating === undefined ? "—" : format(floating)}</b>
        </div>
        <div>
          Open position
          <b>
            {p
              ? (p.side > 0 ? "Long " : "Short ") +
                p.units +
                " @ " +
                priceText(symbol, p.entry)
              : "Flat"}
          </b>
        </div>
      </div>
      <div className="labActions">
        {replay && (
          <label>
            Spread{" "}
            <input
              type="number"
              step="any"
              min={0}
              value={Number.isFinite(spread) ? priceText(symbol, spread) : ""}
              onBlur={(e) => {
                if (Number.isFinite(spread))
                  e.currentTarget.value = priceText(symbol, spread);
              }}
              onChange={(e) => setSpread(e.target.valueAsNumber)}
            />
          </label>
        )}
        <label>
          Order units{" "}
          <input
            type="number"
            step="any"
            min={0}
            value={Number.isFinite(units) ? units : ""}
            onChange={(e) => size(e.target.valueAsNumber)}
          />
        </label>
        {p ? (
          <>
            <button disabled={!market} onClick={() => transact(0)}>
              Close units
            </button>
            <button onClick={() => size(p.units)}>Use full size</button>
          </>
        ) : (
          <>
            <button disabled={!market} onClick={() => transact(-1)}>
              Sell {market && priceText(symbol, market.bid)}
            </button>
            <button
              className="primary"
              disabled={!market}
              onClick={() => transact(1)}
            >
              Buy {market && priceText(symbol, market.ask)}
            </button>
          </>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {!market && (
        <p>
          {replay
            ? "Select a completed replay bar and valid spread."
            : "Simulated orders require fresh Exness bid and ask prices."}
        </p>
      )}
      <p>
        One 1× balance per instrument, in {currency}. No fees or slippage.{" "}
        {replay
          ? "Replay uses the selected bar’s close and your spread. Rewinding resets this isolated account."
          : "Market fills use the displayed bid and ask. The last 100 closes sync privately."}
      </p>
      <Blotter symbol={symbol} fills={account.fills} />
    </div>
  );
}
