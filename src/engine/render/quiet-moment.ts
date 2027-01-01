import type * as pc from "playcanvas";
import type { Work } from "../sliced-work";

// Work that asks the graphics driver a question (did this program link? is the
// canvas resized?) blocks the page until the browser has run every command
// queued before it. Asked in the middle of drawing, that is the whole frame:
// 8-34 ms for a canvas resize and up to 160 ms for a burst of new shaders on
// an M3 (2026-12-20 trace). Asked when the queue is empty it costs next to
// nothing. So such work waits here for a quiet moment: a fence marks the end
// of what was queued, and the work runs at the start of the first frame that
// finds the fence passed. A busy GPU may never go quiet, so nothing waits
// longer than `patience` frames.
//
// Firefox has no KHR_parallel_shader_compile: it can't say whether a program is
// done, and asking blocks the page until it and all before it are. Its battles
// began with 5 to 14 s of nothing for that (2026-12-31). So there each program
// gets a fence of its own behind it, and nobody asks before that has passed.

export const quietRules = {
  // Frames a job waits at most for the queue to empty.
  patience: 20,
  // Shader programs finished in one frame while waiting ones remain, ms.
  shaderBudgetMs: 3,
  // The same once the graphics card was away: every program is made again, and
  // nothing is seen until the last passes have theirs.
  hurriedBudgetMs: 30,
};

type Impl = {
  isLinked(device: unknown): boolean;
  finalize(device: unknown, shader: unknown): boolean;
};
export type PendingShader = { ready: boolean; failed: boolean; impl: Impl };
type Fence = { passed(): boolean; drop(): void };

export class QuietMoment {
  private fence?: Fence;
  private waited = 0;
  private resize?: () => void;
  private shaders = new Set<PendingShader>();
  /** Behind each waiting program, where the driver can't say when it is done. */
  private behind = new Map<PendingShader, Fence>();
  /** Programs wait for `settle`, however long: behind a loading cover, where the
   * queue is full of uploads and each question holds the page up. */
  holding = false;
  private hurried = false;
  /** Whether programs have come since `hurry`. */
  private seen = false;
  constructor(
    private device: { isContextLost?(): boolean },
    private makeFence: () => Fence | undefined,
    private now: () => number = () => performance.now(),
    private rules = quietRules,
    /** The driver says when a program is done (KHR_parallel_shader_compile). */
    readonly tells = true,
  ) {}
  get waiting() {
    return !!this.resize || this.shaders.size > 0;
  }
  /** Programs the driver is still at. */
  get programs() {
    return this.shaders.size;
  }
  /** The graphics card is back: what waits is finished as fast as the driver has it, quiet or not, until nothing waits. */
  hurry() {
    // Fences from before went with the card.
    this.fence = undefined;
    this.behind.clear();
    this.hurried = true;
    this.seen = false;
  }
  // Runs once, at the next quiet moment; a newer resize replaces an older one.
  later(resize: () => void) {
    this.resize = resize;
  }
  // A program being compiled in the background: its draws are skipped until a
  // quiet moment finds it linked.
  watch(shader: PendingShader) {
    if (shader.ready || shader.failed || this.shaders.has(shader)) return;
    this.shaders.add(shader);
    this.seen = true;
    const fence = this.tells ? undefined : this.makeFence();
    if (fence) this.behind.set(shader, fence);
    // The engine would finish a linked program in the middle of the draw.
    shader.impl.isLinked = () => false;
  }
  // The end of a frame's commands.
  frameEnd() {
    if (this.waiting && !this.fence) this.fence = this.makeFence();
  }
  // The start of a frame, before anything is queued.
  frameStart() {
    if (!this.waiting) {
      if (this.seen) this.hurried = false;
      this.dropFence();
      return;
    }
    if (this.holding && !this.resize) return;
    const forced = ++this.waited > this.rules.patience || this.hurried;
    // Without a fence (none could be made yet) only patience decides.
    if (!forced && !this.fence?.passed()) return;
    this.dropFence();
    this.waited = 0;
    const resize = this.resize;
    this.resize = undefined;
    resize?.();
    if (this.holding) return;
    const start = this.now(),
      budget = this.hurried ? this.rules.hurriedBudgetMs : this.rules.shaderBudgetMs;
    for (const shader of this.shaders) if (this.finish(shader) && this.now() - start > budget) break;
  }
  // Every program still waiting, or the next `most`, one a step, while nothing is being drawn (behind the loading cover).
  *settle(most = Infinity): Work {
    let left = most;
    while (this.shaders.size && left > 0) {
      let some = false;
      for (const shader of this.shaders)
        if (this.finish(shader)) {
          some = true;
          yield;
          if (--left <= 0) return;
        }
      // The driver is still at the rest.
      if (!some) yield new Promise((done) => setTimeout(done, 4));
    }
  }
  private finish(shader: PendingShader) {
    // The card is away (graphics-reset.ts): there is no program to ask about until it is back.
    if (this.device.isContextLost?.()) {
      // Its fences went with it.
      this.behind.clear();
      return false;
    }
    if (this.behind.get(shader)?.passed() === false) return false;
    const linked = Object.getPrototypeOf(shader.impl).isLinked as Impl["isLinked"];
    if (!shader.ready && !shader.failed) {
      if (!linked.call(shader.impl, this.device)) return false;
      if (!shader.impl.finalize(this.device, shader)) shader.failed = true;
    }
    this.release(shader);
    return true;
  }
  private release(shader: PendingShader) {
    this.shaders.delete(shader);
    this.behind.get(shader)?.drop();
    this.behind.delete(shader);
    delete (shader.impl as Partial<Impl>).isLinked;
  }
  private dropFence() {
    this.fence?.drop();
    this.fence = undefined;
  }
}

/** Settles once the graphics card has done everything queued so far, or once nobody has time to wait (`patient`). */
export async function allDrawn(device: pc.GraphicsDevice, patient = () => true, longestMs = 20_000) {
  const fence = glFence(device);
  if (!fence) return;
  for (const until = performance.now() + longestMs; !fence.passed() && patient() && performance.now() < until; )
    await new Promise((done) => setTimeout(done, 16));
  fence.drop();
}

// A WebGL fence behind everything queued so far.
export function glFence(device: pc.GraphicsDevice): Fence | undefined {
  const gl = (device as unknown as { gl?: WebGL2RenderingContext }).gl;
  if (!gl || gl.isContextLost()) return undefined;
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!sync) return undefined;
  gl.flush();
  return {
    passed: () => gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.SIGNALED,
    drop: () => gl.deleteSync(sync),
  };
}
