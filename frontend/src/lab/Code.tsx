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
  "indicator strategy plot hline input.int input.float ta.sma ta.ema ta.macd ta.bb ta.stoch ta.rsi ta.atr ta.roc ta.wma ta.rma ta.highest ta.lowest ta.stdev ta.change ta.cross ta.crossover ta.crossunder math.min math.max math.abs na nz open high low close time volume hl2 hlc3 ohlc4 strategy.entry strategy.close strategy.long strategy.short".split(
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
        : ["and", "or", "not", "if", "true", "false"].includes(w)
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
  save,
}: {
  source: string;
  edit: (s: string) => void;
  execute: () => void;
  save: () => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    view = useRef<EditorView | null>(null);
  const live = useRef({ source, edit, execute, save });
  live.current = { source, edit, execute, save };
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
  return <div ref={host} className="codePane" />;
}
