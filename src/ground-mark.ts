// The ground a soldier is looking at: under the glasses' cross
// (src/field-glasses.ts), a strafing run's line and an order to his section.
import { eyeHeightOf } from "./crouch";
import { groundHeight, type MapDefinition } from "./map";
import { viewDirection } from "./player-view";
import type { V3 } from "./engine/vec";
import type { Soldier } from "./sim-types";

// Steps along the line of sight when finding the ground.
const lookStep = 0.75;

type Ray = (from: V3, to: V3) => number;
// The ground under the cross: the first point the line of sight meets solid
// cover or the ground, within reach; null against the sky.
export function groundMark(
  map: MapDefinition,
  ray: Ray,
  p: Pick<Soldier, "x" | "y" | "z" | "crouched" | "prone"> & Partial<Soldier>,
  yaw: number,
  pitch: number,
  reach: number,
): (V3 & { range: number }) | null {
  const eye = { x: p.x, y: p.y + eyeHeightOf(p as Soldier), z: p.z };
  const d = viewDirection(yaw, pitch);
  const far = { x: eye.x + d.x * reach, y: eye.y + d.y * reach, z: eye.z + d.z * reach };
  const solid = Math.min(1, Math.max(0, ray(eye, far))) * reach;
  let last = 0;
  for (let t = lookStep; t <= solid + 1e-6; t += lookStep) {
    const x = eye.x + d.x * t,
      y = eye.y + d.y * t,
      z = eye.z + d.z * t;
    if (y <= groundHeight(x, z, map)) {
      // Halve back to where the line meets the ground.
      let lo = last,
        hi = t;
      for (let i = 0; i < 8; i++) {
        const m = (lo + hi) / 2;
        if (eye.y + d.y * m <= groundHeight(eye.x + d.x * m, eye.z + d.z * m, map)) hi = m;
        else lo = m;
      }
      return { x: eye.x + d.x * hi, y: eye.y + d.y * hi, z: eye.z + d.z * hi, range: Math.hypot(d.x * hi, d.z * hi) };
    }
    last = t;
  }
  if (solid < reach - 0.01)
    return { x: eye.x + d.x * solid, y: eye.y + d.y * solid, z: eye.z + d.z * solid, range: Math.hypot(d.x * solid, d.z * solid) };
  return null;
}
