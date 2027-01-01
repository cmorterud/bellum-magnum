import { describe, expect, it, vi } from "vitest";
import { finish, runSliced, WorkCancelled, type Work } from "./sliced-work";

function* counting(log: string[]): Work<number> {
  for (let i = 0; i < 5; i++) {
    log.push(`step ${i}`);
    yield i % 2 ? "odd" : "even";
  }
  return 42;
}

describe("sliced work", () => {
  it("runs a job straight through or in slices with the same result", async () => {
    const straight: string[] = [],
      sliced: string[] = [];
    expect(finish(counting(straight))).toBe(42);
    let clock = 0,
      pauses = 0;
    const result = await runSliced(counting(sliced), {
      budgetMs: 2,
      now: () => clock++,
      pause: async () => {
        pauses++;
      },
    });
    expect(result).toBe(42);
    expect(sliced).toEqual(straight);
    // Each step advances the fake clock past the budget, so the job paused between steps.
    expect(pauses).toBeGreaterThanOrEqual(2);
  });
  it("reports stages and slow steps", async () => {
    const stages: (string | undefined)[] = [],
      slow: string[] = [];
    let clock = 0;
    await runSliced(counting([]), {
      budgetMs: 1000,
      now: () => (clock += 10),
      pause: async () => {},
      onSlice: (stage) => stages.push(stage),
      onSlowStep: (stage) => slow.push(stage ?? ""),
      slowMs: 5,
    });
    expect(stages.at(-1)).toBe("even");
    expect(slow).toContain("odd");
  });
  it("counts the work alone: no pauses, and nothing it waits for", async () => {
    let clock = 0,
      worked = 0;
    function* job(): Work {
      for (let i = 0; i < 4; i++) {
        clock += 10;
        yield "step";
      }
      yield new Promise<void>((done) => {
        clock += 500;
        done();
      });
      clock += 7;
    }
    await runSliced(job(), {
      budgetMs: 15,
      now: () => clock,
      pause: async () => void (clock += 1000),
      onWorked: (ms) => (worked += ms),
    });
    expect(worked).toBe(547);
  });
  it("stops between steps once cancelled and closes the job", async () => {
    const log: string[] = [];
    let stop = false,
      closed = false;
    function* job(): Work {
      try {
        for (let i = 0; i < 10; i++) {
          log.push(String(i));
          if (i === 2) stop = true;
          yield;
        }
      } finally {
        closed = true;
      }
    }
    await expect(runSliced(job(), { budgetMs: 0, pause: async () => {}, cancelled: () => stop })).rejects.toBeInstanceOf(WorkCancelled);
    expect(log).toEqual(["0", "1", "2"]);
    expect(closed).toBe(true);
  });
  it("hands the thread back between slices", async () => {
    vi.useRealTimers();
    let timerRan = false;
    setTimeout(() => {
      timerRan = true;
    });
    // Long enough for a busy CI runner, which can hold a 0 ms timer back for
    // tens of milliseconds, to reach its timer phase between slices.
    function* long(): Work {
      const end = performance.now() + 250;
      while (performance.now() < end && !timerRan) yield;
    }
    await runSliced(long(), { budgetMs: 4 });
    expect(timerRan).toBe(true);
  });
});

describe("work that waits on a worker", () => {
  it("runSliced waits for a yielded promise; finish runs past it", async () => {
    let arrived = false;
    const job = function* (): Work<boolean> {
      yield new Promise<void>((done) =>
        setTimeout(() => {
          arrived = true;
          done();
        }, 20),
      );
      return arrived;
    };
    expect(await runSliced(job())).toBe(true);
    arrived = false;
    expect(finish(job())).toBe(false);
  });
});
