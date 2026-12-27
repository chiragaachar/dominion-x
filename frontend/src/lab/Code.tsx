import { useEffect, useRef } from "react";
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
} from "@codemirror/view";
import { EditorState } from "@codemirror/state";
import {
  history,
  historyKeymap,
  defaultKeymap,
  indentWithTab,
} from "@codemirror/commands";
import {
  syntaxHighlighting,
  HighlightStyle,
  StreamLanguage,
  bracketMatching,
} from "@codemirror/language";
import {
  autocompletion,
  completionKeymap,
  completeFromList,
} from "@codemirror/autocomplete";
import { tags } from "@lezer/highlight";
const words =
  "indicator strategy library export import as plot plotshape plotchar shape.triangleup shape.triangledown shape.circle shape.cross location.abovebar location.belowbar location.absolute location.top location.bottom size.small size.tiny hline fill table.new table.cell line.new label.new box.new str.tostring input alertcondition varip type last_bar_index barstate.isnew barstate.islast barstate.isrealtime barstate.ishistory barstate.islastconfirmedhistory ta.hma ta.vwma ta.linreg ta.mom ta.range ta.dev ta.rising ta.falling math.pi math.e math.sin math.cos math.tan math.asin math.acos math.atan math.toradians math.todegrees request.security request.security_lower_tf input.session input.string input.color year month dayofmonth timestamp array.new_box array.new_line box.delete line.delete xloc.bar_time line.style_dashed while syminfo.tickerid timeframe.period barmerge.gaps_on barmerge.gaps_off barmerge.lookahead_off plot.style_line plot.style_linebr display.none display.all plot.style_stepline plot.style_columns plot.style_histogram array.new_float array.new_int array.from array.size array.get array.set array.push array.shift array.pop array.avg array.min array.max array.sum array.clear matrix.get matrix.set matrix.rows matrix.columns matrix.avg map.get map.put map.contains map.size map.remove input.int input.float input.bool input.source bar_index barstate.isfirst barstate.isconfirmed hlcc4 ta.tr ta.variance ta.cum ta.valuewhen ta.barssince math.sum math.sqrt math.round math.ceil math.floor math.log math.log10 math.exp math.pow math.avg math.sign color.new color.white color.black color.gray color.silver color.blue color.red color.lime color.green color.purple color.yellow color.aqua color.orange color.teal ta.sma ta.ema ta.macd ta.bb ta.stoch ta.rsi ta.atr ta.roc ta.wma ta.rma ta.highest ta.lowest ta.stdev ta.change ta.cross ta.crossover ta.crossunder math.min math.max math.abs na nz open high low close time volume hl2 hlc3 ohlc4 strategy.entry strategy.close strategy.long strategy.short".split(
    " ",
  );
const language = StreamLanguage.define({
  token(stream) {
    if (stream.eatSpace()) return null;
    if (stream.match("//")) {
      stream.skipToEnd();
      return "comment";
    }
    if (stream.match(/^"[^"]*"|^'[^']*'/)) return "string";
    if (stream.match(/^\d+(?:\.\d+)?/)) return "number";
    if (stream.match(/^[a-zA-Z_][\w.]*/)) {
      const w = stream.current();
      return words.includes(w)
        ? "typeName"
        : [
              "and",
              "or",
              "not",
              "if",
              "else",
              "for",
              "to",
              "by",
              "true",
              "false",
              "var",
              "const",
              "color",
              "string",
              "int",
              "float",
              "bool",
              "simple",
              "series",
            ].includes(w)
          ? "keyword"
          : null;
    }
    stream.next();
    return null;
  },
});
export default function Code({
  source,
  edit,
  execute,
  compile,
  jump,
  save,
}: {
  source: string;
  edit: (s: string) => void;
  compile: () => void;
  jump?: { line: number };
  execute: () => void;
  save: () => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    view = useRef<EditorView | null>(null);
  const live = useRef({ source, edit, execute, compile, save });
  live.current = { source, edit, execute, compile, save };
  useEffect(() => {
    const editor = new EditorView({
      parent: host.current!,
      doc: live.current.source,
      extensions: [
        lineNumbers(),
        history(),
        highlightActiveLine(),
        highlightActiveLineGutter(),
        bracketMatching(),
        language,
        EditorView.contentAttributes.of({
          "aria-label": "Script source",
          spellcheck: "false",
        }),
        syntaxHighlighting(
          HighlightStyle.define([
            { tag: tags.comment, color: "var(--muted)", fontStyle: "italic" },
            { tag: tags.typeName, fontWeight: "650" },
            { tag: tags.keyword, textDecoration: "underline" },
            { tag: tags.number, color: "var(--muted)" },
          ]),
        ),
        autocompletion({
          override: [
            completeFromList(
              words.map((label) => ({
                label,
                type: label.includes(".") ? "function" : "variable",
              })),
            ),
          ],
          icons: false,
        }),
        EditorState.tabSize.of(4),
        keymap.of([
          {
            key: "Mod-Shift-Enter",
            run: () => {
              live.current.compile();
              return true;
            },
          },
          {
            key: "Mod-Enter",
            run: () => {
              live.current.execute();
              return true;
            },
          },
          {
            key: "Mod-s",
            run: () => {
              live.current.save();
              return true;
            },
          },
          ...completionKeymap,
          ...defaultKeymap,
          ...historyKeymap,
          indentWithTab,
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) live.current.edit(update.state.doc.toString());
        }),
      ],
    });
    view.current = editor;
    return () => {
      editor.destroy();
      view.current = null;
    };
  }, []);
  useEffect(() => {
    const v = view.current;
    if (v && v.state.doc.toString() !== source)
      v.dispatch({
        changes: { from: 0, to: v.state.doc.length, insert: source },
      });
  }, [source]);
  useEffect(() => {
    const v = view.current;
    if (!jump || !v || jump.line < 1 || jump.line > v.state.doc.lines) return;
    const line = v.state.doc.line(jump.line);
    v.dispatch({
      selection: { anchor: line.from, head: line.to },
      effects: EditorView.scrollIntoView(line.from, { y: "center" }),
    });
    v.focus();
  }, [jump]);
  return <div ref={host} className="codePane" />;
}
