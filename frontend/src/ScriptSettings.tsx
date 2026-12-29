import { useState, useMemo } from "react";
import { Colour } from "./Colour";
import { frames } from "./domain";
import type { Program } from "./lab/model";
import {
  inputFields,
  valid,
  type Field,
  type ScriptOptions,
} from "./lab/inputs";
export function StudyTabs({
  tab,
  view,
}: {
  tab: string;
  view: (v: string) => void;
}) {
  return (
    <div className="studySwitch">
      {["Inputs", "Style", "Visibility"].map((name) => (
        <button
          type="button"
          key={name}
          className={tab === name ? "on" : ""}
          aria-pressed={tab === name}
          onClick={() => view(name)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
export function ScriptSettings({
  program,
  initial,
  save,
  close,
}: {
  program: Program;
  initial: ScriptOptions;
  save: (v: ScriptOptions) => void;
  close: () => void;
}) {
  const [state, edit] = useState(initial),
    [tab, view] = useState("Inputs");
  const fields = useMemo(() => inputFields(program.source), [program.source]);
  const value = (f: Field) => state.inputs?.[f.key] ?? f.value;
  const hasBoxes = program.source.includes("box.new"),
    hasLines = program.source.includes("line.new");
  function input(f: Field) {
    const current = value(f);
    const change = (v: Field["value"]) =>
      edit((prev) => ({ ...prev, inputs: { ...prev.inputs, [f.key]: v } }));
    const label = f.label,
      v = String(current);
    if (f.type === "bool")
      return (
        <label className="check">
          <input
            type="checkbox"
            checked={!!current}
            onChange={(e) => change(e.target.checked)}
          />
          {label}
        </label>
      );
    if (f.type === "session")
      return (
        <div className="rangeTimes">
          <span>{label}</span>
          <div>
            {[0, 5].map((i) => (
              <input
                key={i}
                aria-label={label + (i ? " end" : " start")}
                type="time"
                required
                value={v.slice(i, i + 2) + ":" + v.slice(i + 2, i + 4)}
                onChange={(e) => {
                  if (e.target.value)
                    change(
                      v.slice(0, i) +
                        e.target.value.replace(":", "") +
                        v.slice(i + 4),
                    );
                }}
              />
            ))}
          </div>
        </div>
      );
    if (f.type === "color") {
      const alpha =
        v.length === 9 ? Math.round(parseInt(v.slice(-2), 16) / 2.55) : 100;
      return (
        <label>
          {label}
          <Colour
            aria-label={label}
            type="color"
            value={v.slice(0, 7)}
            style={{ "--alpha": alpha / 100 } as React.CSSProperties}
            alpha={alpha}
            setAlpha={(n) =>
              change(
                v.slice(0, 7) +
                  Math.round((n * 255) / 100)
                    .toString(16)
                    .padStart(2, "0"),
              )
            }
            onChange={(e) => change(e.target.value + v.slice(7))}
          />
        </label>
      );
    }
    return (
      <label>
        {label}
        {f.choices ? (
          <select value={v} onChange={(e) => change(e.target.value)}>
            {f.choices.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
        ) : f.type === "string" ? (
          <input
            maxLength={256}
            value={v}
            onChange={(e) => change(e.target.value)}
          />
        ) : (
          <input
            type="number"
            min={f.min}
            max={f.max}
            step={f.step ?? (f.type === "int" ? 1 : "any")}
            required
            value={v}
            onChange={(e) =>
              change(e.target.value === "" ? "" : e.target.valueAsNumber)
            }
          />
        )}
      </label>
    );
  }
  function toggle(
    key: "boxes" | "lines" | "status",
    title: string,
    def = true,
  ) {
    return (
      <label className="check">
        <input
          type="checkbox"
          checked={state[key] ?? def}
          onChange={(e) => edit({ ...state, [key]: e.target.checked })}
        />
        {title}
      </label>
    );
  }
  const invalid = fields.find((f) => !valid(f, value(f)));
  return (
    <section className="indicatorEditor">
      <StudyTabs tab={tab} view={view} />
      <div className="editorScroll">
        {tab === "Inputs" ? (
          fields.length ? (
            fields.map((f, i) => (
              <div key={f.key}>
                {fields[i - 1]?.group !== f.group && <h4>{f.group}</h4>}
                {input(f)}
              </div>
            ))
          ) : (
            <p>This script has no editable inputs.</p>
          )
        ) : tab === "Style" ? (
          <>
            {(hasBoxes || hasLines) && <h4>Graphic objects</h4>}
            {hasBoxes && toggle("boxes", "Boxes")}
            {hasLines && toggle("lines", "Lines")}
            <h4>Input values</h4>
            {toggle("status", "Inputs in status line", false)}
          </>
        ) : (
          <>
            <h4>Visibility</h4>
            <label className="check">
              <input
                type="checkbox"
                checked={!state.hidden}
                onChange={(e) => edit({ ...state, hidden: !e.target.checked })}
              />
              Show indicator
            </label>
            <label>
              Visible on
              <select
                value={state.frame ?? ""}
                onChange={(e) => edit({ ...state, frame: e.target.value })}
              >
                <option value="">Every interval</option>
                {frames.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
          </>
        )}
        {invalid && <p role="alert">Check {invalid.label}</p>}
      </div>
      <div className="editorFooter">
        <button title="Reset to default" onClick={() => edit({})}>
          Reset
        </button>
        <span className="spacer" />
        <button onClick={close}>Cancel</button>
        <button
          className="primary"
          disabled={!!invalid}
          onClick={() => save(state)}
        >
          Ok
        </button>
      </div>
    </section>
  );
}
