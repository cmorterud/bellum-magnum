// Shooter-favoured hit judging for any game's server: where every body stood
// each tick, kept for a short while, and what each player's page drew.
//
// A player's screen shows the world a little in the past: input takes half a
// round trip to arrive, and the bodies on screen come from snapshots that
// took the other half plus the playout delay. The server records where every
// body stood each tick; a shot is judged against the bodies as they stood at
// the tick that player's screen was drawing, so what was under the sights is
// what it hits. Far bodies may reach a page less often; between copies the
// page carries a held one on along its last velocity (heldPosition), and the
// server notes which copy each page held (`pageHeld`) to judge against that.
import { ticksPerSecond } from "../engine/tick";

/** The least a recorded body carries: where it stood, its motion and whether it can be hit. */
export type RewindPose = { x: number; z: number; vx?: number; vz?: number; alive: boolean };

// 500 ms: a 300 ms round trip (a player an ocean from the server) plus a
// jittery link's playout delay and a tick or two of input queue. Anything
// further back is judged at this age.
export const maxRewindTicks = 15;
// A held body's copy can be this many ticks older than the tick the page
// draws (a far body's relay gap, with a skipped snapshot or two).
export const maxHeldTicks = 10;
const keptTicks = maxRewindTicks + maxHeldTicks + 2;

// The longest a page carries a held body on.
export const maxCarrySeconds = 0.25;
/**
 * Where a page draws a body it holds a copy of from `seconds` ago: moved on
 * along that copy's velocity, a quarter second at most, if it was alive.
 */
export function heldPosition(
  copy: { x: number; z: number; vx?: number; vz?: number },
  alive: boolean,
  seconds: number,
): { x: number; z: number } {
  const vx = copy.vx || 0,
    vz = copy.vz || 0,
    t = Math.min(maxCarrySeconds, seconds);
  if (t <= 0 || (!vx && !vz) || !alive) return copy;
  return { x: copy.x + vx * t, z: copy.z + vz * t };
}

/** Recorded poses by tick (indexed by body id), and each page's held copies. */
export class RewindHistory<P extends RewindPose> {
  private readonly ticks: number[] = [];
  private readonly poses: P[][] = [];
  // Per seat, by tick: the tick of the copy of each body (by id) that page
  // held at that tick (-1: not known, judged where it stood).
  private readonly pages = new Map<number, { ticks: number[]; held: ArrayLike<number>[] }>();
  private readonly seen = new Map<number, P[]>();

  /** Where every body stood at the end of `tick`, by id. */
  keep(tick: number, poses: P[]) {
    const slot = tick % keptTicks;
    this.ticks[slot] = tick;
    this.poses[slot] = poses;
    this.seen.clear();
  }

  /** The bodies as they stood at the end of that tick, if it is still kept. */
  at(tick: number): P[] | undefined {
    const slot = tick % keptTicks;
    return this.ticks[slot] === tick ? this.poses[slot] : undefined;
  }

  /**
   * The snapshot of `tick` as sent to a seat's page: `held[id]` is the tick of
   * the copy of body id the page now holds (this tick's if it was sent).
   */
  pageHeld(seat: number, tick: number, held: ArrayLike<number>) {
    let page = this.pages.get(seat);
    if (!page) this.pages.set(seat, (page = { ticks: [], held: [] }));
    const slot = tick % keptTicks;
    page.ticks[slot] = tick;
    page.held[slot] = held;
    this.seen.delete(seat * keptTicks + slot);
  }

  /**
   * The bodies as a seat's page drew them at that tick: where they stood,
   * but a far one the page held an older copy of where the page carried it
   * on to. Without a note of that page's snapshot, where they stood.
   */
  seenBy(seat: number, tick: number): P[] | undefined {
    const truth = this.at(tick);
    const page = this.pages.get(seat),
      slot = tick % keptTicks;
    if (!truth || !page || page.ticks[slot] !== tick) return truth;
    const key = seat * keptTicks + slot;
    const cached = this.seen.get(key);
    if (cached) return cached;
    const held = page.held[slot],
      seen: P[] = [];
    for (let id = 0; id < truth.length; id++) {
      const now = truth[id];
      if (!now) continue;
      const from = held[id] ?? -1;
      const copy = from >= 0 && from < tick ? this.at(from)?.[id] : undefined;
      if (!copy) {
        seen[id] = now;
        continue;
      }
      // The page drew its old copy carried on; whether it can be hit is the
      // server's call (a body that has since died is not hit).
      seen[id] = { ...copy, ...heldPosition(copy, copy.alive, (tick - from) / ticksPerSecond), alive: copy.alive && now.alive };
    }
    this.seen.set(key, seen);
    return seen;
  }
}

/**
 * Ticks to rewind a shot fired at tick `tick` by a player whose screen was
 * drawing server tick `view`. A view ahead of the server or missing counts
 * as none; one further back than the limit is held at the limit.
 */
export function rewindTicks(tick: number, view: number | undefined) {
  if (view === undefined || !Number.isFinite(view)) return 0;
  return Math.max(0, Math.min(maxRewindTicks, Math.round(tick - view)));
}
