import { describe, expect, it } from "vitest";
import { GpuYardstick } from "./gpu-yardstick";

// A graphics chip on a clock of its own: work queues up, reading a pixel waits for it.
function chip(workMs = 3) {
  const state = { draws: 0, clock: 0, queued: 0 };
  const gl = {
    createProgram: () => ({}),
    createShader: () => ({}),
    getProgramParameter: () => true,
    getUniformLocation: () => ({}),
    drawArrays: () => {
      state.draws++;
      state.queued += workMs;
    },
    readPixels: () => {
      state.clock += state.queued;
      state.queued = 0;
    },
  };
  const canvas = { getContext: () => new Proxy(gl, { get: (o, k) => (k in o ? o[k as keyof typeof o] : () => undefined) }) };
  return { state, canvas: () => canvas };
}

describe("the fixed graphics test", () => {
  const start = () => {
    const { state, canvas } = chip(),
      held: boolean[] = [];
    const test = GpuYardstick.make(
      "Apple M3",
      (on) => held.push(on),
      canvas,
      undefined,
      () => state.clock,
    )!;
    return { state, held, test };
  };
  it("leaves out one picture, then works, every three seconds", () => {
    const { state, held, test } = start();
    expect(test.step(0)).toBe(-1);
    expect([held, state.draws]).toEqual([[true], 1]);
    expect(test.step(20)).toBe(3);
    expect([held, state.draws]).toEqual([[true, false], 2]);
    expect(test.step(40)).toBe(-1);
    expect(test.step(3000)).toBe(-1);
    expect(test.step(3020)).toBe(3);
    expect([held.length, state.draws]).toEqual([4, 3]);
  });
  it("does not count what is left of the game's last picture", () => {
    const { state, test } = start();
    test.step(0);
    state.queued = 12;
    expect(test.step(20)).toBe(3);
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
