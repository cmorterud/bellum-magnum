// Whether a light machine gunner has his gun set down (src/lmg-rules.ts has
// the rules and why). Kept apart from the rules so pages that only show the
// numbers (the Armory) don't pull in the map code.
import { restHeight, type MapDefinition } from "./map";
import { lmgRules, type Brace } from "./lmg-rules";
export { lmgRules, lmgAimedCone, lmgStride, type Brace } from "./lmg-rules";

interface Gunner {
  x: number;
  y: number;
  z: number;
  yaw: number;
  aloft?: true;
  prone?: boolean;
  crouched?: boolean;
  mantle?: unknown;
  hop?: unknown;
  fall?: unknown;
}

// Whether a gunner has his light machine gun set down: lying on its bipod,
// or rested on whatever stands in front of him at the right height.
export function lmgBrace(p: Gunner, map: MapDefinition): Brace {
  // On the ring of an aeroplane's rear seat.
  if (p.aloft) return "rested";
  if (p.prone) return "prone";
  if (p.mantle || p.hop || p.fall) return undefined;
  const [low, high] = p.crouched ? lmgRules.crouchedRest : lmgRules.standingRest;
  const dx = Math.sin(p.yaw),
    dz = -Math.cos(p.yaw);
  for (const reach of lmgRules.restReach) {
    const top = restHeight(p.x + dx * reach, p.z + dz * reach, map, p.y + high) - p.y;
    if (top >= low && top <= high) return "rested";
  }
  return undefined;
}
