import { groundHeight, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import { mineRim } from "./mine-shape";

// A flooded valley (MapDefinition.flood): one sheet of water at one level,
// standing wherever the ground between its two banks lies below it. Nothing
// says where the wet ground is, so a shell that digs the mud away lets the
// water in, and earth thrown up stands clear of it. The simulation wades it
// (src/weather.ts rainPace) and the page draws the same sheet
// (src/flood-render.ts).
export interface Flood {
  /** The water's surface, metres on the map's own height scale. */
  level: number;
  /** The banks, south to north: water stands between `west` and `east` at each z. */
  banks: { z: number; west: number; east: number }[];
  /** Tracks laid across it, a little proud of the water: the quick way over. */
  tracks: Vec[][];
}
export const floodRules = {
  // Shell holes this far past a bank fill from the valley as well...
  seep: 5,
  // ...and past that the water table falls away under the field.
  fall: 3,
  drop: 1.6,
  // Half the width of a track's boards, with a boot's overhang.
  boards: 0.75,
};

const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** The two banks at this z, eased between the authored points. */
export function floodBanks(flood: Flood, z: number) {
  const b = flood.banks;
  let i = 1;
  while (i < b.length - 1 && b[i].z < z) i++;
  const a = b[i - 1],
    c = b[i],
    t = smooth((z - a.z) / (c.z - a.z));
  return { west: a.west + (c.west - a.west) * t, east: a.east + (c.east - a.east) * t };
}
/** Metres inside the nearer bank; negative on the dry side of it. */
export function insideFlood(flood: Flood, x: number, z: number) {
  const { west, east } = floodBanks(flood, z);
  return Math.min(x - west, east - x);
}
/** How far a point lies from the nearest track's middle. */
export function trackDistance(flood: Flood, x: number, z: number) {
  let best = Infinity;
  for (const points of flood.tracks)
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        dx = points[i].x - a.x,
        dz = points[i].z - a.z,
        t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz))),
        ox = x - a.x - dx * t,
        oz = z - a.z - dz * t;
      // The exact distance is slow to take, and only the nearest few need it.
      if (ox * ox + oz * oz <= best * best * 1.000001) best = Math.min(best, Math.hypot(ox, oz));
    }
  return best;
}
// A mine's crater is ringed by the earth it threw up, which keeps the flood
// out of the bowl. Its floor is far below any shell hole's, so the ground
// itself says that it has blown.
export const mineBlown = (map: MapDefinition) => !!map.mine && groundHeight(map.mine.x, map.mine.z, map) < 0;
const inMineBowl = (map: MapDefinition, x: number, z: number) =>
  !!map.mine && Math.hypot(x - map.mine.x, z - map.mine.z) < mineRim(map) && mineBlown(map);
/** The flood's surface over a point, wet or dry; undefined where it doesn't reach. */
export function floodSurface(x: number, z: number, map: MapDefinition): number | undefined {
  const flood = map.flood;
  if (!flood) return undefined;
  const out = -insideFlood(flood, x, z) - floodRules.seep;
  if (out > floodRules.fall || inMineBowl(map, x, z)) return undefined;
  return flood.level - (out > 0 ? (floodRules.drop * out) / floodRules.fall : 0);
}
/** How deep the flood stands at a point, 0 where the ground is clear of it. */
export function floodDepth(x: number, z: number, map: MapDefinition, ground = map.flood && groundHeight(x, z, map)) {
  const surface = floodSurface(x, z, map);
  return surface === undefined ? 0 : Math.max(0, surface - ground!);
}
/** On a track's boards, where the ground still carries them clear of the water. */
export function onFloodTrack(x: number, z: number, map: MapDefinition, ground = map.flood && groundHeight(x, z, map)) {
  return !!map.flood && ground! >= map.flood.level && trackDistance(map.flood, x, z) <= floodRules.boards;
}
