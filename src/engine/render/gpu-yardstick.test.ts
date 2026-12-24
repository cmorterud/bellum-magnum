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
  it("works once a second and gives each answer once", () => {
    const { state, canvas } = chip(),
      test = GpuYardstick.make("Apple M3", canvas)!;
    expect(test.step(0)).toBe(-1);
    expect(test.step(500)).toBe(-1);
    expect(state.draws).toBe(1);
    state.ready = true;
    expect(test.step(600)).toBe(1.25);
    expect(test.step(700)).toBe(-1);
    expect(state.draws).toBe(1);
    test.step(1000);
    expect(state.draws).toBe(2);
  });
  it("waits for a late answer before it starts another", () => {
    const { state, canvas } = chip(),
      test = GpuYardstick.make("Apple M3", canvas)!;
    for (let t = 0; t < 5000; t += 100) test.step(t);
    expect(state.draws).toBe(1);
  });
  it("throws away a time the chip itself does not vouch for", () => {
    const { state, canvas } = chip(),
      test = GpuYardstick.make("Apple M3", canvas)!;
    test.step(0);
    Object.assign(state, { ready: true, disjoint: true });
    expect(test.step(20)).toBe(-1);
    expect(state.deleted).toBe(1);
  });
  it("is left out where the processor draws", () => {
    expect(GpuYardstick.make("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)", chip().canvas)).toBeUndefined();
  });
});
