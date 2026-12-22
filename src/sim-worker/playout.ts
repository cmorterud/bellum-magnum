// When a solo battle runs in the worker (src/sim-worker/client.ts), the
// page's steps arrive a few milliseconds after the frame that sent their
// inputs, and not always on the same frame. The frame loop's accumulator
// counts steps sent, not steps come back, so drawing at its alpha put the
// screen just past a tick the page didn't have yet: it showed the previous
// tick, then jumped a whole one when the result landed, and the view shook
// back and forth by a stride's worth at a sprint. This clock runs the screen
// at the frame's own pace, just far enough behind that nearly every step is
// back by the time it is due: a page whose worker answers at once draws a
// step behind it, one whose worker is slow or uneven a little more.
import type { StepTicks } from "../engine/tick";

/** The most the clock speeds up or slows down to keep its place. */
const maxDrift = 0.12;
/** Further behind its place than this (a hidden tab, a stall) and it jumps there. */
const snapTicks = 3;
/** Seconds of arrivals the clock judges the worker by, and the share of them it waits for. */
const judged = { seconds: 2, share: 0.95 };

export class SimPlayout {
  /** The fractional tick on screen. */
  shown = 0;
  // The frames' own time, in ticks, and how late on it each recent step came back.
  private clock = 0;
  private readonly lateness: number[] = [];
  private newest = 0;
  private readonly arrived: number[] = [];
  constructor(private readonly stepTicks: StepTicks = 1) {}
  /** A batch came back, up to this tick. */
  arrive(tick: number) {
    if (tick > this.newest) this.arrived.push(tick);
  }
  /** After a frame of `dt` seconds: moves the screen on. */
  advance(dt: number) {
    const step = Math.max(0, Math.min(dt, 0.1)) * 30;
    this.clock += step;
    // Counted at the frame that can first draw them, which is when they matter.
    for (const tick of this.arrived.splice(0)) {
      this.newest = tick;
      this.lateness.push(this.clock - tick);
    }
    const spare = this.lateness.length - (judged.seconds * 30) / this.stepTicks;
    if (spare > 0) this.lateness.splice(0, spare);
    if (!this.lateness.length) return;
    const late = [...this.lateness].sort((a, b) => a - b)[Math.floor((this.lateness.length - 1) * judged.share)],
      behind = this.clock - late - this.shown;
    if (behind > snapTicks) this.shown += behind;
    else this.shown += step * (1 + Math.max(-maxDrift, Math.min(maxDrift, (behind - step) * 0.1)));
    this.shown = Math.min(this.shown, this.newest);
  }
}
