import { useRef, useState } from "react";
import { Bell, X } from "lucide-react";
import { Picker } from "./ChartControls";
import { stamp, type Bar } from "./domain";
import type { Rule, useRules } from "./Panels";

export type Book = ReturnType<typeof useRules>;
export function AlertLine({
  rule,
  selected,
  select,
  book,
  digits,
  price,
  repaint,
  notice,
}: {
  rule: Rule;
  selected: boolean;
  select: () => void;
  book: Book;
  digits: number;
  repaint: () => void;
  price: (y: number) => number | null;
  notice: (s: string) => void;
}) {
  const [remove, confirm] = useState(false),
    [drag, move] = useState<number | null>(null);
  const start = useRef(0);
  const at = (y: number) => price(y - start.current);
  const label =
    rule.symbol +
    " · " +
    rule.direction +
    " " +
    (drag ?? rule.level).toFixed(digits);
  return (
    <>
      <div
        className={"priceAlert" + (!rule.enabled ? " paused" : "")}
        data-level={rule.level}
        data-dragging={drag === null ? undefined : "yes"}
      >
        <button
          title="Select price alert"
          aria-label={"Select price alert " + label}
          className="alertHit"
          aria-pressed={selected}
          onClick={select}
        />
        {selected && (
          <div className="alertTag">
            <button
              title="Drag alert price"
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                start.current = e.currentTarget
                  .closest(".plot")!
                  .querySelector(".ink")!
                  .getBoundingClientRect().top;
              }}
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  const value = at(e.clientY);
                  if (value !== null && value > 0) {
                    move(value);
                    e.currentTarget.closest<HTMLElement>(
                      ".priceAlert",
                    )!.style.top = e.clientY - start.current + "px";
                  }
                }
              }}
              onPointerCancel={() => {
                move(null);
                repaint();
              }}
              onPointerUp={async (e) => {
                if (
                  !e.currentTarget.hasPointerCapture(e.pointerId) ||
                  drag === null
                )
                  return;
                const value = at(e.clientY);
                move(null);
                repaint();
                if (
                  value !== null &&
                  value > 0 &&
                  +value.toFixed(digits) !== rule.level
                ) {
                  if (
                    await book.change({
                      ...rule,
                      level: +value.toFixed(digits),
                    })
                  )
                    notice("Alert price updated");
                }
              }}
            >
              <Bell />
              {(drag ?? rule.level).toFixed(digits)}
              {rule.enabled ? "" : " · Paused"}
            </button>
            <button title="Remove price alert" onClick={() => confirm(true)}>
              <X />
            </button>
          </div>
        )}
      </div>
      {remove && (
        <Picker title="Delete this alert?" close={() => confirm(false)}>
          <p className="deletePrompt">{label}</p>
          <div className="prefFoot">
            <div className="spacer" />
            <button onClick={() => confirm(false)}>Cancel</button>
            <button
              className="primary"
              onClick={async () => {
                if (await book.change(rule, true)) notice("Alert deleted");
              }}
            >
              Delete
            </button>
          </div>
        </Picker>
      )}
    </>
  );
}
export function BarTable({
  bars,
  zone,
  digits,
  close,
  symbol,
}: {
  bars: Bar[];
  zone: string;
  digits: number;
  close: () => void;
  symbol: string;
}) {
  const [page, goto] = useState(0),
    rows = bars
      .slice(
        Math.max(0, bars.length - 100 * (page + 1)),
        Math.max(0, bars.length - 100 * page),
      )
      .reverse();
  return (
    <Picker title={symbol + " · Table view"} close={close}>
      <div className="tableScroll">
        <table>
          <thead>
            <tr>
              {["Time · " + zone, "Open", "High", "Low", "Close", "Ticks"].map(
                (v) => (
                  <th key={v}>{v}</th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.time}>
                <td>{stamp(b.time, zone, true)}</td>
                {[b.open, b.high, b.low, b.close].map((v, i) => (
                  <td key={i}>{v.toFixed(digits)}</td>
                ))}
                <td>{b.volume ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="prefFoot">
        <button disabled={page === 0} onClick={() => goto(page - 1)}>
          Newer
        </button>
        Page {page + 1} of {Math.ceil(bars.length / 100)}
        <button
          disabled={100 * (page + 1) >= bars.length}
          onClick={() => goto(page + 1)}
        >
          Older
        </button>
      </div>
    </Picker>
  );
}
