// Field glasses: the observer's way of calling the guns. Q raises them; the
// cross marks ground anywhere in sight (artilleryRules.spotRange); a click
// sends one ranging round (src/artillery.ts rangingRules), the other button
// fires for effect on the corrected lay. Pure helpers here; the view is
// src/app/field-glasses-view.ts and src/app/input.ts wires the keys.
import { artilleryRules } from "./artillery";
import { groundMark } from "./ground-mark";
import type { MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import { mapCalls, type MapCall } from "./artillery-map";

export const glassesRules = {
  // Six-power glasses, as the British No. 3 and the German Dienstglas 08.
  power: 6,
  // Mouse turn per pixel while looking through them.
  sensitivity: 0.00034,
};
// The camera's vertical field of view through the glasses, degrees (70° bare eye).
export const glassesFov = (2 * Math.atan(Math.tan((70 * Math.PI) / 360) / glassesRules.power) * 180) / Math.PI;

// What the glasses can call on this front, in the order F steps through them.
// A lifting barrage is laid on the map; the SOS light goes up from the glasses too.
export function glassesCalls(map: MapDefinition): MapCall[] {
  return mapCalls(map).filter((c) => c !== "lift");
}

type Look = Parameters<typeof groundMark>;
/** The ground under the glasses' cross, as far as an observer can call. */
export const glassesMark = (map: Look[0], ray: Look[1], p: Look[2], yaw: number, pitch: number, reach: number = artilleryRules.spotRange) =>
  groundMark(map, ray, p, yaw, pitch, reach);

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
