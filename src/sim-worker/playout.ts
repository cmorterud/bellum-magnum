// When a solo battle runs in the worker (src/sim-worker/client.ts), the
// page's ticks arrive a few milliseconds after the frame that sent their
// inputs, and not always on the same frame. The frame loop's accumulator
// counts ticks sent, not ticks come back, so drawing at its alpha put the
// screen just past a tick the page didn't have yet: it showed the previous
// tick, then jumped a whole one when the result landed, and the view shook
// back and forth by a stride's worth at a sprint. This clock runs the screen
// at the frame's own pace across the ticks that have come back, and eases its
// rate so on average it sits half a tick behind the newest.

/** The most the clock speeds up or slows down to keep its place. */
const maxDrift = 0.12;
/** How quickly the clock's idea of its place follows (per second). */
const settleRate = 2;
/** Further behind than this (a pause, a hidden tab, a stall) and it jumps to the newest pair. */
const snapTicks = 3;

export class SimPlayout {
  /** The fractional tick on screen. */
  private shown = NaN;
  private error = 0;
  /**
   * How far the screen is from the tick before `tick` (0) to `tick` (1),
   * after a frame of `dt` seconds.
   */
  alpha(tick: number, dt: number): number {
    if (!Number.isFinite(this.shown) || tick - this.shown > snapTicks || this.shown > tick) {
      this.shown = tick - 1;
      this.error = 0;
    }
    const step = Math.max(0, Math.min(dt, 0.1)) * 30;
    this.error += (tick - 0.5 - this.shown - this.error) * Math.min(1, step * (settleRate / 30));
    this.shown += step * (1 + Math.max(-maxDrift, Math.min(maxDrift, this.error * 0.5)));
    this.shown = Math.max(tick - 1, Math.min(tick, this.shown));
    return this.shown - (tick - 1);
  }
  reset() {
    this.shown = NaN;
  }
}
