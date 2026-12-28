import { groundHeight, type Box, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";

// How open the ground is between two soldiers, from the map's own solids:
// trees, brush, walls and buildings tall enough to hide a standing man. Bots
// trade rifle fire farther across open ground (a field, no man's land) than
// through woods or a village, on any map, with no map named here.
export const openGroundRules = {
  // 8 m cells, each marked cluttered when tall cover stands in it.
  cell: 8,
  // A box hides a man when its top stands this high over the ground.
  tall: 1.4,
  // The first and last stretch of a line is the shooter's and target's own
  // spot (a trench bay, a window): only the ground between them counts.
  ends: 12,
  // Sample spacing along the line.
  step: 4,
};

type Grid = {
  boxes: Box[];
  length: number;
  revision: number;
  vegetation: number;
  x0: number;
  z0: number;
  cols: number;
  rows: number;
  density: Float32Array;
};
const grids = new WeakMap<MapDefinition, Grid>();

// Boxes found tall enough, with the top they had. Shells dig the ground away and so leave a tall
// box tall: only what has changed or stood too low is measured again when a blast makes a new
// grid (that measuring was 5% of an online room's work on Mons, 2026-12-28).
const tall = new WeakMap<Box, number>();
function hides(b: Box, map: MapDefinition) {
  if (b.kind === "tree" || b.kind === "brush") return true;
  if (b.kind === "wire") return false;
  const top = (b.baseY ?? 0) + b.h;
  if (top < openGroundRules.tall) return false;
  if (tall.get(b) === top) return true;
  if (top - Math.max(0, groundHeight(b.x, b.z, map)) < openGroundRules.tall) return false;
  tall.set(b, top);
  return true;
}

function grid(map: MapDefinition): Grid {
  const revision = map.destruction?.revision ?? 0,
    vegetation = map.vegetation?.length ?? 0;
  const held = grids.get(map);
  if (held && held.boxes === map.boxes && held.length === map.boxes.length && held.revision === revision && held.vegetation === vegetation)
    return held;
  const { cell } = openGroundRules,
    cols = Math.ceil(map.width / cell) + 1,
    rows = Math.ceil(map.depth / cell) + 1,
    x0 = -map.width / 2,
    z0 = -map.depth / 2;
  const solid = new Uint8Array(cols * rows);
  const mark = (b: Box) => {
    const ax = Math.max(0, Math.floor((b.x - b.w / 2 - x0) / cell)),
      bx = Math.min(cols - 1, Math.floor((b.x + b.w / 2 - x0) / cell)),
      az = Math.max(0, Math.floor((b.z - b.d / 2 - z0) / cell)),
      bz = Math.min(rows - 1, Math.floor((b.z + b.d / 2 - z0) / cell));
    for (let ix = ax; ix <= bx; ix++) for (let iz = az; iz <= bz; iz++) solid[iz * cols + ix] = 1;
  };
  for (const b of map.boxes) if (hides(b, map)) mark(b);
  for (const v of map.vegetation ?? []) mark(v);
  // Each cell's clutter is the share of cluttered cells around it (24 m):
  // one lone tree in a field barely counts, a wood or a street does.
  const density = new Float32Array(cols * rows);
  for (let iz = 0; iz < rows; iz++)
    for (let ix = 0; ix < cols; ix++) {
      let n = 0,
        s = 0;
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          const x = ix + dx,
            z = iz + dz;
          if (x < 0 || z < 0 || x >= cols || z >= rows) continue;
          n++;
          s += solid[z * cols + x];
        }
      density[iz * cols + ix] = s / n;
    }
  const made = { boxes: map.boxes, length: map.boxes.length, revision, vegetation, x0, z0, cols, rows, density };
  grids.set(map, made);
  return made;
}

/** 1 for bare ground between a and b, falling toward 0 through woods or streets. */
export function openness(map: MapDefinition, a: Vec, b: Vec): number {
  const { ends, step, cell } = openGroundRules;
  const dx = b.x - a.x,
    dz = b.z - a.z,
    d = Math.hypot(dx, dz);
  if (d <= ends * 2) return 1;
  const g = grid(map);
  let sum = 0,
    n = 0;
  for (let t = ends; t <= d - ends; t += step) {
    const x = a.x + (dx * t) / d,
      z = a.z + (dz * t) / d,
      ix = Math.floor((x - g.x0) / cell),
      iz = Math.floor((z - g.z0) / cell);
    sum += ix < 0 || iz < 0 || ix >= g.cols || iz >= g.rows ? 0 : g.density[iz * g.cols + ix];
    n++;
  }
  return n ? 1 - sum / n : 1;
}
