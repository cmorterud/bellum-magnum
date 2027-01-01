// Long jobs written as generators, so the page can stay responsive while they
// run. A job yields wherever it is safe to stop for a moment; `finish` runs it
// straight through (tests, tools, a mid-match rebuild), and `runSliced` runs it
// in short slices with the browser free to paint, scroll and take clicks in
// between. Either way the job does exactly the same work in the same order,
// so its result does not depend on how it was run.
// A job may yield anything; a string names the stage it just worked on, and a
// promise (work running elsewhere, such as a worker) makes runSliced wait for
// it with the page free. `finish` runs on past a promise, so a job that yields
// one must cope with the awaited work not being there yet.
export type Work<T = void> = Generator<unknown, T, void>;

export function finish<T>(work: Work<T>): T {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

// Hands the main thread back to the browser for a moment, as an ordinary
// task: input, painting, timers and network callbacks all get their turn
// before the job continues. (scheduler.yield would put the job ahead of
// timers and network callbacks, starving them for the whole build.) A
// message-channel task avoids the 4 ms clamp that nested timers get.
export function yieldToBrowser(): Promise<void> {
  if (typeof MessageChannel === "undefined") return new Promise((done) => setTimeout(done));
  return new Promise((done) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      done();
    };
    channel.port2.postMessage(null);
  });
}

/** Set while a page works behind another that somebody is reading: shorter slices, in the moments the browser has to spare. */
export const behind = { on: false, budgetMs: 10 };
const toSpare = (): Promise<void> =>
  new Promise((done) => {
    if (typeof requestIdleCallback === "function") requestIdleCallback(() => done(), { timeout: 60 });
    else setTimeout(done, 8);
  });

export interface SliceOptions {
  // Milliseconds of work per slice before handing the thread back.
  budgetMs?: number;
  now?: () => number;
  pause?: () => Promise<void>;
  // Called after each slice with the label the job last yielded, if any.
  onSlice?: (label: string | undefined) => void;
  // Called for each step that alone took longer than `slowMs`.
  onSlowStep?: (label: string | undefined, ms: number) => void;
  slowMs?: number;
  // Called after each slice with how long it worked: not the pauses, nor what it waited for.
  onWorked?: (ms: number) => void;
  // Stops the job between steps (the job's generator is closed).
  cancelled?: () => boolean;
}

export class WorkCancelled extends Error {
  constructor() {
    super("Sliced work cancelled");
  }
}

export async function runSliced<T>(work: Work<T>, options: SliceOptions = {}): Promise<T> {
  const {
    budgetMs = 8,
    now = () => performance.now(),
    pause = () => (behind.on ? toSpare() : yieldToBrowser()),
    onSlice,
    onSlowStep,
    slowMs = 50,
    onWorked,
    cancelled,
  } = options;
  let label: string | undefined;
  for (;;) {
    const sliceStart = now();
    for (;;) {
      if (cancelled?.()) {
        work.return(undefined as T);
        throw new WorkCancelled();
      }
      const stepStart = onSlowStep ? now() : 0;
      const step = work.next();
      if (onSlowStep) {
        const ms = now() - stepStart;
        if (ms > slowMs) onSlowStep(step.done ? "done" : typeof step.value === "string" ? step.value : label, ms);
      }
      if (step.done) {
        onWorked?.(now() - sliceStart);
        onSlice?.(label);
        return step.value;
      }
      if (typeof step.value === "string") label = step.value;
      else if (step.value instanceof Promise) {
        onWorked?.(now() - sliceStart);
        await step.value;
        break;
      }
      const worked = now() - sliceStart;
      if (worked >= (behind.on ? Math.min(budgetMs, behind.budgetMs) : budgetMs)) {
        onWorked?.(worked);
        break;
      }
    }
    onSlice?.(label);
    await pause();
  }
}
