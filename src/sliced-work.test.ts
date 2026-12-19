import { describe, expect, it, vi } from "vitest";
import { finish, runSliced, WorkCancelled, type Work } from "./sliced-work";
import { groundSurfacePixels, groundSurfacePixelsWork } from "./ground-surface";
import { earthPixels } from "./environment-surface";
import { skyCubemapFaces, skyCubemapFacesWork } from "./sky";
import { lookFor } from "./map-look";
// The classic, narrower Ypres layout these coordinates were written for.
import { classicTrenchMap as trenchMap } from "./classic-trench-map";
import { verdunMap } from "./verdun-map";
import { springOffensiveMap } from "./spring-offensive-map";
import { createHash } from "node:crypto";

function* counting(log: string[]): Work<number> {
  for (let i = 0; i < 5; i++) {
    log.push(`step ${i}`);
    yield i % 2 ? "odd" : "even";
  }
  return 42;
}
const digest = (...parts: Uint8Array[]) => {
  const h = createHash("sha256");
  for (const p of parts) h.update(p);
  return h.digest("hex");
};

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

// Digests recorded from the bakes before they became jobs: slicing must not
// change a single texel.
const recorded = {
  // Spring re-recorded for one layout in every mode (whole and sliced agree).
  spring: "7909dd864e6d5e6d44ffe21bce804d504e8ed4836b18e2d69dec1118bb260270",
  trench: "407b8cf387ded0257592f165ff8ee2f85e2c2ad4e9b2372672f64bb9cc665bc4",
  // Verdun re-recorded with the living Souville woods (whole and sliced agree).
  verdun: "ef1286e0ab4d5f101c21264faebe5afcdf2e7c58c3cb0777cc1352e03670de9b",
  earth: "311f196545004ebe69ddb6015d5755fa39454e7c1a6d262e10145405f9807183",
  chalk: "e3f8d4c931226675ed01150215b471c4342d191eccdee56fbb01c13e76d0570d",
  sky: "e3077d7aba5b8c9e91217ee8e156bd8b199eb034ebfe5fa89a85c42143d941fe",
};
describe("baked textures as jobs", () => {
  it("bake the same ground atlas whole or in slices", async () => {
    const whole = groundSurfacePixels(trenchMap, 128);
    expect(digest(whole.diffuse, whole.normal, whole.gloss)).toBe(recorded.trench);
    const sliced = await runSliced(groundSurfacePixelsWork(verdunMap, 128), { budgetMs: 1 });
    expect(digest(sliced.diffuse, sliced.normal, sliced.gloss)).toBe(recorded.verdun);
    // Spring Offensive's churn grid is baked in slices before the atlas.
    const spring = await runSliced(groundSurfacePixelsWork(springOffensiveMap, 96), { budgetMs: 1 });
    expect(digest(spring.diffuse, spring.normal, spring.gloss)).toBe(recorded.spring);
  }, 60_000);
  it("keep the earth tile and sky faces unchanged", async () => {
    const earth = earthPixels(64);
    expect(digest(earth.diffuse, earth.normal, earth.gloss)).toBe(recorded.earth);
    const chalk = earthPixels(64, true);
    expect(digest(chalk.diffuse, chalk.normal, chalk.gloss)).toBe(recorded.chalk);
    const look = lookFor(trenchMap),
      sun: [number, number, number] = [0.3, 0.8, 0.5];
    expect(digest(...skyCubemapFaces(look, sun, 16, 0.6))).toBe(recorded.sky);
    expect(digest(...(await runSliced(skyCubemapFacesWork(look, sun, 16, 0.6), { budgetMs: 0 })))).toBe(recorded.sky);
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
