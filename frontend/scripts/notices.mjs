// Run after npm ci from frontend. Compare against the committed notice in CI.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { strict as assert } from "node:assert";
const read = (f) => readFileSync(f, "utf8");
const lock = JSON.parse(read("package-lock.json")).packages;
const manifest = JSON.parse(read("package.json"));
const editorPackages = Object.keys(manifest.dependencies).filter(
  (x) =>
    x.startsWith("@codemirror/") || x.startsWith("@lezer/") || x === "acorn",
);
const expected = new Map();
function includeEditor(name) {
  if (expected.has(name)) return;
  const key = "node_modules/" + name;
  const item = lock[key];
  assert.equal(item?.license, "MIT", "Review editor license for " + name);
  expected.set(name, "MIT");
  for (const dep of Object.keys(item.dependencies ?? {})) {
    assert.ok(
      !lock[key + "/node_modules/" + dep],
      "Review nested dependency " + dep,
    );
    includeEditor(dep);
  }
}
for (const name of editorPackages) includeEditor(name);
const editorCount = expected.size;
for (const name of [
  "next",
  "react",
  "react-dom",
  "scheduler",
  "styled-jsx",
  "iceberg-js",
  "@next/env",
  "@supabase/supabase-js",
  "@supabase/auth-js",
  "@supabase/functions-js",
  "@supabase/phoenix",
  "@supabase/postgrest-js",
  "@supabase/realtime-js",
  "@supabase/storage-js",
])
  expected.set(name, "MIT");
for (const name of ["@fontsource-variable/inter", "@fontsource/ibm-plex-mono"])
  expected.set(name, "OFL-1.1");
expected.set("lucide-react", "ISC");
expected.set("lightweight-charts", "Apache-2.0");
expected.set("@swc/helpers", "Apache-2.0");
expected.set("tslib", "0BSD");
for (const name of Object.keys(manifest.dependencies))
  assert.ok(expected.has(name), "Review notices for " + name);
const entries = [
  "Dominion X · Open-source components",
  "TradingView Lightweight Charts™ v" +
    lock["node_modules/lightweight-charts"].version +
    ". Copyright (c) 2026 TradingView, Inc.\nhttps://www.tradingview.com/",
];
for (const name of [...expected.keys()].sort()) {
  const key = "node_modules/" + name;
  const { license, version } = lock[key];
  assert.equal(license, expected.get(name), name);
  const file = readdirSync(key).find((x) => /^license(\.md|\.txt)?$/i.test(x));
  assert.ok(file, "License text missing for " + name);
  entries.push(
    name +
      " " +
      version +
      " · " +
      license +
      "\n\n" +
      read(key + "/" + file).trim(),
  );
}
const terms = read("node_modules/react/LICENSE").split(
  "Permission is hereby",
)[1];
assert.ok(terms);
for (const name of ["client-only", "fancy-canvas"]) {
  const pkg = JSON.parse(read("node_modules/" + name + "/package.json"));
  assert.equal(pkg.license, "MIT");
  entries.push(
    name +
      " " +
      pkg.version +
      " · MIT\n" +
      (pkg.author
        ? "Author listed in package metadata · " + pkg.author
        : pkg.homepage) +
      "\n\nPermission is hereby" +
      terms.trimEnd(),
  );
}
const notice = entries.join("\n\n").replace(/[ \t\r]+$/gm, "") + "\n";
const path = "public/component-licenses.txt";
if (process.argv.includes("--write")) writeFileSync(path, notice);
assert.ok(
  read(path) === notice,
  "Review and refresh notices using node scripts/notices.mjs --write",
);
console.log(
  "Verified " +
    editorCount +
    " MIT editor/parser packages and " +
    (expected.size + 2) +
    " total component notices.",
);
