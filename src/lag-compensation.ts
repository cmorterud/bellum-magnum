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

import { ticksPerSecond } from "./engine/tick";
import { RewindHistory, type RewindPose } from "./net/rewind";

export { arrivingPosition, heldPosition, maxCarrySeconds, maxHeldTicks, maxRewindTicks, rewindTicks } from "./net/rewind";

/** Where a soldier stood: enough for the hit spheres (src/crouch.ts hitCentres). */
export type HitPose = RewindPose & {
  x: number;
  y: number;
  z: number;
  yaw: number;
  crouched: boolean;
  prone: boolean;
  downed: boolean;
  alive: boolean;
  // How he is really moving: his pace, less what a wall in the way takes of it.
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

// Going at least this share of his pace, nothing is holding a soldier back.
const freeShare = 0.9;
/**
 * How much of a soldier's pace carried him over the last tick, 0 to 1: one
 * leaning on a wall has the pace and goes nowhere, and carried on along it by
 * a page he would shuffle into the wall and back.
 */
function carriedShare(p: Posed, before: HitPose | undefined) {
  const vx = p.vx ?? 0,
    vz = p.vz ?? 0,
    pace = vx * vx + vz * vz;
  if (!before?.alive || !pace) return 1;
  const share = (((p.x - before.x) * vx + (p.z - before.z) * vz) * ticksPerSecond) / pace;
  return share >= freeShare ? 1 : Math.max(0, share);
}
/** The net layer's rewind history (src/net/rewind.ts) recording our soldiers' hit poses. */
export class HitHistory extends RewindHistory<HitPose> {
  /** humans: the players' own soldiers, whose pages predict them from their true pace. */
  record(tick: number, players: readonly Posed[], humans: readonly number[] = []) {
    const poses: HitPose[] = [],
      last = this.at(tick - 1);
    for (const p of players) {
      const share = humans.includes(p.id) ? 1 : carriedShare(p, last?.[p.id]);
      poses[p.id] = {
        x: p.x,
        y: p.y,
        z: p.z,
        yaw: p.yaw,
        crouched: p.crouched,
        prone: !!p.prone,
        downed: !!p.downed,
        alive: p.hp > 0 && p.tank === undefined,
        vx: (p.vx ?? 0) * share,
        vz: (p.vz ?? 0) * share,
      };
    }
    this.keep(tick, poses);
  }
}
