// Laying the trench mortar from the map above it (src/app/mortar-map.ts): the
// mouse moves a mark over the ground, the tube turns to face it at once and
// its range card winds out or in after it. Only the drawing and the player's
// wish live here; the tube itself obeys the same turn and wind orders as it
// does from W and S, so the room needs to be told nothing new.
import { emplacementRules, type Emplacement } from "./emplacements";
import { angleDelta } from "./awareness";
import type { Vec } from "./engine/vec";
import { clampRange, mortarTargetBlocked } from "./mortar";
import { mortarRules } from "./mortar-stats";
import type { Game } from "./simulation";

export const mortarLayRules = {
  // Metres of ground a pixel of mouse travel moves the mark, at the usual look speed.
  metresPerPixel: 0.2,
  // The winding eases off over the last stretch: this many seconds' worth of
  // it, so an order that takes a moment to reach the room doesn't overrun.
  ease: 0.4,
  settled: 0.25,
  // The no-fire ground is drawn in squares this wide (m).
  cell: 4,
};

/** Where the tube is to be laid: its bearing and range. */
export interface Lay {
  yaw: number;
  range: number;
}

/** The mark moved over the ground, the way the tube was set up being up the map. */
export function moveLay(gun: Pick<Emplacement, "baseYaw">, from: Lay, right: number, up: number): Lay {
  const turn = angleDelta(gun.baseYaw, from.yaw),
    x = Math.sin(turn) * from.range + right,
    y = Math.cos(turn) * from.range + up,
    most = emplacementRules.traverse,
    // Dragged behind the tube, the mark stays where the arc ends on that side.
    bearing = Math.max(-most, Math.min(most, Math.atan2(x, y)));
  return { yaw: gun.baseYaw + bearing, range: clampRange(Math.hypot(x, Math.max(0, y))) };
}

/** How hard to wind the range card to bring it from `range` to `wanted`: -1 to 1, 0 once there. */
export function windTo(range: number, wanted: number) {
  const off = clampRange(wanted) - range;
  if (Math.abs(off) < mortarLayRules.settled) return 0;
  return Math.max(-1, Math.min(1, off / (mortarRules.rangeRate * mortarLayRules.ease)));
}

/** The squares of ground within the tube's reach that it may not fire on, by their middles. */
export function noFireGround(g: Game, gun: Pick<Emplacement, "at" | "baseYaw">): Vec[] {
  const { cell } = mortarLayRules,
    { minRange, maxRange } = mortarRules,
    cells: Vec[] = [];
  for (let x = gun.at.x - maxRange; x <= gun.at.x + maxRange; x += cell)
    for (let z = gun.at.z - maxRange; z <= gun.at.z + maxRange; z += cell) {
      const dx = x - gun.at.x,
        dz = z - gun.at.z,
        range = Math.hypot(dx, dz);
      if (range < minRange || range > maxRange) continue;
      if (Math.abs(angleDelta(gun.baseYaw, Math.atan2(dx, -dz))) > emplacementRules.traverse) continue;
      if (mortarTargetBlocked(g, { x, z })) cells.push({ x, z });
    }
  return cells;
}
