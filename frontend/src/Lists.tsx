import { useRef, useState } from "react";
import {
  Check,
  ChevronUp,
  ChevronDown,
  Plus,
  MoreHorizontal,
  Trash2,
  Copy,
  FileDown,
  FileUp,
  Pencil,
} from "lucide-react";
import { symbols, type Pref } from "./domain";

type List = Pref["lists"][number];
export function arrange(items: string[], from: string, to: string) {
  if (from === to || !items.includes(to) || !items.includes(from)) return items;
  const next = items.filter((s) => s !== from);
  next.splice(items.indexOf(to), 0, from);
  return next;
}
export function Lists({
  p,
  set,
  notice,
}: {
  p: Pref;
  set: (v: Partial<Pref>) => void;
  notice: (s: string) => void;
}) {
  const active = p.lists.find((l) => l.id === p.activeList);
  const [edit, show] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  function save(patch: Partial<List>) {
    set({ lists: p.lists.map((l) => (l === active ? { ...l, ...patch } : l)) });
  }
  function create(name: string | undefined, items: string[]) {
    if (!name?.trim()) return;
    if (p.lists.length >= 40) return notice("Limit of 40 custom lists");
    const id = crypto.randomUUID();
    set({
      lists: [...p.lists, { id, name: name.trim().slice(0, 40), items }],
      activeList: id,
    });
    show(true);
  }
  async function read(f: File) {
    try {
      if (f.size > 4096) throw Error();
      const v = JSON.parse(await f.text());
      if (
        v?.version !== 1 ||
        v.kind !== "watchlist" ||
        typeof v.name !== "string" ||
        !v.name.trim() ||
        v.name.length > 40 ||
        !Array.isArray(v.items) ||
        !v.items.every(
          (s: unknown) => typeof s === "string" && symbols.includes(s),
        ) ||
        new Set(v.items).size !== v.items.length
      )
        throw Error();
      create(v.name, v.items);
    } catch {
      notice("Invalid Dominion X watchlist");
    }
  }
  return (
    <div className="customLists">
      <div className="treeRow">
        <select
          aria-label="Current watchlist"
          value={active?.id || ""}
          onChange={(e) => set({ activeList: e.target.value })}
        >
          <option value="">All instruments</option>
          {p.lists.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
        <button
          title="New watchlist"
          onClick={() => create(prompt("Watchlist name") || "", [])}
        >
          <Plus />
        </button>
        <button
          title="Manage watchlists"
          aria-expanded={edit}
          onClick={() => show(!edit)}
        >
          <MoreHorizontal />
        </button>
      </div>
      {edit && (
        <>
          <div className="treeRow">
            <select
              aria-label="Watchlist columns"
              value={p.watchFields}
              onChange={(e) => set({ watchFields: e.target.value })}
            >
              <option value="Change">Price change</option>
              <option value="Quotes">Bid / Ask / Spread</option>
            </select>
            <button
              title="Duplicate list"
              onClick={() =>
                create(
                  (active?.name || "All instruments").slice(0, 32) + " copy",
                  active?.items ?? symbols,
                )
              }
            >
              <Copy />
            </button>
            {active && (
              <>
                <button
                  title="Rename list"
                  onClick={() => {
                    const name = prompt("Watchlist name", active.name)
                      ?.trim()
                      .slice(0, 40);
                    if (name) save({ name });
                  }}
                >
                  <Pencil />
                </button>
                <button
                  title="Delete list"
                  onClick={() => {
                    if (confirm("Delete " + active.name + "?"))
                      set({
                        lists: p.lists.filter((l) => l !== active),
                        activeList: "",
                      });
                  }}
                >
                  <Trash2 />
                </button>
              </>
            )}
            <button
              title="Export watchlist"
              onClick={() => {
                const a = document.createElement("a");
                a.href = URL.createObjectURL(
                  new Blob(
                    [
                      JSON.stringify({
                        kind: "watchlist",
                        version: 1,
                        name: active?.name || "All instruments",
                        items: active?.items ?? symbols,
                      }),
                    ],
                    { type: "application/json" },
                  ),
                );
                a.download = "Dominion-X-watchlist.json";
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 1000);
              }}
            >
              <FileDown />
            </button>
            <input
              hidden
              type="file"
              ref={file}
              accept=".json"
              aria-label="Import list file"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void read(f);
                e.target.value = "";
              }}
            />
            <button
              title="Import watchlist"
              onClick={() => file.current?.click()}
            >
              <FileUp />
            </button>
          </div>
          {active && (
            <>
              <div className="symbolsGrid">
                {symbols.map((s) => (
                  <button
                    key={s}
                    aria-pressed={active.items.includes(s)}
                    className={active.items.includes(s) ? "on" : ""}
                    onClick={() =>
                      save({
                        items: active.items.includes(s)
                          ? active.items.filter((x) => x !== s)
                          : [...active.items, s],
                      })
                    }
                  >
                    {active.items.includes(s) && <Check />}
                    {s}
                  </button>
                ))}
              </div>
              {active.items.length > 1 && (
                <details>
                  <summary>Manual order</summary>
                  {active.items.map((s, i) => (
                    <div key={s} className="treeRow">
                      {s}
                      <button
                        title={"Move up " + s}
                        disabled={!i}
                        onClick={() =>
                          save({
                            items: arrange(
                              active.items,
                              s,
                              active.items[i - 1],
                            ),
                          })
                        }
                      >
                        <ChevronUp />
                      </button>
                      <button
                        title={"Move down " + s}
                        disabled={i === active.items.length - 1}
                        onClick={() =>
                          save({
                            items: arrange(
                              active.items,
                              s,
                              active.items[i + 1],
                            ),
                          })
                        }
                      >
                        <ChevronDown />
                      </button>
                    </div>
                  ))}
                </details>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
