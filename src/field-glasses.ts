// Field glasses: the observer's way of calling the guns. Q raises them; the
// cross marks ground anywhere in sight (artilleryRules.spotRange); a click
// sends one ranging round (src/artillery.ts rangingRules), the other button
// fires for effect on the corrected lay. Pure helpers here; the view is
// src/app/field-glasses-view.ts and main.ts wires the keys.
import { artilleryRules } from "./artillery";
import { eyeHeightOf } from "./crouch";
import { groundHeight, type MapDefinition } from "./map";
import { viewDirection } from "./player-view";
import type { V3, Vec } from "./engine/vec";
import type { Soldier } from "./sim-types";
import { mapCalls, type MapCall } from "./artillery-map";

export const glassesRules = {
  // Six-power glasses, as the British No. 3 and the German Dienstglas 08.
  power: 6,
  // Mouse turn per pixel while looking through them.
  sensitivity: 0.00034,
  // Steps along the line of sight when finding the ground under the cross.
  step: 0.75,
};
// The camera's vertical field of view through the glasses, degrees (70° bare eye).
export const glassesFov = (2 * Math.atan(Math.tan((70 * Math.PI) / 360) / glassesRules.power) * 180) / Math.PI;

// What the glasses can call on this front, in the order F steps through them.
// A lifting barrage is laid on the map; the SOS light goes up from the glasses too.
export function glassesCalls(map: MapDefinition): MapCall[] {
  return mapCalls(map).filter((c) => c !== "lift");
}

type Ray = (from: V3, to: V3) => number;
// The ground under the cross: the first point the line of sight meets solid
// cover or the ground, within reach; null against the sky.
export function glassesMark(
  map: MapDefinition,
  ray: Ray,
  p: Pick<Soldier, "x" | "y" | "z" | "crouched" | "prone"> & Partial<Soldier>,
  yaw: number,
  pitch: number,
  reach = artilleryRules.spotRange,
): (Vec & { range: number }) | null {
  const eye = { x: p.x, y: p.y + eyeHeightOf(p as Soldier), z: p.z };
  const d = viewDirection(yaw, pitch);
  const far = { x: eye.x + d.x * reach, y: eye.y + d.y * reach, z: eye.z + d.z * reach };
  const solid = Math.min(1, Math.max(0, ray(eye, far))) * reach;
  let last = 0;
  for (let t = glassesRules.step; t <= solid + 1e-6; t += glassesRules.step) {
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
      return { x: eye.x + d.x * hi, z: eye.z + d.z * hi, range: Math.hypot(d.x * hi, d.z * hi) };
    }
    last = t;
  }
  if (solid < reach - 0.01) return { x: eye.x + d.x * solid, z: eye.z + d.z * solid, range: Math.hypot(d.x * solid, d.z * solid) };
  return null;
}

// Where the last round fell from the mark, as the observer sees it along
// his line: "over"/"short" and "left"/"right", rounded to metres.
export function fallOfShot(observer: Vec, aim: Vec, burst: Vec): string {
  const lx = aim.x - observer.x,
    lz = aim.z - observer.z,
    l = Math.hypot(lx, lz) || 1;
  const ux = lx / l,
    uz = lz / l;
  const dx = burst.x - aim.x,
    dz = burst.z - aim.z;
  const along = dx * ux + dz * uz,
    across = dx * -uz + dz * ux;
  const parts: string[] = [];
  if (Math.abs(along) >= 2) parts.push(`${Math.round(Math.abs(along))} m ${along > 0 ? "over" : "short"}`);
  if (Math.abs(across) >= 2) parts.push(`${Math.round(Math.abs(across))} m ${across > 0 ? "right" : "left"}`);
  return parts.length ? parts.join(", ") : "on the mark";
}
