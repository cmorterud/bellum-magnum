import { groundHeight, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import { mineRim, mineShape } from "./mine-shape";

// A flooded valley (MapDefinition.flood): one sheet of water at one level,
// standing wherever the ground between its two banks lies below it. Nothing
// says where the wet ground is, so a shell that digs the mud away lets the
// water in, and earth thrown up stands clear of it. It ends at the banks: a
// shell hole past them holds its own rain water, level, or none. The simulation wades it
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
  // Shells never dig the ground that holds the water in (a bank, or the lip of
  // a mine's crater) lower than this above it, over this half width...
  proud: 0.06,
  bank: 0.75,
  // ...and past that no deeper than a slope a man can walk up, per metre.
  slope: 0.45,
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
  // A hundredth of a millimetre for the sums that put a point on the bank.
  return insideFlood(flood, x, z) < -1e-5 || inMineBowl(map, x, z) ? undefined : flood.level;
}
/**
 * How low shells may dig at a point: the ground that keeps the flood in stays,
 * so its flat sheet never hangs over a hole. -Infinity where there is none near.
 */
export function heldGround(map: MapDefinition, x: number, z: number, blown = mineBlown(map)) {
  const flood = map.flood;
  if (!flood) return -Infinity;
  const { proud, bank, slope } = floodRules,
    inside = insideFlood(flood, x, z);
  let away = Math.abs(inside) - bank;
  if (blown) {
    // The sheet stops somewhere on the lip: whole squares of it are left out.
    const r = Math.hypot(x - map.mine!.x, z - map.mine!.z) - mineRim(map);
    away = Math.min(away, Math.max(-r, r - mineShape.crest - bank));
  }
  return flood.level + proud - Math.max(0, away) * slope;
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
