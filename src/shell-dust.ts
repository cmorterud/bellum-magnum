// The dirt a shell throws up. Every artillery burst leaves a low cloud of it
// round its crater for about three seconds, and nobody, player or bot, sees
// through it (src/smoke.ts smokeBlocks). It is short and local: a man standing
// a few metres to the side sees past it, and hiding ground for longer is still
// a smoke shell's work. It costs nothing to keep or send: the clouds are read
// off the bursts the artillery already reports (ArtilleryState.reports).
import type { V3, Vec } from "./engine/vec";
import { groundHeight, type MapDefinition } from "./map";
import { mapTraits } from "./map-traits";

export const shellDustRules = {
  // Ticks from the burst until it has cleared, and to rise and to thin out.
  lifetime: 90,
  grow: 8,
  fade: 40,
  // How far it reaches to each side of the burst, and up from it.
  radius: 4.5,
  height: 2.4,
  // Ground sodden by rain throws up mud, not dust: this much of it hangs.
  wet: 0.6,
};

export const dustShare = (map: Pick<MapDefinition, "id">) => (mapTraits(map).rain ? shellDustRules.wet : 1);

/** How thick a burst's dust is, 0 to 1, `age` ticks after it. */
export function dustDensity(age: number): number {
  const { lifetime, grow, fade } = shellDustRules;
  return Math.max(0, Math.min(1, age / grow, (lifetime - age) / fade));
}

type Dusty = { tick: number; map?: MapDefinition; artillery?: { reports?: readonly { at: Vec; tick: number }[] } };

/** Calls `each` with every dust cloud that could lie between two points. */
export function dustBetween(g: Dusty, from: V3, to: V3, each: (cloud: V3 & { radius: number; height: number; density: number }) => void) {
  const reports = g.artillery?.reports;
  if (!reports?.length || !g.map) return;
  const dx = to.x - from.x,
    dz = to.z - from.z,
    length2 = dx * dx + dz * dz;
  for (const r of reports) {
    const density = dustDensity(g.tick - r.tick);
    if (density <= 0) continue;
    // Far off the line: most of them, for nearly every look.
    const t = length2 ? Math.max(0, Math.min(1, ((r.at.x - from.x) * dx + (r.at.z - from.z) * dz) / length2)) : 0;
    const ox = from.x + dx * t - r.at.x,
      oz = from.z + dz * t - r.at.z;
    if (ox * ox + oz * oz >= shellDustRules.radius ** 2) continue;
    each(dustCloud(r.at, density, g.map));
  }
}

const dustCloud = (at: Vec, density: number, map: MapDefinition) => ({
  x: at.x,
  y: groundHeight(at.x, at.z, map) + 0.6,
  z: at.z,
  radius: shellDustRules.radius * (0.5 + 0.5 * density),
  height: shellDustRules.height * (0.5 + 0.5 * density),
  density: density * dustShare(map),
});

/** Every dust cloud that hangs now. */
export function dustClouds(g: Dusty) {
  const map = g.map;
  if (!map) return [];
  return (g.artillery?.reports ?? []).flatMap((r) => {
    const density = dustDensity(g.tick - r.tick);
    return density > 0 ? [dustCloud(r.at, density, map)] : [];
  });
}
