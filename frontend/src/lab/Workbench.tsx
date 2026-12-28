import { priceText } from "../prices";
import { useEffectEvent, useEffect, useRef, useState } from "react";
import {
  Play,
  FileCheck2,
  Save,
  Plus,
  Trash2,
  X,
  Maximize2,
  Minimize2,
  BookOpen,
  SquareCode,
  GitBranch,
  ChartNoAxesCombined,
  Wallet,
} from "lucide-react";
import { type Pref, type Quote } from "../domain";
import {
  sampleIndicator,
  sampleCompiler,
  sampleStrategy,
  type Feed,
  type Program,
  type Plan,
  completed,
} from "./model";
import { versioned, nextLibrary } from "./libraries";
import { run, type Result } from "./jobs";
import { assumptions, initialPaper, type Paper } from "./simulation";
import Code from "./Code";
import Builder from "./Builder";
import { Tester, PaperPanel } from "./Results";

const tabs = [
  "Pine editor",
  "Strategy Builder",
  "Strategy Tester",
  "Paper trading",
] as const;
export type Tab = (typeof tabs)[number];
export default function Workbench({
  tab,
  openProgram,
  go,
  close,
  p,
  update,
  feed,
  index,
  quote,
  live,
  replay,
  replayAccount,
  saveReplay,
  now,
}: {
  tab: Tab;
  openProgram?: { id: string };
  go: (tab: Tab) => void;
  close: () => void;
  p: Pref;
  update: (x: Partial<Pref>) => void;
  feed?: Feed;
  index: number;
  quote?: Quote;
  live: boolean;
  replay: boolean;
  replayAccount: Paper;
  saveReplay: (v: Paper) => void;
  now: number;
}) {
  const cell = p.cells[index],
    key = [index, cell.symbol, cell.frame, replay ? "replay" : "current"].join(
      ":",
    ),
    current = feed?.key === key ? feed.bars : [];
  const bars = completed(current, cell.frame, now);
  const identity =
    key + ":" + bars[0]?.time + ":" + bars.at(-1)?.time + ":" + bars.length;
  const linked = p.links[index],
    chosen = p.programs.find((x) => x.id === linked);
  const [source, setSource] = useState(chosen?.source ?? sampleIndicator),
    [id, select] = useState(chosen?.id ?? ""),
    [busy, working] = useState(false),
    [message, say] = useState(""),
    [jump, navigate] = useState<{ line: number }>(),
    [settings, configure] = useState(assumptions),
    [result, show] = useState<{ snapshot: string; r: Result }>(),
    [help, read] = useState(false),
    [large, expand] = useState(false);
  const [baseSource, remember] = useState(chosen?.source);
  const [plan, setPlan] = useState<Plan | undefined>(chosen?.plan);
  const stop = useRef<() => void>(() => {}),
    latest = useRef(identity),
    library = useRef(p);
  library.current = p;
  latest.current = identity;
  const file = p.programs.find((x) => x.id === id);
  const errorLine = Number(/^Line (\d+) · /.exec(message)?.[1]);
  const dirty =
    baseSource !== undefined
      ? source !== baseSource
      : source !== sampleIndicator &&
        source !== sampleStrategy &&
        source !== sampleCompiler;
  useEffect(() => () => stop.current(), []);
  function cancel() {
    stop.current();
    working(false);
    show(undefined);
    say("");
  }
  function edit(s: string) {
    if (s === source) return;
    cancel();
    setPlan(undefined);
    setSource(s);
  }
  function load(s: string, nextId = "", rules?: Plan) {
    if (dirty && source !== s && !confirm("Replace the unsaved editor text?"))
      return false;
    cancel();
    const next = p.programs.find((x) => x.id === nextId);
    remember(next?.source);
    setPlan(rules ?? next?.plan);
    select(nextId);
    setSource(s);
    return true;
  }
  const reveal = useEffectEvent((requested: string) => {
    const item = p.programs.find((x) => x.id === requested);
    if (item && item.id !== id) load(item.source, item.id);
  });
  useEffect(() => {
    if (openProgram) reveal(openProgram.id);
  }, [openProgram]);
  function execute(
    action: "inspect" | "compile" | "save" | "attach" | "test",
    text = source,
    programId = id,
  ) {
    if (action === "compile" || action === "inspect") {
      stop.current();
      say("");
    } else cancel();
    if (
      (action === "save" || action === "attach") &&
      programId &&
      baseSource !== file?.source
    ) {
      say(
        "This script changed on another device. Open the synced version before saving.",
      );
      return;
    }
    if (action === "test" && bars.length < 2) {
      say("Load at least two completed bars to test a strategy.");
      return;
    }
    if ((action === "attach" || action === "inspect") && !bars.length) {
      say("Chart history unavailable. You can still save a validated script.");
      return;
    }
    working(true);
    stop.current = run(
      {
        bars: action === "compile" ? [] : bars,
        source: text,
        chart: { symbol: cell.symbol, frame: cell.frame },
        libraries: p.programs
          .filter((x) => versioned.test(x.title))
          .map(({ title, source }) => ({ title, source })),
        settings: action === "test" ? settings : undefined,
      },
      (r) => {
        working(false);
        if (action === "compile") {
          const { version, orders, warnings } = r.info;
          const details = [
            "Compiled" +
              (version === 5 || version === 6
                ? " · v" + version + " subset"
                : " · Pine subset"),
            r.title,
            r.plots.length + (r.plots.length === 1 ? " plot" : " plots"),
            ...(r.kind === "strategy"
              ? [orders + (orders === 1 ? " order rule" : " order rules")]
              : []),
            ...warnings,
          ];
          say(details.join(" · "));
          return;
        }
        if (r.kind === "library" && action !== "save") {
          say("Save this library and import it into an indicator or strategy.");
          return;
        }
        if (identity !== latest.current && action !== "save") {
          say("Chart history changed. Pause replay and run again.");
          return;
        }
        if (action === "inspect") {
          const value = (v: number) =>
            Number.isFinite(v) ? priceText(cell.symbol, v) : "na";
          const readings = r.plots
            .filter((p) => !p.hidden)
            .map(
              (p) =>
                p.name +
                " " +
                value(p.values.at(-2) ?? NaN) +
                " → " +
                value(p.values.at(-1) ?? NaN),
            );
          say(
            [
              "Previous → last closed bar",
              new Date(bars.at(-1)!.time * 1000).toISOString(),
              r.info.instructions + " instructions",
              ...readings,
              ...(r.visuals.drawingFrame
                ? [
                    r.visuals.marks.length +
                      " drawings on confirmed minute data",
                  ]
                : []),
              ...r.visuals.markers
                .filter((m) => m.index >= bars.length - 2)
                .slice(-8)
                .map(
                  (m) =>
                    (m.title ?? m.glyph) +
                    (m.index === bars.length - 1 ? " · last" : " · previous"),
                ),
              ...r.info.warnings,
            ].join(" · "),
          );
          return;
        }
        if (action === "test") {
          if (!r.report) {
            say(
              "This is an indicator. Select a strategy or use Strategy Builder.",
            );
            return;
          }
          show({ snapshot: identity, r });
          go("Strategy Tester");
          return;
        }
        if (
          action === "attach" &&
          !r.plots.length &&
          !(r.overlay && (r.visuals.markerCalls || r.visuals.drawingFrame))
        ) {
          say(
            "Include a plot to display this strategy. Use Strategy Tester to simulate orders.",
          );
          return;
        }
        const root = library.current;
        const savingLibrary = r.kind === "library";
        if (!savingLibrary && programId && file && versioned.test(file.title)) {
          say("A saved library is immutable. Use Save copy for a new script.");
          return;
        }
        if ((!programId || savingLibrary) && root.programs.length >= 20) {
          say("Limit of 20 private scripts.");
          return;
        }
        if (
          programId &&
          root.programs.find((x) => x.id === programId)?.source !== baseSource
        ) {
          say("The saved source changed. Reopen it before saving.");
          return;
        }
        const record: Program = {
          id: savingLibrary
            ? crypto.randomUUID()
            : programId || crypto.randomUUID(),
          title: savingLibrary ? nextLibrary(r.title, root.programs) : r.title,
          source: text,
          ...(plan ? { plan } : {}),
        };
        const programs = [
          ...root.programs.filter((x) => x.id !== record.id),
          record,
        ];
        const links = {
          ...root.links,
          ...(action === "attach" ? { [index]: record.id } : {}),
        };
        update({ programs, links });
        select(record.id);
        remember(text);
        say(
          action === "attach"
            ? "Added to chart · " + r.title
            : savingLibrary
              ? "Saved · import " + record.title + " as lib"
              : "Saved to workspace · " + r.title,
        );
      },
      (error) => {
        working(false);
        say(error);
      },
    );
  }
  function remove() {
    if (
      file &&
      versioned.test(file.title) &&
      p.programs.some((x) => x.source.includes(file.title))
    ) {
      say("Remove references to this library before deleting it.");
      return;
    }
    if (
      !file ||
      file.source !== baseSource ||
      !confirm(
        "Delete " + file.title + " from your scripts and detach its plots?",
      )
    )
      return;
    update({
      programs: p.programs.filter((x) => x !== file),
      links: Object.fromEntries(
        Object.entries(p.links).filter(([, v]) => v !== file.id),
      ),
    });
    cancel();
    select("");
    remember(undefined);
    setPlan(undefined);
    setSource(sampleIndicator);
  }
  const height = large ? "100dvh" : p.dockHeight + "px";
  return (
    <section
      className={"lab" + (large ? " big" : "")}
      style={{ height }}
      aria-label="Analysis tools"
    >
      {!large && (
        <div
          className="labResize"
          role="separator"
          tabIndex={0}
          aria-label="Panel height"
          aria-valuemin={210}
          aria-valuemax={700}
          aria-valuenow={p.dockHeight}
          onDoubleClick={() => update({ dockHeight: 330 })}
          onKeyDown={(e) => {
            if (["ArrowUp", "ArrowDown"].includes(e.key)) {
              e.preventDefault();
              update({
                dockHeight: Math.max(
                  210,
                  Math.min(
                    700,
                    p.dockHeight + (e.key === "ArrowUp" ? 20 : -20),
                  ),
                ),
              });
            }
          }}
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId))
              update({
                dockHeight: Math.round(
                  Math.min(
                    700,
                    Math.max(
                      210,
                      e.currentTarget.parentElement!.getBoundingClientRect()
                        .bottom - e.clientY,
                    ),
                  ),
                ),
              });
          }}
        />
      )}
      <div className="labBar">
        <nav>
          {tabs.map((label, i) => {
            const Icon = [SquareCode, GitBranch, ChartNoAxesCombined, Wallet][
              i
            ];
            return (
              <button
                key={label}
                aria-label={label}
                className={tab === label ? "picked" : ""}
                onClick={() => {
                  say("");
                  go(label);
                }}
              >
                <Icon />
                <span className="tabLabel">{label}</span>
                <span className="tabShort">
                  {["Editor", "Builder", "Tester", "Paper"][i]}
                </span>
              </button>
            );
          })}
        </nav>
        <div className="spacer" />
        <small>
          {cell.symbol} · {cell.frame} · {bars.length} closed bars
          {replay ? " · REPLAY" : ""}
        </small>
        <button
          title={large ? "Restore analysis panel" : "Maximize analysis panel"}
          onClick={() => expand(!large)}
        >
          {large ? <Minimize2 /> : <Maximize2 />}
        </button>
        <button title="Collapse analysis panel" onClick={close}>
          <X />
        </button>
      </div>
      {message && (
        <div className="labNotice" role="status">
          {errorLine && tab === "Pine editor" ? (
            <button
              className="labError"
              title={"Go to line " + errorLine}
              onClick={() => navigate({ line: errorLine })}
            >
              {message}
            </button>
          ) : (
            message
          )}
        </div>
      )}
      <div className="labContent" hidden={tab !== "Pine editor"}>
        <div className="labActions">
          <select
            aria-label="Open script"
            value={
              id ||
              (source === sampleIndicator
                ? "indicator"
                : source === sampleCompiler
                  ? "compiler"
                  : source === sampleStrategy
                    ? "strategy"
                    : "draft")
            }
            onChange={(e) => {
              const v = e.target.value,
                x = p.programs.find((x) => x.id === v);
              load(
                x?.source ??
                  (v === "strategy"
                    ? sampleStrategy
                    : v === "compiler"
                      ? sampleCompiler
                      : sampleIndicator),
                x?.id,
              );
            }}
          >
            <optgroup label="Examples">
              <option value="indicator">Moving average envelope</option>
              <option value="strategy">EMA crossover</option>
              <option value="compiler">Momentum streak</option>
            </optgroup>
            <option disabled value="draft">
              Unsaved script
            </option>
            <optgroup label="My scripts">
              {p.programs.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.title}
                </option>
              ))}
            </optgroup>
          </select>
          <button
            title="Compile without saving or adding to the chart (Ctrl/⌘ + Shift + Enter)"
            disabled={busy}
            onClick={() => execute("compile")}
          >
            <FileCheck2 /> Compile
          </button>
          <button
            disabled={busy}
            onClick={() => execute("inspect")}
            title="Inspect the last two completed bars without saving"
          >
            Inspect
          </button>
          {file?.source !== baseSource && (
            <button
              onClick={() => load(file?.source ?? sampleIndicator, file?.id)}
            >
              Reload saved version
            </button>
          )}
          <button
            title="New indicator"
            onClick={() =>
              load(
                '//@version=6\nindicator("My indicator", overlay=true)\nplot(close)',
              )
            }
          >
            <Plus />
          </button>
          <button
            title="Delete script"
            disabled={!file || file.source !== baseSource}
            onClick={remove}
          >
            <Trash2 />
          </button>
          <button disabled={busy} onClick={() => execute("save")}>
            <Save />
            Save
          </button>
          {id && (
            <button disabled={busy} onClick={() => execute("save", source, "")}>
              Save copy
            </button>
          )}
          <button onClick={() => read(!help)} aria-expanded={help}>
            <BookOpen />
            Syntax
          </button>
          <div className="spacer" />
          {chosen && (
            <button
              onClick={() => {
                const links = { ...p.links };
                delete links[index];
                update({ links });
                say("Removed from chart");
              }}
            >
              Detach {chosen.title}
            </button>
          )}
          <button
            disabled={busy}
            onClick={() => {
              go("Strategy Tester");
              execute("test");
            }}
          >
            Test script
          </button>
          <button
            disabled={busy}
            className="primary"
            onClick={() => execute("attach")}
          >
            <Play />
            Add to chart
          </button>
        </div>
        <div className="editBody">
          <Code
            source={source}
            edit={edit}
            jump={jump}
            compile={() => execute("compile")}
            execute={() => execute("attach")}
            save={() => execute("save")}
          />
          {help && (
            <div className="syntax">
              <b>Supported Pine syntax</b>
              <p>
                Compile checks the v5/v6 subset without saving or using chart
                data. Click a line error to select it. Use Ctrl+Space for
                suggestions. Start with indicator or strategy. Wrap long calls
                in parentheses. Up to eight plots. Input values come from the
                script defaults.
              </p>
              <code>
                fast = ta.ema(close, 9)
                <br />
                plot(fast, &quot;EMA&quot;)
              </code>
              <p>
                Use float, int, bool, var, :=, compound assignment and indented
                if / else if / else. Functions accept typed parameters and may
                have local declarations followed by a result. Try Momentum
                streak in Examples.
              </p>
              <code>
                smooth(float x, int n) =&gt; ta.ema(x, n)
                <br />
                plot(smooth(close, 14))
              </code>
              <p>
                OHLC, bar_index, barstate.isfirst, time, tick volume when
                available, hl2, hlc3, ohlc4, [1] history, arithmetic,
                comparisons, and, or, not, ternaries, na and nz.
              </p>
              <p>
                ta.sma, ema, rma, wma, rsi, atr, stdev, highest, lowest, change,
                roc, stoch, cross, crossover, crossunder, tr, variance, cum,
                barssince, valuewhen. Assign three outputs for ta.macd or ta.bb,
                for example [m, s, h] = ta.macd(close, 12, 26, 9). Use an
                indented strategy.entry or strategy.close below if.
              </p>
              <p>
                Use for loops with constant bounds to update existing variables
                (128 iterations total). No while loops, external imports or live
                orders.
              </p>
              <p>
                Inspect compares plot values on the last two completed bars. On
                a live chart, Developing marks a forming candle. Its values may
                change. varip carries across received updates. An attached
                alertcondition can notify in-app at bar close.
              </p>
              <p>
                Use numeric arrays, matrices, maps and simple records. ta.hma,
                ta.vwma, ta.linreg, plotshape, plotchar and step or histogram
                plots are available. Use plot.style_linebr to break a line at
                missing values. Input groups use source defaults.
                request.security reads confirmed data for configured symbols on
                equal or higher intervals. No lookahead.
              </p>
              <code>
                plot(request.security(syminfo.tickerid, &quot;D&quot;, close))
              </code>
              <p>
                Save a private library with typed scalar exports. Each save
                creates a new version. Use the import path shown after saving.
                Remote imports are disabled.
              </p>
              <code>
                {"//@version=6"}
                <br />
                library(&quot;Tools&quot;)
                <br />
                export twice(float x) =&gt; 2 * x<br />
                <br />
                {"// In a separate indicator"}
                <br />
                indicator(&quot;Example&quot;)
                <br />
                import local/Tools/1 as tools
                <br />
                plot(tools.twice(close))
              </code>
              <a
                href="/component-licenses.txt"
                target="_blank"
                rel="noreferrer"
              >
                Component licenses
              </a>
            </div>
          )}
        </div>
        <div className="labStatus">
          {file?.source !== baseSource
            ? "Cloud copy changed · Save a copy to keep these edits"
            : busy
              ? "Calculating…"
              : dirty
                ? "Unsaved changes"
                : file
                  ? "Private script"
                  : "Example"}{" "}
          · Pine-compatible subset · Ctrl+Shift+Enter to compile · Ctrl+Enter to
          add · Ctrl+S to save · {source.length} / 12,000
        </div>
      </div>
      <div hidden={tab !== "Strategy Builder"} className="labContent">
        <Builder
          library={p.programs}
          send={(s, test, nextPlan) => {
            if (!load(s, source === s ? id : "", nextPlan)) return;
            go(test ? "Strategy Tester" : "Pine editor");
            if (test) execute("test", s, "");
          }}
        />
      </div>
      {tab === "Strategy Tester" && (
        <div className="labContent">
          <div className="labStatus">
            {result?.r.title ?? "Current editor source"}
            {result && identity !== result.snapshot
              ? " · History changed. Run again."
              : ""}
          </div>
          <Tester
            symbol={cell.symbol}
            settings={settings}
            change={(v) => {
              cancel();
              configure(v);
            }}
            report={result?.snapshot === identity ? result.r.report : undefined}
            run={() => execute("test")}
            busy={busy}
            currency={cell.symbol.slice(-3)}
          />
        </div>
      )}
      {tab === "Paper trading" && (
        <div className="labContent">
          <PaperPanel
            key={key}
            symbol={cell.symbol}
            account={
              replay ? replayAccount : (p.paper[cell.symbol] ?? initialPaper())
            }
            save={(account) =>
              replay
                ? saveReplay(account)
                : update({ paper: { ...p.paper, [cell.symbol]: account } })
            }
            live={live}
            quote={quote}
            bar={bars.at(-1)}
            replay={replay}
          />
        </div>
      )}
    </section>
  );
}
