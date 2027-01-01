import { describe, expect, it, vi } from "vitest";
import { finish } from "../sliced-work";
import { QuietMoment, quietRules, type PendingShader } from "./quiet-moment";

class Impl {
  linked = false;
  isLinked() {
    return this.linked;
  }
  finalize = vi.fn((_device: unknown, shader: unknown) => {
    (shader as PendingShader).ready = true;
    return true;
  });
}
const program = (linked = true) => {
  const impl = new Impl();
  impl.linked = linked;
  return { ready: false, failed: false, impl };
};
function setUp() {
  const queue = { empty: false, fences: 0, clock: 0 };
  const quiet = new QuietMoment(
    {},
    () => {
      queue.fences++;
      return { passed: () => queue.empty, drop: () => {} };
    },
    () => queue.clock,
  );
  const frame = () => {
    quiet.frameStart();
    quiet.frameEnd();
  };
  return { queue, quiet, frame };
}

describe("quiet moment", () => {
  it("asks nothing about a program while the graphics card is away", () => {
    const device = { away: true, isContextLost: () => device.away },
      quiet = new QuietMoment(device, () => undefined),
      shader = program(),
      asked = vi.spyOn(shader.impl, "finalize");
    quiet.watch(shader);
    const frames = () => {
      for (let i = 0; i <= quietRules.patience; i++) quiet.frameStart();
    };
    frames();
    expect(asked).not.toHaveBeenCalled();
    device.away = false;
    frames();
    expect(shader.ready).toBe(true);
  });

  it("finishes programs on every frame once the graphics card is back, though the queue is never empty, until none wait", () => {
    const { quiet, frame } = setUp(),
      after = [program(), program()],
      later = program();
    quiet.hurry();
    frame();
    for (const shader of after) quiet.watch(shader);
    frame();
    expect(after.every((shader) => shader.ready)).toBe(true);
    frame();
    quiet.watch(later);
    frame();
    expect(later.ready).toBe(false);
  });

  it("resizes only once the queue has emptied, with the newest request", () => {
    const { queue, quiet, frame } = setUp();
    const first = vi.fn(),
      second = vi.fn();
    quiet.later(first);
    quiet.frameEnd();
    frame();
    quiet.later(second);
    frame();
    expect(second).not.toHaveBeenCalled();
    queue.empty = true;
    frame();
    frame();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    expect(quiet.waiting).toBe(false);
  });

  it("keeps a linked program out of the draw until the queue is empty, then finishes it", () => {
    const { queue, quiet, frame } = setUp();
    const shader = program();
    quiet.watch(shader);
    expect(shader.impl.isLinked()).toBe(false);
    quiet.frameEnd();
    frame();
    expect(shader.ready).toBe(false);
    queue.empty = true;
    frame();
    expect(shader.ready).toBe(true);
    expect(shader.impl.isLinked()).toBe(true);
  });

  it("leaves a program that is still compiling alone", () => {
    const { queue, quiet, frame } = setUp();
    const shader = program(false);
    quiet.watch(shader);
    queue.empty = true;
    for (let i = 0; i < 5; i++) frame();
    expect(shader.impl.finalize).not.toHaveBeenCalled();
    shader.impl.linked = true;
    frame();
    frame();
    expect(shader.ready).toBe(true);
  });

  it("spreads a burst of programs over frames", () => {
    const { queue, quiet, frame } = setUp();
    const shaders = [program(), program(), program()];
    for (const shader of shaders) {
      shader.impl.finalize.mockImplementation((_device, s) => {
        queue.clock += quietRules.shaderBudgetMs + 1;
        (s as PendingShader).ready = true;
        return true;
      });
      quiet.watch(shader);
    }
    queue.empty = true;
    quiet.frameEnd();
    frame();
    expect(shaders.filter((s) => s.ready)).toHaveLength(1);
    frame();
    frame();
    expect(shaders.every((s) => s.ready)).toBe(true);
  });

  it("does not wait for ever on a GPU that is never idle", () => {
    const { quiet, frame } = setUp();
    const shader = program(),
      resize = vi.fn();
    quiet.watch(shader);
    quiet.later(resize);
    for (let i = 0; i <= quietRules.patience; i++) frame();
    expect(resize).toHaveBeenCalledTimes(1);
    expect(shader.ready).toBe(true);
  });

  it("leaves every program for the end while it is held, but not a resize", () => {
    const { queue, quiet, frame } = setUp();
    const shader = program(),
      resize = vi.fn();
    quiet.holding = true;
    quiet.watch(shader);
    queue.empty = true;
    for (let i = 0; i <= quietRules.patience + 1; i++) frame();
    expect(shader.impl.finalize).not.toHaveBeenCalled();
    quiet.later(resize);
    frame();
    frame();
    expect(resize).toHaveBeenCalledTimes(1);
    expect(shader.ready).toBe(false);
    finish(quiet.settle());
    expect(shader.ready).toBe(true);
    expect(quiet.waiting).toBe(false);
  });

  it("takes up a few at a time when asked to", () => {
    const { queue, quiet } = setUp();
    const shaders = [program(), program(), program()];
    for (const shader of shaders) quiet.watch(shader);
    queue.empty = true;
    finish(quiet.settle(2));
    expect(shaders.map(({ ready }) => ready)).toEqual([true, true, false]);
    finish(quiet.settle(2));
    expect(quiet.programs).toBe(0);
  });

  it("makes no fence when nothing waits", () => {
    const { queue, frame } = setUp();
    for (let i = 0; i < 10; i++) frame();
    expect(queue.fences).toBe(0);
  });

  it("never asks early where the driver can't say when a program is done", () => {
    const made: { done: boolean; drop: ReturnType<typeof vi.fn> }[] = [],
      fence = () => {
        const own = { done: false, drop: vi.fn() };
        made.push(own);
        return { passed: () => own.done, drop: own.drop };
      },
      quiet = new QuietMoment({}, fence, () => 0, quietRules, false),
      first = program(),
      second = program();
    quiet.watch(first);
    quiet.watch(second);
    // However long the battle has gone on without them.
    for (let i = 0; i < 3 * quietRules.patience; i++) {
      quiet.frameEnd();
      quiet.frameStart();
    }
    expect(first.impl.finalize).not.toHaveBeenCalled();
    made[0].done = true;
    for (let i = 0; i <= quietRules.patience; i++) quiet.frameStart();
    expect([first.ready, second.ready]).toEqual([true, false]);
    expect(made[0].drop).toHaveBeenCalledTimes(1);
    made[1].done = true;
    finish(quiet.settle());
    expect(quiet.programs).toBe(0);
  });
});
