// Pine-compatible statement reader. Acorn only parses the expressions inside
// statements. No source text is ever emitted as executable JavaScript.
import { parseExpressionAt, type Expression } from "acorn";

export type Statement = { line: number; indent: number; text: string };
export type Mode = "float" | "int" | "bool";
export type Parameter = { name: string; mode?: Mode };
export function atLine<T>(line: number, fn: () => T): T {
  try {
    return fn();
  } catch (error) {
    if (error instanceof Error && /^Line \d+ · /.test(error.message))
      throw error;
    const reason = error instanceof Error ? error.message : "Invalid syntax";
    throw Error("Line " + line + " · " + reason);
  }
}
export function statements(source: string) {
  if (
    typeof source !== "string" ||
    source.length > 12000 ||
    source.split("\n").length > 180
  )
    throw Error("Limit of 12,000 characters and 180 lines");
  const rows: Statement[] = [];
  const stack: string[] = [];
  let current: Statement | undefined;
  let version: number | undefined;
  for (const [i, raw] of source.split(/\r?\n/).entries()) {
    atLine(i + 1, () => {
      if (/^\s*\/\/@version\b/.test(raw)) {
        const directive = raw
          .trim()
          .match(/^\/\/@version\s*=\s*(\d+)\s*(?:\/\/.*)?$/);
        if (!directive || version !== undefined)
          throw Error("Use one //@version=5 or //@version=6 comment");
        version = Number(directive[1]);
        return;
      }
      let text = "",
        quote = "";
      for (let j = 0; j < raw.length; j++) {
        const c = raw[j];
        if (quote) {
          text += c;
          if (c === "\\") text += raw[++j] ?? "";
          else if (c === quote) quote = "";
          continue;
        }
        if (c === "/" && raw[j + 1] === "/") break;
        if (c === '"' || c === "'") quote = c;
        if (c === "(" || c === "[") {
          if (stack.length >= 64)
            throw Error("Expression nesting limit exceeded");
          stack.push(c === "(" ? ")" : "]");
        }
        if ((c === ")" || c === "]") && stack.pop() !== c)
          throw Error("Unexpected " + c);
        text += c;
      }
      if (quote) throw Error("Unterminated string");
      if (!text.trim()) return;
      if (!current)
        current = {
          line: i + 1,
          indent: raw.match(/^\s*/)![0].replace(/\t/g, "    ").length,
          text: "",
        };
      current.text += (current.text ? " " : "") + text.trim();
      if (!stack.length && !/(?:[:+]|\b(?:and|or))$/.test(current.text)) {
        rows.push(current);
        current = undefined;
      }
    });
  }
  if (current)
    throw Error("Line " + current.line + " · Missing " + stack.at(-1));
  if (!rows.length)
    throw Error("Line 1 · Start with indicator(...) or strategy(...)");
  return { rows, version };
}

// Tokenize Pine-only expression syntax before parsing. Never rewrite a
// keyword, colour or operator embedded in a quoted label.
export function lex(raw: string) {
  const tokens: {
    text: string;
    start: number;
    kind: "string" | "colour" | "identifier" | "other";
  }[] = [];
  let i = 0;
  while (i < raw.length) {
    const start = i,
      c = raw[i++];
    let kind: (typeof tokens)[number]["kind"] = "other";
    if (c === '"' || c === "'") {
      kind = "string";
      while (i < raw.length) {
        const ch = raw[i++];
        if (ch === "\\") i++;
        else if (ch === c) break;
      }
      if (raw[i - 1] !== c) throw Error("Unterminated string");
    } else if (c === "#") {
      kind = "colour";
      while (i < raw.length && /[a-fA-F0-9]/.test(raw[i])) i++;
      if (![7, 9].includes(i - start))
        throw Error("Use six or eight hex digits");
    } else if (/[A-Za-z_]/.test(c)) {
      kind = "identifier";
      while (i < raw.length && /[a-zA-Z0-9_]/.test(raw[i])) i++;
    } else if (
      c === "\x60" ||
      c === "\\" ||
      c === "{" ||
      c === "}" ||
      c === ";" ||
      c === "$" ||
      c === "@" ||
      raw.startsWith("/*", start)
    )
      throw Error("Invalid token in expression at column " + (start + 1));
    tokens.push({ text: raw.slice(start, i), start, kind });
  }
  return tokens;
}
export function expression(raw: string): Expression {
  const normalized = lex(raw)
    .map(({ kind, text }) =>
      kind === "colour"
        ? JSON.stringify(text)
        : text === "and"
          ? "&&"
          : text === "or"
            ? "||"
            : text === "not"
              ? "!"
              : text,
    )
    .join("");
  const root = parseExpressionAt(normalized, 0, {
    ecmaVersion: 2022,
    preserveParens: true,
  });
  if (normalized.slice(root.end).trim())
    throw Error("Unexpected text after expression");
  return root;
}

export function declaration(text: string) {
  const match = text.match(
    /^(?:(varip|var)\s+)?(?:(float|bool|int)\s+)?([a-zA-Z_]\w*)\s*(=|:=|\+=|-=|\*=|\/=|%=)(?![=>])\s*(.+)$/,
  );
  if (!match) return;
  const [, persistent, mode, key, op, value] = match;
  if (op !== "=" && (persistent || mode))
    throw Error("Reassign using the variable name only");
  return {
    key,
    op,
    persistent: !!persistent,
    intrabar: persistent === "varip",
    mode: mode as Mode | undefined,
    value: expression(value),
  };
}

export function functionHeader(text: string) {
  const match = text.match(/^([a-zA-Z_]\w*)\s*\(([^()]*)\)\s*=>\s*(.*)$/);
  if (!match) return;
  const [, name, list, body] = match;
  const params: Parameter[] = [];
  if (list.trim())
    for (const entry of list.split(",")) {
      const m = entry
        .trim()
        .match(
          /^(?:(?:simple|series)\s+)?(?:(float|int|bool)\s+)?([a-zA-Z_]\w*)$/,
        );
      if (!m || params.some((p) => p.name === m[2]))
        throw Error("Expected distinct function parameters");
      params.push({ name: m[2], mode: m[1] as Mode | undefined });
    }
  if (params.length > 16) throw Error("Limit of 16 parameters per function");
  return { name, params, body };
}
