// The worker that reshapes the ground after a shell, off the page's thread.
//
// Nothing but a dynamic import, like src/sim-worker/sim.worker.ts, which says
// why: no chunk may import a worker's entry script.
import type { GroundRequest } from "./protocol";

const scope = self as unknown as { onmessage: ((e: MessageEvent<GroundRequest>) => void) | null };
// Messages that arrive before the code does wait for it.
const waiting: MessageEvent<GroundRequest>[] = [];
scope.onmessage = (e) => void waiting.push(e);
import("./worker-main").then(
  ({ handle }) => {
    scope.onmessage = handle;
    for (const e of waiting.splice(0)) handle(e);
  },
  (error) => {
    // Thrown outside the promise, so that the page's onerror hears of it.
    setTimeout(() => {
      throw error;
    });
  },
);
