// The ground a great moment leaves (MomentPlan.ground), patch by patch, as a
// mine's crater is opened (src/mine-shape.ts): a pure function of the map, so a
// page digs the same ground from the patch's name alone.
import { baseGroundHeight, groundHeight, hillHeight, terrainPatchSize, terrainResolution, type MapDefinition } from "./map";
import { mineCells, type MineTile } from "./mine-shape";
import type { MomentGround } from "./moment-plan";

const ease = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

/** The square of ground it reshapes. */
function reach(g: MomentGround) {
  return { x0: g.x - g.half, x1: g.x + g.half, z0: g.z - g.path - g.side, z1: g.z + g.path + g.side };
}

/** The ground it leaves at a point that stood at `ground`; undefined out of its reach. */
export function momentGround(g: MomentGround, x: number, z: number, ground: number): number | undefined {
  const along = Math.abs(x - g.x) / g.half,
    across = Math.abs(z - g.z);
  if (along >= 1 || across >= g.path + g.side) return undefined;
  // Straight down from the quay, as a deck hinged there lies.
  const top = ground + (g.low - ground) * Math.min(1, (1 - along) * 1.06);
  if (across <= g.path) return Math.min(ground, top);
  // Beside the path the banks keep their level at the ends, and the middle goes down to the bed.
  const beside = ground + (g.bed - ground) * ease((1 - along) * 4);
  return Math.min(ground, top + (Math.min(top, beside) - top) * ease((across - g.path) / (g.side * 0.8)));
}

/** The patches it reshapes, nearest its middle first. */
export function momentTiles(map: MapDefinition): MineTile[] {
  const g = map.moment?.ground;
  if (!g) return [];
  const { x0, x1, z0, z1 } = reach(g),
    size = terrainPatchSize,
    tiles: (MineTile & { away: number })[] = [];
  for (let px = Math.floor(x0 / size); px * size < x1; px++)
    for (let pz = Math.floor(z0 / size); pz * size < z1; pz++)
      tiles.push({ x: g.x, z: g.z, px, pz, moment: true, away: Math.hypot((px + 0.5) * size - g.x, (pz + 0.5) * size - g.z) });
  return tiles.sort((a, b) => a.away - b.away || a.px - b.px || a.pz - b.pz).map(({ away: _, ...tile }) => tile);
}

/** The cuts a tile of new ground makes: a mine's, or this battlefield's great moment's. */
export function tileCells(map: MapDefinition, tile: MineTile): { key: string; depth: number }[] {
  if (!tile.moment) return mineCells(map, tile);
  const g = map.moment?.ground,
    cells: { key: string; depth: number }[] = [],
    n = terrainPatchSize / terrainResolution;
  if (!g) return cells;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const x = tile.px * n + i,
        z = tile.pz * n + j,
        wx = x * terrainResolution,
        wz = z * terrainResolution,
        hill = hillHeight(wx, wz, map),
        now = groundHeight(wx, wz, map) - hill,
        next = momentGround(g, wx, wz, now);
      if (next === undefined || next === now) continue;
      cells.push({ key: `${x},${z}`, depth: Math.round((baseGroundHeight(wx, wz, map) - hill - next) * 1000) / 1000 || 0 });
    }
  return cells;
}
