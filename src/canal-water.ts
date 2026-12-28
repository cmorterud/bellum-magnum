// The water of a canal across the field (src/village-map.ts): how far into it a
// point lies, as its bridges stand now.
import type { Vec } from "./engine/vec";
import type { MapDefinition } from "./map";

export interface CanalCrossing extends Vec {
  id: string;
  w: number;
  d: number;
  // A swing span: its ground is canal water while the span stands open along
  // the bank and bank-height deck once it is swung shut (map.destruction
  // .swings, set by src/swing-bridge.ts). `winch` is the gear that closes it.
  swing?: { start: "open" | "closed"; winch: Vec; pivot: Vec };
  // Once it has been blown (map.destruction.fell, src/moments.ts) only this
  // much of it either side of its middle line is out of the water.
  wreck?: number;
}
export interface Canal {
  points: Vec[];
  width: number;
  bed: number;
  water: number;
  crossings: CanalCrossing[];
}
const canalFields = new WeakMap<Canal, { columns: number; rows: number; values: Float32Array }>();
const inside = (c: Vec & { w: number; d: number }, x: number, z: number) =>
  Math.max(Math.abs(x - c.x) - c.w / 2, Math.abs(z - c.z) - c.d / 2);
export function swingClosed(c: CanalCrossing, map: Pick<MapDefinition, "destruction">) {
  return !!c.swing && (c.swing.start === "closed" || !!map.destruction?.swings?.[c.id]);
}
// Metres from the middle line of its course.
function fromMiddle(canal: Canal, px: number, pz: number) {
  let nearest = Infinity;
  for (let i = 1; i < canal.points.length; i++) {
    const a = canal.points[i - 1],
      b = canal.points[i],
      dx = b.x - a.x,
      dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz || 1)));
    nearest = Math.min(nearest, Math.hypot(px - a.x - dx * t, pz - a.z - dz * t));
  }
  return nearest;
}
// How far a point lies inside the canal's water, in metres: positive over the
// water (its distance from the nearer bank), negative on land. Fixed
// crossings count as land, and so does a swing span once it is shut. Baked
// once at half-metre resolution like the coast.
export function canalDepthInto(x: number, z: number, map: Pick<MapDefinition, "canal" | "width" | "depth" | "destruction">): number {
  const canal = map.canal;
  if (!canal) return -Infinity;
  let field = canalFields.get(canal);
  if (!field) {
    const columns = map.width * 2,
      rows = map.depth * 2,
      values = new Float32Array(columns * rows),
      half = canal.width / 2;
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < columns; col++) {
        const px = -map.width / 2 + (col + 0.5) / 2,
          pz = -map.depth / 2 + (row + 0.5) / 2;
        let into = half - fromMiddle(canal, px, pz);
        for (const c of canal.crossings) {
          if (c.swing) continue;
          const gap = inside(c, px, pz);
          if (gap < 0) into = Math.min(into, gap);
        }
        values[row * columns + col] = into;
      }
    canalFields.set(canal, (field = { columns, rows, values }));
  }
  const col = Math.floor((x + map.width / 2) * 2),
    row = Math.floor((z + map.depth / 2) * 2);
  if (col < 0 || row < 0 || col >= field.columns || row >= field.rows) return -Infinity;
  let into = field.values[row * field.columns + col];
  if (into > -canal.width)
    for (const c of canal.crossings) {
      if (c.wreck && map.destruction?.fell?.[c.id] && inside(c, x, z) < 0) {
        const water = canal.width / 2 - fromMiddle(canal, x, z),
          path = Math.abs(z - c.z) - c.wreck;
        into = path < 0 ? Math.min(water, path) : water;
        continue;
      }
      if (!c.swing || !swingClosed(c, map)) continue;
      const gap = inside(c, x, z);
      if (gap < 0) into = Math.min(into, gap);
    }
  return into;
}
