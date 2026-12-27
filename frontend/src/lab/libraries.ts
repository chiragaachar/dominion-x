import type { Expression } from "acorn";
import {
  atLine,
  expression,
  functionHeader,
  statements,
  type Statement,
} from "./pine";
export type LibrarySource = { title: string; source: string };
export const versioned = /^local\/([A-Za-z_]\w{0,39})\/([1-9]\d{0,5})$/;
export function nextLibrary(name: string, items: LibrarySource[]) {
  let revision = 1;
  for (const item of items) {
    const m = versioned.exec(item.title);
    if (m && m[1] === name) revision = Math.max(revision, Number(m[2]) + 1);
  }
  return "local/" + name + "/" + revision;
}
// Local libraries have no ambient variables or host capabilities. Validate
// each exported expression even if the consuming script never calls it.
function pure(node: Expression, names: Set<string>, depth = 0): void {
  if (depth > 48) throw Error("Library expression exceeds nesting limit");
  const visit = (e: Expression) => pure(e, names, depth + 1);
  switch (node.type) {
    case "Identifier":
      if (names.has(node.name)) return;
      break;
    case "Literal":
      if (
        typeof node.value === "boolean" ||
        (typeof node.value === "number" && Number.isFinite(node.value))
      )
        return;
      break;
    case "ParenthesizedExpression":
      return visit(node.expression);
    case "UnaryExpression":
      if (["!", "+", "-"].includes(node.operator)) return visit(node.argument);
      break;
    case "ConditionalExpression":
      visit(node.test);
      visit(node.consequent);
      return visit(node.alternate);
    case "BinaryExpression":
    case "LogicalExpression":
      if (
        node.left.type !== "PrivateIdentifier" &&
        [
          "+",
          "-",
          "*",
          "/",
          "%",
          "==",
          "!=",
          "<",
          "<=",
          ">",
          ">=",
          "&&",
          "||",
        ].includes(node.operator)
      ) {
        visit(node.left);
        return visit(node.right);
      }
      break;
    case "CallExpression": {
      const fn = node.callee;
      if (
        !node.optional &&
        fn.type === "MemberExpression" &&
        !fn.computed &&
        !fn.optional &&
        fn.object.type === "Identifier" &&
        fn.object.name === "math" &&
        fn.property.type === "Identifier"
      ) {
        const key = fn.property.name;
        const count = ["min", "max", "pow", "avg"].includes(key)
          ? 2
          : [
                "floor",
                "round",
                "ceil",
                "abs",
                "sqrt",
                "exp",
                "log",
                "log10",
                "sign",
                "sin",
                "cos",
                "tan",
              ].includes(key)
            ? 1
            : 0;
        if (!count || count !== node.arguments.length) break;
        node.arguments.forEach((v) => {
          if (v.type === "SpreadElement") throw Error("Unsupported spread");
          visit(v);
        });
        return;
      }
    }
  }
  throw Error(
    "Libraries support typed parameters, scalar operators and selected math calls only",
  );
}
export function readLibrary(rows: Statement[], version: number | undefined) {
  const declaration = rows[0].text.match(
    /^library\(\s*["']([a-zA-Z_]\w{0,39})["']\s*\)$/,
  );
  if (!declaration || rows[0].indent || !version || ![5, 6].includes(version))
    throw Error("Use //@version=5 or 6 and library with one quoted identifier");
  if (rows.length < 2 || rows.length > 17)
    throw Error("A library requires 1–16 exported functions");
  const names = new Set<string>();
  const exports = rows.slice(1).map((row) =>
    atLine(row.line, () => {
      const header = row.text.startsWith("export ")
        ? functionHeader(row.text.slice(7).trim())
        : undefined;
      if (
        !header ||
        row.indent ||
        !header.body ||
        names.has(header.name) ||
        header.params.some((p) => !p.mode)
      )
        throw Error(
          "Use unique single-expression exports with typed parameters",
        );
      names.add(header.name);
      pure(expression(header.body), new Set(header.params.map((x) => x.name)));
      return header;
    }),
  );
  return { name: declaration[1], exports };
}
export function imported(line: string, available: LibrarySource[]) {
  const m = line.match(
    /^import\s+(local\/[a-zA-Z_]\w{0,39}\/[1-9]\d{0,5})\s+as\s+([a-zA-Z_]\w*)$/,
  );
  if (!m)
    throw Error(
      "Only private imports of the form import local/Name/1 as alias are supported",
    );
  const [, path, alias] = m,
    match = available.filter((p) => p.title === path);
  if (match.length !== 1)
    throw Error("Private library missing or ambiguous: " + path);
  const { rows, version } = statements(match[0].source);
  const library = readLibrary(rows, version);
  if (library.name !== path.split("/")[1]) throw Error("Library name mismatch");
  return { alias, exports: library.exports };
}
