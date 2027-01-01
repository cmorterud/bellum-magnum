// A man killed at a run: for the moment before the ragdoll has him he goes on the way he was going.
import * as pc from "playcanvas";
import type { Soldier } from "../sim-types";
import { deathStyleTicks } from "../death-style";
import type { Renderer } from "../rendering";
import type { SoldierRig } from "./shared";

/** Which way he falls, in his own space: the killing round's way, or for a man pitched over the way he ran. */
export function fallWay(self: Renderer, p: Soldier, rig: SoldierRig) {
  const way = rig.deathStyle === "pitched" ? new pc.Vec3(p.vx, 0, p.vz) : self.deathHits.get(p.id);
  return way ? self.people[p.id].getRotation().clone().invert().transformVector(way) : pc.Vec3.ZERO;
}
/** Metres a man killed at a run may go on before the ragdoll has him: as far as he ran in that time, short of a wall. */
function runRoom(self: Renderer, p: Soldier) {
  const ticks = deathStyleTicks.pitched.fall,
    far = (Math.hypot(p.vx, p.vz) * ticks) / 30,
    clear = far + 0.5,
    ways = [0.35, 1].map((height) => {
      const at = { x: p.x, y: p.y + height, z: p.z },
        to = { x: p.x + (p.vx * ticks * clear) / (30 * far), y: at.y, z: p.z + (p.vz * ticks * clear) / (30 * far) };
      return self.ray(at, to) * clear - 0.5;
    });
  return Math.max(0, Math.min(far, ...ways));
}
/** Carries him along his way, `local` in his own space, `age` ticks after he was killed. */
export function carryOn(self: Renderer, p: Soldier, rig: SoldierRig, age: number, local: pc.Vec3) {
  const speed = Math.hypot(p.vx, p.vz) || 1,
    on = Math.min((speed * Math.min(age, deathStyleTicks.pitched.fall)) / 30, (rig.runRoom ??= runRoom(self, p))) / speed,
    at = rig.body.getLocalPosition();
  rig.body.setLocalPosition(at.x + local.x * on, at.y, at.z + local.z * on);
}
