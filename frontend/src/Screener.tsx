import { priceDigits } from "./prices";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Save, Trash2 } from "lucide-react";
import {
  type Pref,
  type Quote,
  symbols,
  names,
  type ScreenRule,
} from "./domain";
import { StarButton } from "./Panels";

export type DailyMetrics = {
  day: number;
  session?: number;
  rsi?: number;
  atr?: number;
  vol?: number;
  macd?: number;
  sma?: number;
  trend?: number;
};
const columns: Record<string, string> = {
  price: "Bid",
  change: "Change",
  pct: "Change %",
  spread: "Spread",
  session: "Session %",
  atr: "ATR 14",
  vol: "Volatility %",
  rsi: "RSI 14",
  macd: "MACD 12/26",
  position: "Bid vs SMA 20 %",
  trend: "SMA 20 − 50",
  day: "Session start · UTC",
};
type Row = {
  symbol: string;
  state: string;
  digits: number;
  values: Record<string, number | undefined>;
};
const defaultFilter: ScreenRule = {
  title: "",
  field: "price",
  op: ">",
  value: "",
  state: "",
  list: "",
  columns: Object.keys(columns),
  sort: "symbol",
  desc: false,
};
const delta = ["change", "pct", "session", "position", "trend", "macd"];
function format(row: Row, k: string) {
  const x = row.values[k];
  if (x == null || !Number.isFinite(x)) return "—";
  if (k === "day") return new Date(x * 1000).toISOString().slice(0, 10);
  const value = x.toFixed(
    ["pct", "session", "rsi", "vol", "position"].includes(k) ? 2 : row.digits,
  );
  return (x > 0 && delta.includes(k) ? "+" : "") + value;
}
export function Screener({
  p,
  set,
  quotes,
  daily,
  previous,
  state,
  choose,
}: {
  p: Pref;
  set: (patch: Partial<Pref>) => void;
  quotes: Record<string, Quote>;
  daily: Record<string, DailyMetrics>;
  previous: Record<string, number>;
  state: (s: string) => string;
  choose: (s: string) => void;
}) {
  const [text, find] = useState(""),
    [filter, change] = useState(defaultFilter);
  const patch = (d: Partial<ScreenRule>) => change({ ...filter, ...d });
  const favorites = filter.list === "star";
  const eligible = favorites
    ? p.stars
    : filter.list
      ? (p.lists.find((l) => l.id === filter.list)?.items ?? [])
      : symbols;
  const rows: Row[] = symbols.map((symbol) => {
    const status = state(symbol);
    const quote = status === "Live" ? quotes[symbol] : undefined;
    const price = quote?.price,
      last = previous[symbol],
      day = daily[symbol];
    const move = price != null && last > 0 ? price - last : undefined;
    return {
      symbol,
      state: status,
      digits: priceDigits(symbol),
      values: {
        ...day,
        price,
        change: move,
        pct: move == null ? undefined : (100 * move) / last,
        spread: quote?.ask != null ? quote.ask - quote.price : undefined,
        position:
          price != null && day?.sma && day.sma > 0
            ? (price / day.sma - 1) * 100
            : undefined,
      },
    };
  });
  const results = rows
    .filter((row) => {
      if (
        !eligible.includes(row.symbol) ||
        !(row.symbol + " " + names[symbols.indexOf(row.symbol)])
          .toLowerCase()
          .includes(text.trim().toLowerCase()) ||
        (filter.state && row.state !== filter.state)
      )
        return false;
      if (!filter.value) return true;
      const x = row.values[filter.field],
        n = Number(filter.value);
      if (x == null || !Number.isFinite(x) || !Number.isFinite(n)) return false;
      return filter.op === ">"
        ? x > n
        : filter.op === "<"
          ? x < n
          : filter.op === "≥"
            ? x >= n
            : x <= n;
    })
    .sort((a, b) => {
      const k = filter.sort;
      const av = k === "symbol" || k === "state" ? a[k] : a.values[k],
        bv = k === "symbol" || k === "state" ? b[k] : b.values[k];
      if (av == null || bv == null)
        return Number(av == null) - Number(bv == null);
      return (
        (filter.desc ? -1 : 1) *
        (typeof av === "string"
          ? av.localeCompare(String(bv))
          : av - Number(bv))
      );
    });
  function reorder(k: string, shift: number) {
    const next = [...filter.columns],
      i = next.indexOf(k);
    next.splice(i, 1);
    next.splice(i + shift, 0, k);
    patch({ columns: next });
  }
  return (
    <section className="screener">
      <div className="scope">
        Supported instruments · {results.length} of {symbols.length}
      </div>
      <div className="screenFilters">
        <input
          type="search"
          placeholder={`Search ${symbols.length} instruments`}
          value={text}
          onChange={(e) => find(e.target.value)}
        />
        <select
          aria-label="Screen watchlist"
          value={filter.list}
          onChange={(e) => patch({ list: e.target.value })}
        >
          <option value="">All instruments</option>
          <option value="star">Favourites</option>
          {p.lists.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Market status"
          value={filter.state}
          onChange={(e) => patch({ state: e.target.value })}
        >
          <option value="">All states</option>
          {[
            ...new Set(
              [...rows.map((x) => x.state), filter.state].filter(Boolean),
            ),
          ].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          aria-label="Screen metric"
          value={filter.field}
          onChange={(e) => patch({ field: e.target.value })}
        >
          {Object.entries(columns)
            .filter(([k]) => k !== "day")
            .map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
        </select>
        <select
          aria-label="Comparison"
          value={filter.op}
          onChange={(e) => patch({ op: e.target.value })}
        >
          {[">", "<", "≥", "≤"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <input
          type="number"
          step="any"
          aria-label="Threshold"
          value={filter.value}
          placeholder="Any value"
          onChange={(e) => patch({ value: e.target.value })}
        />
        <button
          onClick={() => {
            change(defaultFilter);
            find("");
          }}
        >
          Reset
        </button>
      </div>
      <div className="screenFilters">
        <select
          aria-label="Screener presets"
          value={filter.title}
          onChange={(e) => {
            const next = p.screens.find((x) => x.title === e.target.value);
            change(
              next &&
                (!next.list ||
                  next.list === "star" ||
                  p.lists.some((l) => l.id === next.list))
                ? next
                : { ...(next ?? defaultFilter), list: "" },
            );
            find("");
          }}
        >
          <option value="">Custom screen</option>
          {p.screens.map((f) => (
            <option key={f.title}>{f.title}</option>
          ))}
        </select>
        <button
          title="Save screen"
          disabled={p.screens.length >= 40 && !filter.title}
          onClick={() => {
            const title = prompt("Screen name", filter.title)
              ?.trim()
              .slice(0, 40);
            if (
              !title ||
              (p.screens.length >= 40 &&
                !p.screens.some((s) => s.title === title))
            )
              return;
            if (
              p.screens.some((f) => f.title === title) &&
              !confirm("Replace " + title + "?")
            )
              return;
            const item = { ...filter, title };
            set({
              screens: [...p.screens.filter((f) => f.title !== title), item],
            });
            change(item);
          }}
        >
          <Save /> Save screen
        </button>
        {filter.title && (
          <button
            title="Delete screen"
            onClick={() => {
              if (confirm("Delete " + filter.title + "?")) {
                set({
                  screens: p.screens.filter((f) => f.title !== filter.title),
                });
                change(defaultFilter);
              }
            }}
          >
            <Trash2 />
          </button>
        )}
      </div>
      <details>
        <summary>Columns and order</summary>
        <div className="screenColumns">
          {[
            ...filter.columns,
            ...Object.keys(columns).filter((k) => !filter.columns.includes(k)),
          ].map((k) => (
            <div className="treeRow" key={k}>
              <label>
                <input
                  type="checkbox"
                  checked={filter.columns.includes(k)}
                  onChange={(e) =>
                    patch({
                      columns: e.target.checked
                        ? [...filter.columns, k]
                        : filter.columns.filter((x) => x !== k),
                      ...(filter.sort === k
                        ? { sort: "symbol", desc: false }
                        : {}),
                    })
                  }
                />
                {columns[k]}
              </label>
              {filter.columns.includes(k) && (
                <>
                  <button
                    title={"Move left " + columns[k]}
                    disabled={k === filter.columns[0]}
                    onClick={() => reorder(k, -1)}
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    title={"Move right " + columns[k]}
                    disabled={k === filter.columns.at(-1)}
                    onClick={() => reorder(k, 1)}
                  >
                    <ChevronRight />
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      </details>
      <div className="screenTable">
        <table>
          <thead>
            <tr>
              {["symbol", "state", ...filter.columns].map((k) => (
                <th key={k}>
                  <button
                    onClick={() =>
                      patch({
                        sort: k,
                        desc: filter.sort === k && !filter.desc,
                      })
                    }
                  >
                    {columns[k] || (k === "symbol" ? "Symbol" : "Status")}
                    {filter.sort === k ? (filter.desc ? " ↓" : " ↑") : ""}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {results.map((r) => (
              <tr key={r.symbol}>
                <td>
                  <StarButton
                    items={p.stars}
                    value={r.symbol}
                    change={(stars) => set({ stars })}
                  />
                  <button onClick={() => choose(r.symbol)}>{r.symbol}</button>
                </td>
                <td>{r.state}</td>
                {filter.columns.map((k) => (
                  <td key={k}>{format(r, k)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!results.length && (
          <p>
            No matching instruments. Missing data is excluded from threshold
            filters.
          </p>
        )}
      </div>
      <p>
        Quotes update with the authorized stream. Change uses the prior daily
        close. Daily calculations use completed sessions ending at 5 PM New York
        time. Session % measures the change from open to close. Volatility
        uses 20 log returns annualized over 252 sessions. A dash means the
        value is unavailable.
      </p>
    </section>
  );
}
