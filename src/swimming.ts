import { groundHeight, swimmingAt, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";

// Swimming the canal at Nimy (src/village-map.ts): chest deep and slow, the
// rifle carried clear of the water and not fired. Soldiers climb out only by
// the landing steps, the crossings, or a swing span once it is shut.
export const swimRules = {
  // Metres a second through the water: a strong breaststroke in uniform.
  speed: 1.5,
  // How much longer a planner reckons a metre swum than a metre walked: the
  // walking pace over the swimming pace, and more for being shot at with no
  // way to answer.
  routeCost: 12,
};

export function swimming(map: MapDefinition, p: Vec & { y?: number }) {
  if (!map.canal) return false;
  return swimmingAt(p.x, p.z, p.y ?? groundHeight(p.x, p.z, map), map);
}
