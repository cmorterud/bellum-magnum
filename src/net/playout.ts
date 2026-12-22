// Which server tick a client draws, for any game's snapshots.
// The last two seconds of snapshots decide the network's fastest path and jitter.
const windowSeconds = 2;
const marginMs = 5;
export const maxPlayoutDelayMs = 250;
// The playout clock slows down or catches up by at most these fractions to
// follow the target, so motion never visibly jumps while the delay adapts.
const maxSlow = 0.1,
  maxCatchUp = 0.25;
const snapTicks = 12;
// How far the clock may run on past the newest snapshot when the next is
// late: 66 ms, a gap at the old 15 snapshots a second. Soldiers are carried on along their last motion
// for that long (CoopClient.lead) instead of the world standing still, and
// the late snapshot then picks them up where they were drawn.
export const bridgeTicks = 2;

/**
 * Decides which server tick to draw. Snapshots arrive at a steady rate in
 * principle, but real connections deliver them unevenly. Drawing a little
 * behind the newest one, by one snapshot gap plus the recent jitter, keeps
 * a later snapshot in hand to move toward, instead of freezing on a late one
 * and jumping when it lands. On a steady connection the delay stays one gap.
 */
export class Playout {
  private readonly tickMs: number;
  private readonly snapshotMs: number;
  private readonly window: number;
  private offsets: number[] = [];
  private clock?: number;
  private at = 0;
  private newest = -Infinity;
  jitterMs = 0;
  delayMs: number;

  /** `tickRate`: server ticks a second; `snapshotTicks`: ticks between snapshots. */
  constructor(tickRate: number, snapshotTicks: number) {
    this.tickMs = 1000 / tickRate;
    this.snapshotMs = snapshotTicks * this.tickMs;
    this.window = Math.round((windowSeconds * tickRate) / snapshotTicks);
    this.delayMs = this.snapshotMs + marginMs;
  }

  reset() {
    this.offsets.length = 0;
    this.clock = undefined;
    this.newest = -Infinity;
    this.jitterMs = 0;
    this.delayMs = this.snapshotMs + marginMs;
  }

  arrive(tick: number, now: number) {
    this.newest = Math.max(this.newest, tick);
    this.offsets.push(now - tick * this.tickMs);
    if (this.offsets.length > this.window) this.offsets.shift();
    const base = Math.min(...this.offsets);
    const late = this.offsets.map((offset) => offset - base).sort((a, b) => a - b);
    this.jitterMs = late[Math.min(late.length - 1, Math.floor(late.length * 0.9))];
    this.delayMs = Math.min(maxPlayoutDelayMs, this.snapshotMs + this.jitterMs + marginMs);
  }

  /** The tick, possibly fractional, that should be on screen now. */
  tick(now: number) {
    if (!this.offsets.length) return -Infinity;
    const target = (now - Math.min(...this.offsets) - this.delayMs) / this.tickMs;
    if (this.clock === undefined || Math.abs(target - this.clock) > snapTicks) {
      this.clock = target;
    } else {
      const elapsed = Math.max(0, now - this.at) / this.tickMs;
      const slew = Math.max(-maxSlow, Math.min(maxCatchUp, (target - this.clock) * 0.05));
      this.clock += elapsed * (1 + slew);
    }
    this.at = now;
    // Never run more than a snapshot gap past what has arrived; a longer
    // stall holds there.
    this.clock = Math.min(this.clock, this.newest + bridgeTicks);
    return this.clock;
  }
}
