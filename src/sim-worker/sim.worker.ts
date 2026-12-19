// The worker that runs a solo battle's simulation off the page's thread.
//
// This entry holds nothing but a dynamic import of the code that does the
// work (worker-main.ts). With the code here, Rollup hoisted the modules the
// battlefield chunks share into this file, so those chunks imported the
// worker's own script; Safari loads a module worker's script a second time
// when a chunk imports it, and the second copy took over onmessage with no
// battle, dropping every tick (the countdown froze at 3 in production,
// 2026-12-19). tools/check-worker-chunks.mjs keeps any chunk from importing
// a worker entry again.
import type { PageMessage, WorkerMessage } from "./protocol";

const scope = self as unknown as {
  postMessage(message: WorkerMessage): void;
  onmessage: ((e: MessageEvent<PageMessage>) => void) | null;
};
// Messages that arrive before the code does wait for it.
const waiting: MessageEvent<PageMessage>[] = [];
scope.onmessage = (e) => void waiting.push(e);
import("./worker-main").then(
  ({ handle }) => {
    scope.onmessage = handle;
    for (const e of waiting.splice(0)) handle(e);
  },
  (error) => {
    const refuse = (e: MessageEvent<PageMessage>) => {
      if (e.data.type === "start") scope.postMessage({ type: "ready", ok: false, reason: `worker code failed to load: ${String(error)}` });
      else scope.postMessage({ type: "error", message: `worker code failed to load: ${String(error)}` });
    };
    scope.onmessage = refuse;
    for (const e of waiting.splice(0)) refuse(e);
  },
);
