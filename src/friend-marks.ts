// Which of his own side a player is looking towards, so that he never has to
// wonder whether to shoot (src/app/friend-marks-view.ts draws them). Only men
// he could see himself: cloth and mud make the armies look alike, but a mark
// must not show anyone through a wall, smoke or fog. Enemies are never marked.
import { angleDelta } from "./awareness";
import { cloudSight } from "./airship-voyage";
import { eyeHeightOf } from "./crouch";
import type { V3 } from "./engine/vec";
import { fogSight } from "./morning-fog";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { smokeBlocks } from "./smoke";

export const friendMarkRules = {
  // How far a friend is marked at the normal view, metres. A scope that makes
  // men look nearer reaches further by as much.
  range: 60,
  farthest: 200,
  // How near the crosshair he must be, as an angle (radians).
  cone: 0.17,
  // The crosshair is on him within this far of his middle, metres.
  body: 0.4,
  halfHeight: 0.95,
  most: 6,
  // A line of sight, once traced, stands this long.
  sightTicks: 8,
};

export interface FriendsAhead {
  /** Friends to mark, nearest the crosshair first. */
  marked: Soldier[];
  /** The crosshair rests on one of them. */
  aimed: boolean;
}

type Field = Parameters<typeof smokeBlocks>[0] &
  Pick<Game, "players" | "map" | "tick"> &
  Partial<Pick<Game, "mission">> & { collision: Pick<Game["collision"], "ray"> };

export class FriendMarks {
  private readonly seen = new Map<number, { tick: number; clear: boolean }>();

  private clear(g: Field, eye: V3, q: Soldier) {
    let s = this.seen.get(q.id);
    if (!s || g.tick < s.tick || g.tick - s.tick >= friendMarkRules.sightTicks) {
      const head = { x: q.x, y: q.y + eyeHeightOf(q), z: q.z };
      this.seen.set(q.id, (s = { tick: g.tick, clear: g.collision.ray(eye, head) > 0.97 && !smokeBlocks(g, eye, head) }));
    }
    return s.clear;
  }

  /**
   * Friends ahead of an eye looking along (yaw, pitch). `scale` is how much the
   * view narrows (1 normal, less through a scope); `skip` leaves out men who
   * already carry a name on the screen, though the crosshair still knows them.
   */
  ahead(g: Field, p: Soldier, eye: V3, yaw: number, pitch: number, scale = 1, skip: (q: Soldier) => boolean = () => false): FriendsAhead {
    const r = friendMarkRules;
    const range = Math.min(r.farthest, r.range / scale, fogSight(g.map, g.tick, undefined, g.mission?.fog));
    const near: { q: Soldier; angle: number }[] = [];
    let aimed = false;
    for (const q of g.players) {
      if (q === p || q.team !== p.team || q.hp <= 0 || q.tank !== undefined) continue;
      const dx = q.x - eye.x,
        dz = q.z - eye.z,
        flat = Math.hypot(dx, dz);
      if (flat < 0.8 || flat > range || flat > cloudSight(g.map, g.tick, q)) continue;
      const side = angleDelta(yaw, Math.atan2(dx, -dz));
      if (Math.abs(side) > r.cone * scale + r.body / flat) continue;
      const middle = q.y + eyeHeightOf(q) / 2,
        up = Math.atan2(middle - eye.y, flat) - pitch;
      const angle = Math.hypot(side, up);
      if (angle > r.cone * scale + r.halfHeight / flat || !this.clear(g, eye, q)) continue;
      if (Math.abs(side) * flat < r.body && Math.abs(up) * flat < Math.min(r.halfHeight, eyeHeightOf(q) / 2 + 0.15)) aimed = true;
      if (!skip(q)) near.push({ q, angle });
    }
    near.sort((a, b) => a.angle - b.angle);
    return { marked: near.slice(0, r.most).map((n) => n.q), aimed };
  }
}
