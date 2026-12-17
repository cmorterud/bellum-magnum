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

/** Where a soldier stood: enough for the hit spheres (src/crouch.ts hitCentres). */
export type HitPose = { x: number; y: number; z: number; yaw: number; crouched: boolean; prone: boolean; downed: boolean; alive: boolean };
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
};

// 400 ms: a 250 ms round trip plus the largest playout delay a bad
// connection settles on. Anything further back is judged at this age.
export const maxRewindTicks = 12;

export class HitHistory {
  private readonly ticks: number[] = [];
  private readonly poses: HitPose[][] = [];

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
      };
    const slot = tick % (maxRewindTicks + 2);
    this.ticks[slot] = tick;
    this.poses[slot] = poses;
  }

  /** The soldiers as they stood at the end of that tick, if it is still kept. */
  at(tick: number): HitPose[] | undefined {
    const slot = tick % (maxRewindTicks + 2);
    return this.ticks[slot] === tick ? this.poses[slot] : undefined;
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
