import { useState } from "react";
import {
  ArrowUp,
  ArrowDown,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Trash2,
  Settings2,
  Group,
  Ungroup,
  GripVertical,
} from "lucide-react";
import { frames, type Shape, type Study } from "./domain";
import { rr } from "./drawing";

export function AnchorEditor({
  digits,
  s,
  edit,
  maxTime,
}: {
  digits: number;
  s: Shape;
  edit: (x: Partial<Shape>) => void;
  maxTime: number;
}) {
  const [error, warn] = useState("");
  const position = s.tool.endsWith("position");
  if (
    s.points.length > 3 ||
    ["Brush", "Freehand", "Highlighter"].includes(s.tool)
  )
    return null;
  return (
    <details className="anchorEdit">
      <summary>Coordinates · UTC</summary>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const points = s.points.map((_, i) => ({
            t: new Date(String(data.get("t" + i)) + "Z").valueOf() / 1000,
            p:
              data.get("p" + i) === s.points[i].p.toFixed(digits)
                ? s.points[i].p
                : Number(data.get("p" + i)),
          }));
          if (
            points.some(
              (p) =>
                !Number.isFinite(p.t) ||
                p.t < 1 ||
                p.t > Math.min(maxTime, 4102444799) ||
                !Number.isFinite(p.p) ||
                p.p <= 0,
            )
          )
            return warn("Check the date and positive price of each point.");
          if (position) {
            const [a, b, c] = points,
              dir = s.tool === "Long position" ? 1 : -1;
            if ((a.p - b.p) * dir <= 0 || (c.p - a.p) * dir <= 0)
              return warn(
                "Stop and target must be on the correct sides of entry.",
              );
          }
          edit({ points });
          warn("");
        }}
      >
        {s.points.map((p, i) => (
          <div key={i} className="anchorPair">
            <label>
              {position ? ["Entry", "Stop", "Target"][i] : "Price " + (i + 1)}
              <input
                required
                name={"p" + i}
                type="number"
                step="any"
                defaultValue={p.p.toFixed(digits)}
              />
            </label>
            <label>
              Time {i + 1}
              <input
                required
                name={"t" + i}
                type="datetime-local"
                step="1"
                defaultValue={new Date(p.t * 1000).toISOString().slice(0, 19)}
              />
            </label>
          </div>
        ))}
        {position && (
          <p>
            Reward / risk ·{" "}
            {rr(s.points[0], s.points[1], s.points[2]).toFixed(2)}
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        <button>Apply coordinates</button>
      </form>
    </details>
  );
}

export function ObjectTree({
  shapes,
  visible,
  save,
  selected,
  select,
  studies,
  update,
  edit,
  locked,
  frame,
}: {
  shapes: Shape[];
  visible: Shape[];
  save: (s: Shape[]) => void;
  selected?: Shape;
  select: (id: string) => void;
  studies: Study[];
  update: (s: Study[]) => void;
  edit: (id: string) => void;
  locked: boolean;
  frame: string;
}) {
  const [ids, mark] = useState<string[]>([]),
    [query, find] = useState("");
  const includes = (text: string) =>
    text.toLowerCase().includes(query.toLowerCase());
  const chosen = visible.filter((s) => ids.includes(s.id));
  const batch = (patch: Partial<Shape>, unlock = false) =>
    save(
      shapes.map((s) =>
        chosen.includes(s) && (!s.locked || unlock) ? { ...s, ...patch } : s,
      ),
    );
  const change = (s: Shape, patch: Partial<Shape>) =>
    save(shapes.map((d) => (s === d ? { ...d, ...patch } : d)));
  const move = (s: Shape, idx: number) => {
    if (locked || s.locked || idx < 0 || idx >= shapes.length) return;
    const next = shapes.filter((a) => a !== s);
    next.splice(idx, 0, s);
    save(next);
  };
  const movable = chosen.filter((s) => !s.locked);
  return (
    <section className="objectTree">
      <input
        type="search"
        aria-label="Search objects"
        placeholder="Search objects and groups"
        value={query}
        onChange={(e) => find(e.target.value)}
      />
      {studies
        .filter((s) => includes(s.name))
        .map((s) => (
          <div
            className="treeRow"
            key={s.id}
            draggable
            onDragStart={(e) => e.dataTransfer.setData("study", s.id)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              const id = e.dataTransfer.getData("study"),
                d = studies.find((t) => t.id === id);
              if (!d || d === s) return;
              const next = studies.filter((t) => t !== d);
              next.splice(studies.indexOf(s), 0, d);
              update(next);
            }}
          >
            <GripVertical />
            <button className="treeName" onClick={() => edit(s.id)}>
              {s.name} · {s.n}
              <small>{s.pane || "Auto"}</small>
            </button>
            <button title={"Edit " + s.name} onClick={() => edit(s.id)}>
              <Settings2 />
            </button>
            <button
              title={"Toggle " + s.name}
              onClick={() =>
                update(
                  studies.map((d) => (d === s ? { ...s, show: !s.show } : d)),
                )
              }
            >
              {s.show ? <Eye /> : <EyeOff />}
            </button>
            <button
              title={"Remove " + s.name}
              onClick={() => update(studies.filter((d) => d !== s))}
            >
              <Trash2 />
            </button>
          </div>
        ))}
      {chosen.length > 0 && (
        <div className="treeRow">
          <small>{chosen.length} selected</small>
          <button
            title="Group selected"
            disabled={locked || !movable.length}
            onClick={() => {
              const group = prompt("Group name")?.trim().slice(0, 40);
              if (group) batch({ group });
            }}
          >
            <Group />
          </button>
          <button
            title="Ungroup selected"
            disabled={locked || !movable.length}
            onClick={() => batch({ group: "" })}
          >
            <Ungroup />
          </button>
          <button
            title="Toggle visibility of selected"
            disabled={locked || !movable.length}
            onClick={() => batch({ hidden: !movable.every((s) => s.hidden) })}
          >
            <Eye />
          </button>
          <button
            title="Toggle lock of selected"
            disabled={locked}
            onClick={() =>
              batch({ locked: !chosen.every((s) => s.locked) }, true)
            }
          >
            {chosen.every((s) => s.locked) ? <Unlock /> : <Lock />}
          </button>
          <button
            title="Duplicate selected"
            disabled={locked || !movable.length}
            onClick={() => {
              const copies = movable.map((s) => ({
                ...s,
                id: crypto.randomUUID(),
              }));
              save([...shapes, ...copies]);
              mark(copies.map((x) => x.id));
            }}
          >
            <Copy />
          </button>
          <button
            title="Remove selected"
            disabled={locked || !movable.length}
            onClick={() => {
              if (
                movable.length === 1 ||
                confirm("Remove " + movable.length + " unlocked drawings?")
              ) {
                save(shapes.filter((s) => !movable.includes(s)));
                mark([]);
              }
            }}
          >
            <Trash2 />
          </button>
        </div>
      )}
      {[...visible]
        .reverse()
        .filter((s) => includes([s.name, s.label, s.group, s.tool].join(" ")))
        .map((s) => (
          <div key={s.id} className={selected === s ? "objectActive" : ""}>
            <div
              className="treeRow"
              draggable={!s.locked && !locked}
              onDragStart={(e) => e.dataTransfer.setData("drawing", s.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const id = e.dataTransfer.getData("drawing"),
                  d = visible.find((t) => t.id === id);
                if (d && d !== s) move(d, shapes.indexOf(s));
              }}
            >
              <input
                type="checkbox"
                aria-label={"Select " + (s.name || s.tool)}
                checked={ids.includes(s.id)}
                onChange={(e) =>
                  mark(
                    e.target.checked
                      ? [...ids, s.id]
                      : ids.filter((id) => id !== s.id),
                  )
                }
              />
              <button className="treeName" onClick={() => select(s.id)}>
                {s.name || s.tool}
                <small>
                  {s.name ? s.tool + " " : ""}
                  {s.label} {s.frame || ""}
                </small>
              </button>
              {s.group && (
                <button
                  className="treeGroup"
                  title={"Select group " + s.group}
                  onClick={() =>
                    mark(
                      visible
                        .filter((x) => x.group === s.group)
                        .map((x) => x.id),
                    )
                  }
                >
                  {s.group}
                </button>
              )}
              <button
                title={s.hidden ? "Show object" : "Hide object"}
                disabled={s.locked || locked}
                onClick={() => change(s, { hidden: !s.hidden })}
              >
                {s.hidden ? <EyeOff /> : <Eye />}
              </button>
              <button
                title={s.locked ? "Unlock object" : "Lock object"}
                disabled={locked}
                onClick={() => change(s, { locked: !s.locked })}
              >
                {s.locked ? <Lock /> : <Unlock />}
              </button>
            </div>
            {selected === s && !s.locked && !locked && (
              <>
                <div className="treeRow">
                  <button
                    title="Rename object"
                    onClick={() => {
                      const name = prompt("Object name", s.name || s.tool);
                      if (name !== null)
                        change(s, { name: name.trim().slice(0, 50) });
                    }}
                  >
                    Rename
                  </button>
                  <button
                    title="Bring forward"
                    disabled={shapes.at(-1) === s}
                    onClick={() => move(s, shapes.indexOf(s) + 1)}
                  >
                    <ArrowUp />
                  </button>
                  <button
                    title="Send backward"
                    disabled={shapes[0] === s}
                    onClick={() => move(s, shapes.indexOf(s) - 1)}
                  >
                    <ArrowDown />
                  </button>
                  <button
                    disabled={shapes.at(-1) === s}
                    onClick={() => move(s, shapes.length - 1)}
                  >
                    Front
                  </button>
                  <button disabled={shapes[0] === s} onClick={() => move(s, 0)}>
                    Back
                  </button>
                </div>
                <label>
                  Visible on
                  <select
                    value={s.frame || ""}
                    onChange={(e) => change(s, { frame: e.target.value })}
                  >
                    <option value="">All intervals</option>
                    {[
                      ...new Set([frame, ...frames, s.frame].filter(Boolean)),
                    ].map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
          </div>
        ))}
    </section>
  );
}
