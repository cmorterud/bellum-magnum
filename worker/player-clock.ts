import { type StepTicks, stepsPerSecond } from "../src/engine/tick";

// How late a room is, told by its players' clocks.
//
// After a stall, a room's clock on Cloudflare does not jump to the time it is.
// It goes on from where it stopped and gains on the real time by an eighth or
// so: after 350 ms at Fort Vaux, a light map, the snapshots came every 14.6 ms
// instead of 16.7 for two seconds, while the room's own numbers said nothing
// was wrong (measured live, 2026-12-28). To its players the room trails all
// that while, and "Your connection is uneven" shows.
//
// Each player's page numbers its inputs, 60 a second by its own clock. A room
// that has lost time finds them all ahead of where they were; the correction
// is what it has lost, and goes again as its own clock catches up.

// Less than this is the network's doing.
const noticeMs = 25;
// What a room may be put forward at the most, whatever its players send.
const mostMs = 1_500;
// How fast the correction goes, a millisecond: faster than the room's clock gains.
const giveBack = 0.25;
// How fast a player who has truly fallen back (his page stood still, his line got longer) counts as on time again.
const settle = 0.1;
// A gap of this many inputs is a new start.
const freshAfter = 120;
// Inputs are compared at the soonest of each stretch this long, which leaves the network's jitter out.
const stretchMs = 100;

// No two clocks run quite alike: a player's may gain this much and never add up to a stall.
const drift = 0.001;

// The most ticks a beat catches up after a stall. Players get one snapshot for
// them all: with four, a room short of time sent 24 a second, in gaps of a
// fifth of a second (Mons live, 2026-12-28).
const maxCatchUpTicks = 2;

/** How many steps a beat takes, `ms` into a round that has come to `tick`, and how many it leaves for the next. */
export function stepsDue(ms: number, tick: number, stepTicks: StepTicks) {
  const due = Math.floor((ms * stepsPerSecond(stepTicks)) / 1000) - tick / stepTicks;
  let steps = Math.max(0, Math.min(maxCatchUpTicks / stepTicks, due));
  // Catching up ends on a whole tick: the half tick after one goes out as
  // what moved since that tick's own snapshot (CoopRoom.publishHalf).
  if (steps > 1 && !Number.isInteger(tick + steps * stepTicks)) steps--;
  return { steps, left: Math.max(0, due - steps) };
}

type Heard = { last: number; soonest: number; before: number; level?: number };

export class PlayerClock {
  /** Milliseconds to add to the room's own clock. */
  correction = 0;
  private readonly heard = new Map<number, Heard>();
  private at?: number;
  private beatAt?: number;

  constructor(private readonly stepMs: number) {}

  /** The time it is, as near as the room can tell. */
  readonly time = () => Date.now() + this.correction;

  /** An input came in: the seat's `sequence`th, at `now` by the room's own clock. */
  input(seat: number, sequence: number, now: number) {
    let one = this.heard.get(seat);
    // Somebody else in the seat, or the same player back after a break, counts afresh.
    if (!one || sequence <= one.last || sequence > one.last + freshAfter)
      this.heard.set(seat, (one = { last: 0, soonest: Infinity, before: Infinity }));
    one.last = sequence;
    one.soonest = Math.min(one.soonest, now - sequence * this.stepMs);
  }

  /** Once a beat, before the room asks what is due. */
  update(now: number) {
    this.at ??= now;
    // Sometimes the room's clock does jump to the time it is (Mons, by a second
    // or two): what the correction stood for has then come by itself.
    const jumped = now - (this.beatAt ?? now) - this.stepMs;
    this.beatAt = now;
    if (jumped > noticeMs && this.correction) {
      const back = Math.min(jumped, this.correction);
      this.correction -= back;
      // What was heard before the jump was timed by the clock as it was.
      for (const one of this.heard.values()) {
        one.soonest += back;
        one.before += back;
      }
    }
    const passed = now - this.at,
      ends = passed >= stretchMs,
      late: number[] = [];
    for (const one of this.heard.values()) {
      const soonest = Math.min(one.soonest, one.before) + this.correction;
      if (one.level !== undefined && soonest < Infinity) late.push(one.level - soonest);
    }
    // One player's clock never moves a full room: the middle one counts, and of two the lesser.
    const middle = late.sort((a, b) => a - b)[Math.floor((late.length - 1) / 2)] ?? 0;
    if (middle > noticeMs) this.correction = Math.min(mostMs, this.correction + middle);
    if (!ends) return;
    if (middle < 0) this.correction = Math.max(0, this.correction - Math.min(-middle, passed * giveBack));
    for (const one of this.heard.values()) {
      const soonest = Math.min(one.soonest, one.before) + this.correction;
      if (soonest < Infinity) {
        if (one.level === undefined) one.level = soonest;
        // While the room still gives back, that is why he seems to fall behind.
        else if (soonest > one.level && !this.correction) one.level = Math.min(soonest, one.level + passed * settle);
        else if (soonest < one.level) one.level = Math.max(soonest, one.level - passed * drift);
      }
      one.before = one.soonest;
      one.soonest = Infinity;
    }
    this.at = now;
  }
}
