import { groundHeight, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";

// Shallow streams (MapDefinition.streams): the map cuts a channel along each
// stream's line (src/sawmill-map.ts) and water stands in it, `water` metres
// above the channel's middle and `half` metres either side of it. Soldiers
// wade it (src/ground-gait.ts); the renderer draws the surface as a ribbon.
export const streamRules = {
  // The channel the map cuts: this deep in the middle, flat this far out, easing up to the bank.
  depth: 0.8,
  bed: 0.9,
  bank: 2.6,
  // The water's surface above the bed, and its half width.
  water: 0.42,
  half: 1.45,
  // Ribbon samples along the line, metres.
  step: 1,
  // Past a map's culvert gap the channel deepens over this many metres.
  culvertFade: 3,
};

function nearest(p: Vec, points: Vec[]) {
  let best = Infinity,
    at: Vec = points[0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      dx = b.x - a.x,
      dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    const x = a.x + dx * t,
      z = a.z + dz * t,
      d = Math.hypot(p.x - x, p.z - z);
    if (d < best) {
      best = d;
      at = { x, z };
    }
  }
  return { distance: best, at };
}
/** Distance from a stream line's nearest point, Infinity off every stream. */
export function streamDistance(x: number, z: number, map: Pick<MapDefinition, "streams">) {
  let best = Infinity;
  for (const s of map.streams ?? []) best = Math.min(best, nearest({ x, z }, s.points).distance);
  return best;
}
/** The water surface's height over this point, or undefined where no stream's water stands. */
export function streamWater(x: number, z: number, map: MapDefinition): number | undefined {
  for (const s of map.streams ?? []) {
    if (s.gap && Math.hypot(x, z) < s.gap + streamRules.culvertFade) continue;
    const { distance, at } = nearest({ x, z }, s.points);
    if (distance < streamRules.half) return groundHeight(at.x, at.z, map) + streamRules.water;
  }
  return undefined;
}
/** The channel depth a map cuts at a point under its stream lines. */
export function streamChannel(x: number, z: number, streams: NonNullable<MapDefinition["streams"]>) {
  let cut = 0;
  for (const s of streams) {
    const r = Math.hypot(x, z);
    if (s.gap && r < s.gap) continue;
    // Out of the culvert the channel deepens over a few metres, not at a step.
    const fade = s.gap ? Math.min(1, (r - s.gap) / streamRules.culvertFade) : 1;
    const d = nearest({ x, z }, s.points).distance;
    const t = Math.max(0, Math.min(1, (d - streamRules.bed) / (streamRules.bank - streamRules.bed)));
    cut = Math.max(cut, streamRules.depth * fade * (1 - t * t * (3 - 2 * t)));
  }
  return cut;
}
/**
 * The water's surface as triangle strips, one per unbroken run of each stream:
 * positions (x, y, z) and indices. Runs break where a bridge carries the ground.
 */
export function streamRibbons(map: MapDefinition) {
  // uvs: u across the stream, v metres along it over 2, for ripples that run downstream.
  const positions: number[] = [],
    indices: number[] = [],
    uvs: number[] = [];
  for (const s of map.streams ?? []) {
    let run = -1,
      along = 0;
    for (let i = 1; i < s.points.length; i++) {
      const a = s.points[i - 1],
        b = s.points[i],
        len = Math.hypot(b.x - a.x, b.z - a.z),
        n = Math.max(1, Math.ceil(len / streamRules.step));
      const ux = (b.x - a.x) / len,
        uz = (b.z - a.z) / len;
      for (let k = i === 1 ? 0 : 1; k <= n; k++) {
        const x = a.x + (b.x - a.x) * (k / n),
          z = a.z + (b.z - a.z) * (k / n);
        if (k > 0) along += len / n;
        if (s.gap && Math.hypot(x, z) < s.gap + streamRules.culvertFade * 0.6) {
          run = -1;
          continue;
        }
        const y = groundHeight(x, z, map) + streamRules.water,
          base = positions.length / 3;
        positions.push(x - uz * streamRules.half, y, z + ux * streamRules.half, x + uz * streamRules.half, y, z - ux * streamRules.half);
        uvs.push(0, along / 2, 1, along / 2);
        if (run >= 0) indices.push(run, base, run + 1, run + 1, base, base + 1);
        run = base;
      }
    }
  }
  return { positions, indices, uvs };
}
