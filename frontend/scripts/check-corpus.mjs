// Optional offline smoke test. Point only at the public fixtures in the
// pinned local checkouts listed in docs/PINE_COMPATIBILITY.md. No third-party
// JS or compiler is imported, no test sources are written to the repository.
import { compilePine } from "../src/lab/script.ts";
import fs from "node:fs";
import path from "node:path";
if (!process.argv[2])
  throw Error("Pass the parent directory of both pinned checkouts");
const totals = { eligible: 0, compiled: 0, ran: 0 };
const data = Array.from({ length: 256 }, (_, i) => {
  const close = 10 + Math.cos(i / 7) + i / 500;
  return {
    time: 1704067200 + i * 60,
    high: close + 1,
    low: close - 1,
    open: close + Math.sin(i / 10),
    close,
    volume: 40 + (i % 7),
  };
});
const groups = [
  ["community", "pine-transpiler/tests/corpus/community"],
  ["fixtures", "pine-transpiler/tests/corpus/fixtures"],
  ...[2, 3, 4, 5].map((v) => [
    "docs" + v,
    "OpenPineScript/examples/v" + v + "/tradingview-docs",
  ]),
  ["parity", "OpenPineScript/conformance/v5/parity"],
  ["golden6", "OpenPineScript/conformance/v6/golden"],
];
for (const [group, root] of groups) {
  const dir = path.join(process.argv[2], root);
  const files = fs
    .readdirSync(dir, { recursive: true })
    .filter((f) => f.endsWith(".pine"));
  const seen = new Set(),
    counts = {},
    failure = {};
  let ok = 0,
    ran = 0,
    signals = 0,
    finite = 0,
    noWarning = 0;
  for (const file of files) {
    const filePath = path.join(dir, file);
    const stat = fs.lstatSync(filePath);
    if (!stat.isFile() || stat.size > 2000000)
      throw Error("Expected small regular source files");
    const source = fs.readFileSync(filePath, "utf8");
    if (
      !/^\s*(?:study|indicator|strategy|library)\s*\(/m.test(source) ||
      seen.has(source)
    )
      continue;
    seen.add(source);
    const v = source.match(/\/\/@version\s*=\s*(\d+)/)?.[1] || "?";
    counts[v] ??= [0, 0];
    counts[v][0]++;
    try {
      const program = compilePine(source, { symbol: "XAUUSD", frame: "1m" });
      ok++;
      counts[v][1]++;
      const result = program.run(data);
      ran++;
      if (result.signals.some((s) => s.when.some(Boolean))) signals++;
      if (result.plots.some((p) => p.values.some(Number.isFinite))) finite++;
      if (!result.info.warnings.length) noWarning++;
    } catch (err) {
      const k = (err.message || "")
        .replace(/^Line \d+ · /, "")
        .split(" ")
        .slice(0, 2)
        .join(" ");
      failure[k] = (failure[k] || 0) + 1;
    }
  }
  totals.eligible += seen.size;
  totals.compiled += ok;
  totals.ran += ran;
  console.log(group, {
    total: files.length,
    eligible: seen.size,
    ok,
    ran,
    finite,
    signals,
    noWarning,
    counts,
    common: Object.entries(failure)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3),
  });
}
console.log(totals);
