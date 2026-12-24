import { describe, expect, it } from "vitest";
import { GpuYardstick } from "./gpu-yardstick";

// A graphics chip that answers a timer query when told to.
function chip() {
  const state = { draws: 0, ready: false, disjoint: false, ns: 1_250_000, deleted: 0 };
  const gl = {
    QUERY_RESULT_AVAILABLE: 1,
    QUERY_RESULT: 2,
    getExtension: () => ({ TIME_ELAPSED_EXT: 3, GPU_DISJOINT_EXT: 4 }),
    createProgram: () => ({}),
    createShader: () => ({}),
    getProgramParameter: () => true,
    getUniformLocation: () => ({}),
    createQuery: () => ({}),
    getQueryParameter: (_: unknown, what: number) => (what === 1 ? state.ready : state.ns),
    getParameter: () => state.disjoint,
    drawArrays: () => state.draws++,
    deleteQuery: () => state.deleted++,
  };
  const canvas = { getContext: () => new Proxy(gl, { get: (o, k) => (k in o ? o[k as keyof typeof o] : () => undefined) }) };
  return { state, canvas: () => canvas };
}

describe("the fixed graphics test", () => {
  const start = () => {
    const { state, canvas } = chip(),
      held: boolean[] = [];
    return { state, held, test: GpuYardstick.make("Apple M3", (on) => held.push(on), canvas)! };
  };
  it("leaves out one picture, works, and gives each answer once", () => {
    const { state, held, test } = start();
    expect(test.step(0)).toBe(-1);
    expect([held, state.draws]).toEqual([[true], 0]);
    expect(test.step(20)).toBe(-1);
    expect([held, state.draws]).toEqual([[true, false], 1]);
    state.ready = true;
    expect(test.step(40)).toBe(1.25);
    expect(test.step(60)).toBe(-1);
    expect([held.length, state.draws]).toEqual([2, 1]);
    test.step(3000);
    test.step(3020);
    expect([held.length, state.draws]).toEqual([4, 2]);
  });
  it("waits for a late answer before it starts another", () => {
    const { state, held, test } = start();
    for (let t = 0; t < 15000; t += 100) test.step(t);
    expect([held, state.draws]).toEqual([[true, false], 1]);
  });
  it("throws away a time the chip does not vouch for, and a time of nothing", () => {
    for (const bad of [{ disjoint: true }, { ns: 0 }]) {
      const { state, test } = start();
      test.step(0);
      test.step(20);
      Object.assign(state, { ready: true, ...bad });
      expect(test.step(40)).toBe(-1);
      expect(state.deleted).toBe(1);
    }
  });
  it("lets the game draw again when the recording ends in the picture left out", () => {
    const { held, test } = start();
    test.step(0);
    test.release();
    test.release();
    expect(held).toEqual([true, false]);
  });
  it("is left out where the processor draws", () => {
    const software = "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)";
    expect(GpuYardstick.make(software, () => {}, chip().canvas)).toBeUndefined();
  });
});
