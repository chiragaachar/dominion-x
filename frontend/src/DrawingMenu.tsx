import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Layers3, Trash2 } from "lucide-react";
import {
  type Shape,
  type Pref,
  type Style,
  type Template,
  style,
} from "./domain";
import { drawingSettings } from "./drawing";

export function DrawingMenu({
  shape,
  p,
  save,
  apply,
  disabled,
}: {
  shape: Shape;
  p: Pref;
  save: (patch: Partial<Pref>) => void;
  apply: (s: Style) => void;
  disabled: boolean;
}) {
  const [rect, place] = useState<DOMRect>(),
    [naming, create] = useState(false),
    [error, say] = useState("");
  const button = useRef<HTMLButtonElement>(null),
    menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!rect) return;
    const outside = (e: PointerEvent) => {
      if (
        !menu.current?.contains(e.target as Node) &&
        !button.current?.contains(e.target as Node)
      )
        place(undefined);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        place(undefined);
      }
    };
    const close = () => place(undefined);
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", key, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("resize", close);
    };
  }, [rect]);
  const items = p.templates.filter(
    (t) => t.kind === "drawing" && (!t.tool || t.tool === shape.tool),
  );
  const def = items.find((t) => t.title === p.defaultDrawing);
  function choose(s: Style) {
    apply(s);
    place(undefined);
  }
  return (
    <>
      <button
        ref={button}
        title="Drawing templates"
        aria-label="Drawing templates"
        aria-expanded={!!rect}
        disabled={disabled}
        onClick={(e) => {
          place(rect ? undefined : e.currentTarget.getBoundingClientRect());
          create(false);
          say("");
        }}
      >
        <Layers3 />
      </button>
      {rect &&
        createPortal(
          <div
            ref={menu}
            className="quickTemplates"
            role="dialog"
            aria-label="Drawing templates"
            style={{
              left: Math.max(6, Math.min(innerWidth - 254, rect.left)),
              ...(rect.bottom + 250 > innerHeight && rect.top > innerHeight / 2
                ? {
                    bottom: innerHeight - rect.top + 5,
                    maxHeight: rect.top - 12,
                  }
                : {
                    top: rect.bottom + 5,
                    maxHeight: innerHeight - rect.bottom - 12,
                  }),
            }}
          >
            {naming ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const title = String(
                    new FormData(e.currentTarget).get("title") || "",
                  ).trim();
                  if (
                    !title ||
                    p.templates.some(
                      (t) =>
                        t.kind === "drawing" &&
                        t.title.toLowerCase() === title.toLowerCase(),
                    )
                  )
                    return say("Enter a unique name");
                  if (p.templates.length + p.looks.length >= 100)
                    return say("Template limit reached");
                  const body = drawingSettings(
                    { ...shape, frame: undefined },
                    shape.tool,
                  );
                  const item: Template = {
                    kind: "drawing",
                    title,
                    tool: shape.tool,
                    body,
                  };
                  const templates = [...p.templates, item];
                  if (
                    new Blob([JSON.stringify({ ...p, templates })]).size >
                    1200000
                  )
                    return say("Workspace too large");
                  save({ templates });
                  place(undefined);
                }}
              >
                <input
                  name="title"
                  autoFocus
                  maxLength={64}
                  placeholder="Template name"
                  aria-label="Template name"
                  required
                />
                <button type="submit">Save</button>
                {error && <small role="alert">{error}</small>}
              </form>
            ) : (
              <button onClick={() => create(true)}>
                Save drawing template as…
              </button>
            )}
            <button onClick={() => choose(def ? (def.body as Style) : style)}>
              Apply default drawing template
            </button>
            {items.length > 0 && <hr />}
            {items.map((t) => (
              <div key={t.title}>
                <button onClick={() => choose(t.body as Style)}>
                  {t.title}
                </button>
                <button
                  title={"Delete " + t.title}
                  onClick={() => {
                    if (confirm("Delete template “" + t.title + "”?"))
                      save({
                        templates: p.templates.filter((v) => v !== t),
                        ...(def === t ? { defaultDrawing: "" } : {}),
                      });
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>,
          document.querySelector(".terminal")!,
        )}
    </>
  );
}
