import type { Bar } from "../domain";
import type { Compiled } from "./script";
import type { Report, Settings } from "./simulation";
export type Request = { source: string; bars: Bar[]; settings?: Settings };
export type Result = Omit<Compiled, "signals"> & { report?: Report };
export function run(
  job: Request,
  done: (r: Result) => void,
  fail: (message: string) => void,
) {
  let worker: Worker;
  try {
    worker = new Worker(new URL("./compute.worker.ts", import.meta.url));
  } catch {
    fail("This browser could not open the calculation worker.");
    return () => {};
  }
  const stop = () => {
    clearTimeout(timer);
    worker.onmessage = null;
    worker.onerror = null;
    worker.terminate();
  };
  const timer = setTimeout(() => {
    stop();
    fail("Execution limit reached. Simplify your calculation.");
  }, 4000);
  worker.onmessage = (e) => {
    stop();
    if (e.data.error) fail(e.data.error);
    else done(e.data);
  };
  worker.onerror = (e) => {
    e.preventDefault();
    stop();
    fail("Calculation worker unavailable");
  };
  worker.postMessage(job);
  return stop;
}
