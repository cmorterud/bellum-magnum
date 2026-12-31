import { afterEach, beforeEach, expect, it, vi } from "vitest";

/** The worker on a pretend graphics driver that takes `ms` over each program, one after another. */
async function website(ms: number, parallel = true) {
  let given = 0,
    free = 0;
  const done = new Map<object, number>(),
    listed = Array.from({ length: 30 }, (_, i) => i),
    self: { onmessage?: (e: unknown) => Promise<void>; close(): void } = { close() {} };
  const gl = new Proxy({} as Record<string, unknown>, {
    get: (_, name) =>
      ({
        createProgram: () => ({}),
        getExtension: (name: string) => (name !== "KHR_parallel_shader_compile" || parallel ? { COMPLETION_STATUS_KHR: 1 } : null),
        linkProgram: (program: object) => {
          given++;
          free = Math.max(free, Date.now()) + ms;
          done.set(program, free);
        },
        getProgramParameter: (program: object) => Date.now() >= done.get(program)!,
      })[name as string] ?? (() => ({})),
  });
  vi.stubGlobal("self", self);
  vi.stubGlobal(
    "OffscreenCanvas",
    class {
      getContext = () => gl;
    },
  );
  vi.stubGlobal("fetch", async () => ({ json: async () => ({}) }));
  vi.doMock("./program-list", () => ({ programsOf: () => listed.map(() => ({ vertex: "", fragment: "", attributes: {} })) }));
  vi.resetModules();
  await import("./programs-ahead.worker");
  void self.onmessage!({ data: { map: "verdun", gently: true } });
  await vi.advanceTimersByTimeAsync(6000);
  return { given, waiting: Math.max(0, free - Date.now()) };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("never leaves a slow driver more than two programs behind while someone reads the website", async () => {
  expect((await website(800)).waiting).toBeLessThanOrEqual(1600);
});

it("gives a quick driver all of them", async () => {
  expect(await website(20)).toEqual({ given: 30, waiting: 0 });
});

it("makes none in Firefox, which would only make them all again for the battle", async () => {
  expect((await website(20, false)).given).toBe(0);
});
