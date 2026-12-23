import { compile } from "./script";
import { simulate } from "./simulation";
import type { Request } from "./jobs";
self.onmessage = ({ data }: { data: Request }) => {
  try {
    const { signals, ...program } = compile(data.source, data.bars);
    const report =
      data.settings && program.kind === "strategy"
        ? simulate(data.bars, signals, data.settings)
        : undefined;
    self.postMessage({ ...program, report });
  } catch (e) {
    self.postMessage({
      error: e instanceof Error ? e.message : "Script failed",
    });
  }
};
self.postMessage({ ready: true });
