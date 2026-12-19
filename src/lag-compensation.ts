// Shooter-favoured hits for co-op (src/coop/room.ts). Both players see the
// battle a little in the past: their input takes half a round trip to reach
// the Worker, and the soldiers on their screen are drawn from snapshots that
// took the other half plus the playout delay. Aimed at a running bot, a shot
// judged against where the bot is on the server lands behind him.
//
// The room records where every soldier stood each tick. A player's input says
// which server tick their screen was drawing, and a round they fire is judged
// against the soldiers as they stood that many ticks ago, all the way along
// its flight, so what was under the sights when they pressed fire is what it
// hits. Walls, tanks and mirrors stay where they are now.
//
// Far soldiers reach each page less often (src/coop/soldier-relay.ts), and
// between copies the page carries a held one on along his last velocity
// (heldPosition). The room notes which copy of each soldier every page held
// at every tick (HitHistory.pageHeld), so a round is judged against the
// soldiers as that player's page drew them, carried-on guesses and all, not
// where the server had them.

import { ticksPerSecond } from "./weapon-heat";

/** Where a soldier stood: enough for the hit spheres (src/crouch.ts hitCentres). */
export type HitPose = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  crouched: boolean;
  prone: boolean;
  downed: boolean;
  alive: boolean;
  vx: number;
  vz: number;
};
type Posed = {
  id: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  crouched: boolean;
  prone?: boolean;
  downed?: unknown;
  hp: number;
  tank?: number;
  vx?: number;
  vz?: number;
};

// 500 ms: a 300 ms round trip (a player an ocean from the room) plus a
// jittery link's playout delay and a tick or two of input queue. Anything
// further back is judged at this age.
export const maxRewindTicks = 15;
// A held soldier's copy can be this many ticks older than the tick the page
// draws (soldier-relay's far gap, with a skipped snapshot or two).
export const maxHeldTicks = 10;
const keptTicks = maxRewindTicks + maxHeldTicks + 2;

// The longest a page carries a held soldier on (src/coop/protocol.ts ReceivedCopies).
export const maxCarrySeconds = 0.25;
/**
 * Where a page draws a soldier it holds a copy of from `seconds` ago: moved on
 * along that copy's velocity, a quarter second at most, if he was alive.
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

export class HitHistory {
  private readonly ticks: number[] = [];
  private readonly poses: HitPose[][] = [];
  // Per seat, by tick: the tick of the copy of each soldier (by id) that page
  // held at that tick (-1: not known, judged where he stood).
  private readonly pages = new Map<number, { ticks: number[]; held: ArrayLike<number>[] }>();
  private readonly seen = new Map<number, HitPose[]>();

  record(tick: number, players: readonly Posed[]) {
    const poses: HitPose[] = [];
    for (const p of players)
      poses[p.id] = {
        x: p.x,
        y: p.y,
        z: p.z,
        yaw: p.yaw,
        crouched: p.crouched,
        prone: !!p.prone,
        downed: !!p.downed,
        alive: p.hp > 0 && p.tank === undefined,
        vx: p.vx ?? 0,
        vz: p.vz ?? 0,
      };
    const slot = tick % keptTicks;
    this.ticks[slot] = tick;
    this.poses[slot] = poses;
    this.seen.clear();
  }

  /** The soldiers as they stood at the end of that tick, if it is still kept. */
  at(tick: number): HitPose[] | undefined {
    const slot = tick % keptTicks;
    return this.ticks[slot] === tick ? this.poses[slot] : undefined;
  }

  /**
   * The snapshot of `tick` as sent to a seat's page: `held[id]` is the tick of
   * the copy of soldier id the page now holds (this tick's if he was sent).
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
   * The soldiers as a seat's page drew them at that tick: where they stood,
   * but a far one the page held an older copy of where the page carried him
   * on to. Without a note of that page's snapshot, where they stood.
   */
  seenBy(seat: number, tick: number): HitPose[] | undefined {
    const truth = this.at(tick);
    const page = this.pages.get(seat),
      slot = tick % keptTicks;
    if (!truth || !page || page.ticks[slot] !== tick) return truth;
    const key = seat * keptTicks + slot;
    const cached = this.seen.get(key);
    if (cached) return cached;
    const held = page.held[slot],
      seen: HitPose[] = [];
    for (let id = 0; id < truth.length; id++) {
      const now = truth[id];
      if (!now) continue;
      const from = held[id] ?? -1;
      const copy = from >= 0 && from < tick ? this.at(from)?.[id] : undefined;
      if (!copy) {
        seen[id] = now;
        continue;
      }
      // The page drew his old copy carried on; whether he can be hit is the
      // server's call (a man who has since died or got in a tank is not hit).
      seen[id] = { ...copy, ...heldPosition(copy, copy.alive, (tick - from) / ticksPerSecond), alive: copy.alive && now.alive };
    }
    this.seen.set(key, seen);
    return seen;
  }
}

/**
 * Ticks to rewind a round fired at tick `tick` by a player whose screen was
 * drawing server tick `view`. A view ahead of the server or missing counts
 * as none; one further back than the limit is held at the limit.
 */
export function rewindTicks(tick: number, view: number | undefined) {
  if (view === undefined || !Number.isFinite(view)) return 0;
  return Math.max(0, Math.min(maxRewindTicks, Math.round(tick - view)));
}
