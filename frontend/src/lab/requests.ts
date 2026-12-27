import type { Expression } from "acorn";
import { marketFor, type Market, type Field, type Query } from "./context";

export function resolveRequest(
  arg: (key: string) => Expression | undefined,
  chart: Market,
  line: number,
  scalar: (e: Expression) => number,
): Query {
  function key(e?: Expression) {
    if (
      e?.type === "MemberExpression" &&
      !e.computed &&
      !e.optional &&
      e.object.type === "Identifier" &&
      e.property.type === "Identifier"
    )
      return e.object.name + "." + e.property.name;
    return "";
  }
  function choice(e: Expression | undefined, local: string[]) {
    if (e?.type === "Literal" && typeof e.value === "string") return e.value;
    if (e && local.includes(key(e))) return "";
    throw Error(
      "Specify a literal Exness symbol and Pine interval, or use the chart context",
    );
  }
  const market = marketFor(
    choice(arg("symbol"), ["syminfo.ticker", "syminfo.tickerid"]),
    choice(arg("timeframe"), ["timeframe.period"]),
    chart,
  );
  if (arg("lookahead") && key(arg("lookahead")) !== "barmerge.lookahead_off")
    throw Error("Only lookahead_off is allowed for confirmed requests");
  if (
    arg("gaps") &&
    !["barmerge.gaps_off", "barmerge.gaps_on"].includes(key(arg("gaps")))
  )
    throw Error("Use barmerge.gaps_on or barmerge.gaps_off");
  let node = arg("expression"),
    offset = 0,
    length = 1,
    average: Query["average"];
  if (
    node?.type === "MemberExpression" &&
    node.computed &&
    !node.optional &&
    node.property.type !== "PrivateIdentifier" &&
    node.object.type !== "Super"
  ) {
    offset = scalar(node.property);
    if (!Number.isInteger(offset) || offset < 0 || offset > 5000)
      throw Error("Invalid request history offset");
    node = node.object;
  }
  if (
    node?.type === "CallExpression" &&
    !node.optional &&
    node.callee.type !== "Super"
  ) {
    const f = key(node.callee);
    const [source, n] = node.arguments;
    if (
      (f !== "ta.sma" && f !== "ta.ema") ||
      node.arguments.length !== 2 ||
      source.type === "SpreadElement" ||
      n.type === "SpreadElement"
    )
      throw Error("Requests support a price source, ta.sma or ta.ema");
    average = f;
    length = scalar(n);
    if (!Number.isInteger(length) || length < 1 || length > 500)
      throw Error("Request length must be 1–500");
    node = source;
  }
  if (
    node?.type !== "Identifier" ||
    ![
      "open",
      "high",
      "low",
      "close",
      "volume",
      "hl2",
      "hlc3",
      "ohlc4",
    ].includes(node.name)
  )
    throw Error("Use a supported price source in request.security");
  return {
    ...market,
    field: node.name as Field,
    offset,
    length,
    average,
    line,
    gaps: key(arg("gaps")) === "barmerge.gaps_on",
  };
}
