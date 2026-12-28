import { defaults, Pref, symbols, tools } from "./domain";

// Supabase JSONB can return object keys in a different order. Arrays (chart
// order, drawing order and templates) are intentionally order-sensitive.
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (
    !a ||
    !b ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every(
      (key) =>
        Object.hasOwn(b, key) &&
        sameValue(a[key as keyof typeof a], b[key as keyof typeof b]),
    )
  );
}

type Key = keyof Pref;
const units: [string, Key[]][] = [
  ["chart layout and indicators", ["cells", "count", "arrangement"]],
  [
    "theme and background",
    [
      "theme",
      "bg",
      "gridColor",
      "axisColor",
      "crossColor",
      "lineColor",
      "axisBorder",
    ],
  ],
  ["wick colours", ["wick", "downWick", "customWick"]],
  ["border colours", ["border", "downBorder", "customBorder"]],
  ["chart templates", ["looks", "defaultLook"]],
  [
    "templates",
    ["templates", "defaultLayout", "defaultStudy", "defaultDrawing"],
  ],
  ["favourite intervals", ["favFrames"]],
  ["favourite studies", ["favStudies"]],
  ["custom watchlists", ["lists", "activeList"]],
  ["watchlist favourites", ["stars"]],
  ["custom indicator library", ["programs", "links"]],
  ["display name", ["displayName"]],
  ["time zone", ["zone"]],
  [
    "chart synchronization",
    ["syncSymbol", "syncTime", "syncFrame", "syncCross"],
  ],
];
const assigned = new Set<Key>([
  "draw",
  "toolStyles",
  ...units.flatMap(([, keys]) => keys),
]);
for (const key of Object.keys(defaults) as Key[]) {
  if (!assigned.has(key)) units.push([key, [key]]);
}

export function reconcile(
  base: Pref,
  local: Pref,
  cloud: Pref,
  prefer: "local" | "cloud" = "local",
) {
  const conflicts: string[] = [];
  const merged = {
    ...cloud,
    toolStyles: { ...cloud.toolStyles },
    draw: { ...cloud.draw },
  };
  const keepLocal = (name: string, a: unknown, b: unknown, c: unknown) => {
    if (sameValue(b, a) || sameValue(b, c)) return false;
    if (sameValue(c, a)) return true;
    conflicts.push(name);
    return prefer === "local";
  };
  for (const [name, keys] of units) {
    const read = (p: Pref) => keys.map((k) => p[k]);
    if (keepLocal(name, read(base), read(local), read(cloud))) {
      for (const k of keys) Object.assign(merged, { [k]: local[k] });
    }
  }
  for (const tool of tools) {
    if (
      keepLocal(
        tool + " settings",
        base.toolStyles[tool],
        local.toolStyles[tool],
        cloud.toolStyles[tool],
      )
    ) {
      if (local.toolStyles[tool])
        merged.toolStyles[tool] = local.toolStyles[tool];
      else delete merged.toolStyles[tool];
    }
  }
  for (const symbol of symbols) {
    if (
      keepLocal(
        symbol + " drawings",
        base.draw[symbol] || [],
        local.draw[symbol] || [],
        cloud.draw[symbol] || [],
      )
    )
      merged.draw[symbol] = local.draw[symbol] || [];
  }
  return { merged, conflicts };
}
