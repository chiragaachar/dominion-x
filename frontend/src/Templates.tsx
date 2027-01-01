import { useState, useEffect, useCallback } from "react";
import {
  Copy,
  Download,
  Upload,
  Star,
  MoreHorizontal,
  Check,
  Share2,
  Trash2,
} from "lucide-react";
import { db, User } from "./cloud";
import { tools, Pref, Cell, Template, Look, Style } from "./domain";
import {
  presets,
  appearanceSnapshot,
  decodeTemplate,
  download,
  checkedTemplate,
} from "./workspace";

type Snapshot = Template | Look;
export type Kind = Template["kind"] | "chart";
const labels = {
  chart: "Chart templates",
  layout: "Layouts",
  indicators: "Indicator templates",
  drawing: "Drawing styles",
};
const kindOf = (t: Snapshot) => ("kind" in t ? t.kind : "chart");
const clean = (s: string) => s.trim().slice(0, 64);
type Share = Template & { id: string; owner: string };
export function Templates({
  p,
  set,
  cell,
  user,
  notice,
  apply,
  style,
  drawingTool,
  initial,
}: {
  p: Pref;
  set: (x: Partial<Pref>) => void;
  cell: Cell;
  user: User;
  notice: (s: string) => void;
  apply: (v: Snapshot) => void;
  style: Style;
  drawingTool: string;
  initial: Kind;
}) {
  const [kind, choose] = useState<Kind>(initial),
    [title, name] = useState(""),
    [q, search] = useState(""),
    [menu, expand] = useState<Snapshot | null>(null),
    [list, refresh] = useState<Share[]>([]),
    [message, say] = useState("");
  const [selected, selectTool] = useState("");
  const tool = tools.includes(drawingTool) ? drawingTool : selected;
  const key =
    kind === "chart"
      ? "defaultLook"
      : kind === "indicators"
        ? "defaultStudy"
        : kind === "layout"
          ? "defaultLayout"
          : "defaultDrawing";
  const items: Snapshot[] =
    kind === "chart"
      ? p.looks
      : p.templates.filter(
          (t) =>
            t.kind === kind && (kind !== "drawing" || (t.tool ?? "") === tool),
        );
  const fixed = kind === "chart" ? presets : [];
  const match = (t: Snapshot) =>
    t.title.toLowerCase().includes(q.toLowerCase());
  const def = [...fixed, ...items].find((t) => t.title === p[key]) ?? fixed[0];
  const load = useCallback(async () => {
    const r = await db!
      .from("shares")
      .select("*")
      .order("created", { ascending: false })
      .limit(100);
    if (r.error) {
      say("Shared items unavailable");
      return;
    }
    refresh(
      r.data
        .map((t: Share) => {
          if (t.kind !== "drawing" || !t.body || !("tool" in t.body)) return t;
          const { tool, ...body } = t.body;
          return typeof tool === "string" && tools.includes(tool)
            ? { ...t, tool, body: body as Style }
            : t;
        })
        .filter((t) => {
          try {
            return !!checkedTemplate(t);
          } catch {
            return false;
          }
        }),
    );
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  function change(next: Kind) {
    choose(next);
    search("");
    expand(null);
    name("");
    say("");
  }
  function current(title: string): Snapshot {
    const { width, opacity, color, dash, size, levels, label, detail } =
      kind === "drawing" && !("points" in style)
        ? (p.toolStyles[tool] ?? style)
        : style;
    return kind === "chart"
      ? appearanceSnapshot(p, cell, title)
      : {
          kind,
          ...(kind === "drawing" ? { tool } : {}),
          title,
          body:
            kind === "layout"
              ? { count: p.count, cells: p.cells, arrangement: p.arrangement }
              : kind === "drawing"
                ? { width, opacity, color, dash, size, levels, label, detail }
                : cell.studies,
        };
  }
  function write(t: Snapshot | null, old?: Snapshot) {
    const next = t ? kindOf(t) : kind;
    const all: Snapshot[] = [...presets, ...p.looks, ...p.templates];
    if (
      t &&
      (!t.title.trim() ||
        all.some(
          (x) =>
            x !== old &&
            kindOf(x) === next &&
            x.title.toLowerCase() === t.title.toLowerCase(),
        ))
    ) {
      say("Choose a unique name");
      return;
    }
    if (t && !old && p.templates.length + p.looks.length >= 100) {
      say("Limit of 100 private templates reached");
      return;
    }
    const value: Partial<Pref> =
      next === "chart"
        ? {
            looks: [
              ...p.looks.filter((x) => x !== old),
              ...(t ? [t as Look] : []),
            ],
          }
        : {
            templates: [
              ...p.templates.filter((x) => x !== old),
              ...(t ? [t as Template] : []),
            ],
          };
    if (old && p[key] === old.title) value[key] = t?.title ?? "";
    if (new Blob([JSON.stringify({ ...p, ...value })]).size > 1200000) {
      say("Workspace too large. Export and remove unused items first.");
      return;
    }
    set(value);
    change(next);
    say(t ? "Saved · " + t.title : "Removed");
  }
  async function upload(file: File) {
    try {
      if (file.size > 250000) throw Error();
      const next = decodeTemplate(await file.text());
      if ("kind" in next && next.kind === "drawing" && !next.tool && tool)
        next.tool = tool;
      write(next);
    } catch {
      say("Invalid or incompatible template. No settings were changed.");
    }
  }
  async function share(t: Template) {
    if (
      !confirm(
        "Share " +
          t.title +
          " including its settings and labels with approved members?",
      )
    )
      return;
    try {
      checkedTemplate(t);
      const { error } = await db!
        .from("shares")
        .insert({
          title: t.title,
          kind: t.kind,
          body:
            t.kind === "drawing" && t.tool
              ? { ...t.body, tool: t.tool }
              : t.body,
        });
      if (error) throw error;
      await load();
      say("Shared");
    } catch {
      say("Sharing failed");
    }
  }
  function card(t: Snapshot, builtin = false) {
    const opened = menu === t;
    return (
      <div key={t.title} className="templateRow">
        <div className="row">
          {!builtin && (
            <button
              title={t.favorite ? "Unstar" : "Star"}
              onClick={() => write({ ...t, favorite: !t.favorite }, t)}
            >
              <Star fill={t.favorite ? "currentColor" : "none"} />
            </button>
          )}
          <button
            className="templateTitle"
            title={"Apply " + t.title}
            disabled={kind === "drawing" && !tool}
            onClick={() => apply(t)}
          >
            {t.title} {def === t && <Check aria-label="Default" />}
          </button>
          <button
            title={"Manage " + t.title}
            aria-expanded={opened}
            onClick={() => {
              expand(opened ? null : t);
              name(t.title);
            }}
          >
            <MoreHorizontal />
          </button>
        </div>
        {opened && (
          <div className="templateEdit">
            {!builtin && (
              <div className="row">
                <input
                  aria-label="New template name"
                  value={title}
                  maxLength={64}
                  onChange={(e) => name(e.target.value)}
                />
                <button onClick={() => write({ ...t, title: clean(title) }, t)}>
                  Rename
                </button>
              </div>
            )}
            {"kind" in t && t.kind === "drawing" && !t.tool && (
              <select
                aria-label="Assign drawing tool"
                value=""
                onChange={(e) => write({ ...t, tool: e.target.value }, t)}
              >
                <option value="" disabled>
                  Assign to…
                </option>
                {tools.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            )}
            <button
              onClick={() => {
                set({ [key]: t.title });
                expand(null);
                name("");
                say("Default · " + t.title);
              }}
            >
              Set as default
            </button>
            <button
              onClick={() => {
                let n = 1;
                const base = t.title.slice(0, 54) + " copy";
                let title = base;
                while (items.some((v) => v.title === title))
                  title = base + " " + ++n;
                write({ ...t, title });
              }}
            >
              <Copy />
              Duplicate
            </button>
            <button
              onClick={() =>
                download("Dominion-X-" + kind + ".json", {
                  version: 2,
                  template: t,
                })
              }
            >
              <Download />
              Export
            </button>
            {!builtin && (
              <>
                <button
                  onClick={() => {
                    if (
                      confirm("Update " + t.title + " from current settings?")
                    )
                      write({ ...current(t.title), favorite: !!t.favorite }, t);
                  }}
                >
                  Update from chart
                </button>
                {user.can_share && "kind" in t && (
                  <button onClick={() => share(t)}>
                    <Share2 />
                    Share
                  </button>
                )}
                <button
                  onClick={() => {
                    if (confirm("Delete " + t.title + "?")) write(null, t);
                  }}
                >
                  <Trash2 />
                  Delete
                </button>
              </>
            )}
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="libraryPanel">
      <select
        aria-label="Template category"
        value={kind}
        onChange={(e) => change(e.target.value as Kind)}
      >
        {(Object.keys(labels) as Kind[]).map((k) => (
          <option key={k} value={k}>
            {labels[k]}
          </option>
        ))}
      </select>
      <p>
        {kind === "chart"
          ? "Changes workspace appearance, active chart type, its studies and future drawing style. Existing drawings and layout stay in place."
          : kind === "layout"
            ? "Save the grid, symbols, intervals, chart types and indicators."
            : kind === "drawing"
              ? "Save a style for new drawings without copying coordinates."
              : "Save the active chart’s studies independently."}
      </p>
      {kind === "drawing" &&
        (tools.includes(drawingTool) ? (
          <h3>{tool}</h3>
        ) : (
          <select
            aria-label="Drawing tool"
            value={selected}
            onChange={(e) => {
              selectTool(e.target.value);
              change(kind);
            }}
          >
            <option value="">Unassigned styles</option>
            {tools.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        ))}
      {!menu && (kind !== "drawing" || tool) && (
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            write(current(clean(title)));
          }}
        >
          <input
            value={title}
            placeholder="Template name"
            maxLength={64}
            onChange={(e) => name(e.target.value)}
          />
          <button className="primary" disabled={!title.trim()}>
            Save
          </button>
        </form>
      )}
      <div className="row">
        <input
          type="search"
          value={q}
          placeholder="Search templates"
          onChange={(e) => {
            search(e.target.value);
            expand(null);
            name("");
          }}
        />
        <label className="file">
          <Upload />
          Import
          <input
            type="file"
            accept=".json"
            aria-label="Import template"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void upload(file);
            }}
          />
        </label>
      </div>
      {message && <p role="status">{message}</p>}
      {def && (
        <button className="useDefault" onClick={() => apply(def)}>
          Load default · {def.title}
        </button>
      )}
      {items.length > 0 && <h3>Private</h3>}
      {items
        .filter(match)
        .sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite))
        .map((t) => card(t))}
      {kind === "chart" && (
        <>
          <h3>Built in</h3>
          {fixed.filter(match).map((t) => card(t, true))}
        </>
      )}
      {list
        .filter(
          (t) =>
            t.kind === kind &&
            (kind !== "drawing" || (t.tool ?? "") === tool) &&
            match(t),
        )
        .map((t) => (
          <div className="row" key={t.id}>
            <button
              disabled={kind === "drawing" && !tool}
              onClick={() => apply(t)}
            >
              Shared · {t.title}
            </button>
            {t.owner === user.id && (
              <button
                onClick={async () => {
                  const { error } = await db!
                    .from("shares")
                    .delete()
                    .eq("id", t.id);
                  if (error) notice("Removal failed");
                  else await load();
                }}
              >
                Unshare
              </button>
            )}
          </div>
        ))}
    </div>
  );
}
