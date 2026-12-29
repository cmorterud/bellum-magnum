import { describe, expect, it } from "vitest";
import { FrameCost, frameCostRules as rules } from "./frame-cost";

// Answers come two pictures late, as a browser gives them.
function chip(ms: number) {
  const state = { made: 0, live: new Set<object>(), open: false, broken: false, answers: true, frame: 0 };
  const gl = {
    QUERY_RESULT_AVAILABLE: 1,
    QUERY_RESULT: 2,
    createQuery: () => {
      const q = { at: state.frame };
      state.made++;
      state.live.add(q);
      return q;
    },
    deleteQuery: (q: object) => state.live.delete(q),
    beginQuery: () => {
      expect(state.open).toBe(false);
      state.open = true;
    },
    endQuery: () => {
      expect(state.open).toBe(true);
      state.open = false;
    },
    getParameter: () => state.broken,
    getQueryParameter: (q: { at: number }, what: number) => (what === 1 ? state.answers && state.frame - q.at >= 2 : ms * 1e6),
  } as unknown as WebGL2RenderingContext;
  const cost = new FrameCost({ gl }, { TIME_ELAPSED_EXT: 3, GPU_DISJOINT_EXT: 4 });
  const draw = (pictures: number) => {
    for (let i = 0; i < pictures; i++, state.frame++) {
      cost.begin();
      cost.end();
    }
  };
  return { state, cost, draw };
}

describe("what a picture costs the graphics chip", () => {
  it("times nothing until it is asked, then a few pictures only", () => {
    const { state, cost, draw } = chip(12);
    draw(50);
    expect(state.made).toBe(0);
    expect(cost.ask()).toBeUndefined();
    draw(50);
    expect(cost.ask()).toBeCloseTo(12);
    expect(state.made).toBe(rules.pictures);
    expect(state.live.size).toBe(0);
    cost.rest();
    draw(50);
    expect(state.made).toBe(rules.pictures);
    expect(cost.ask()).toBeUndefined();
  });

  it("times a few pictures at a glance, whoever rests meanwhile", () => {
    const { state, cost, draw } = chip(140);
    expect(cost.glance()).toBeUndefined();
    draw(5);
    cost.rest();
    draw(50);
    expect(state.made).toBe(rules.pictures);
    expect(cost.glance()).toBeCloseTo(140);
    expect(new FrameCost({}, null).glance()).toBeUndefined();
  });

  it("leaves out times the browser says are broken", () => {
    const { state, cost, draw } = chip(12);
    cost.ask();
    state.broken = true;
    draw(20);
    expect(cost.ask()).toBeUndefined();
    state.broken = false;
    draw(30);
    expect(cost.ask()).toBeCloseTo(12);
  });

  it("gives up where no answer comes or there is no timer", () => {
    const { state, cost, draw } = chip(12);
    state.answers = false;
    cost.ask();
    draw(rules.patience + 5);
    expect(cost.ask()).toBeNull();
    expect(new FrameCost({}, null).ask()).toBeNull();
  });

  it("reads the profiler build's own time", () => {
    const cost = new FrameCost(
      { gl: {} as WebGL2RenderingContext, gpuProfiler: { enabled: true, frameTime: 9 } },
      { TIME_ELAPSED_EXT: 3, GPU_DISJOINT_EXT: 4 },
    );
    cost.ask();
    for (let i = 0; i < rules.pictures; i++) {
      cost.begin();
      cost.end();
    }
    expect(cost.ask()).toBe(9);
  });
});
