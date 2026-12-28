// The ground a great moment leaves (MomentPlan.ground), patch by patch, as a
// mine's crater is opened (src/mine-shape.ts): a pure function of the map, so a
// page digs the same ground from the patch's name alone.
import { baseGroundHeight, groundHeight, terrainPatchSize, terrainResolution, type MapDefinition } from "./map";
import { mineCells, type MineTile } from "./mine-shape";
import type { MomentGround } from "./moment-plan";

const ease = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

// How far the slope of a slide runs out into the ground beside it.
const apron = 3.5;
/** The square of ground it reshapes. */
function reach(g: MomentGround) {
  if (g.kind === "sag") return { x: g.x, z: g.z, x0: g.x - g.half, x1: g.x + g.half, z0: g.z - g.path - g.side, z1: g.z + g.path + g.side };
  const out = g.half + apron,
    { top, foot } = g;
  return {
    x: (top.x + foot.x) / 2,
    z: (top.z + foot.z) / 2,
    x0: Math.min(top.x, foot.x) - out,
    x1: Math.max(top.x, foot.x) + out,
    z0: Math.min(top.z, foot.z) - out,
    z1: Math.max(top.z, foot.z) + out,
  };
}

/** The ground it leaves at a point that stood at `ground`; undefined out of its reach. */
export const momentGround = (g: MomentGround, x: number, z: number, ground: number) =>
  g.kind === "sag" ? sag(g, x, z, ground) : slide(g, x, z, ground);

function slide(g: Extract<MomentGround, { kind: "slide" }>, x: number, z: number, ground: number): number | undefined {
  const dx = g.foot.x - g.top.x,
    dz = g.foot.z - g.top.z,
    long = Math.hypot(dx, dz),
    down = ((x - g.top.x) * dx + (z - g.top.z) * dz) / long,
    // It spreads as it runs down.
    across = Math.abs((x - g.top.x) * dz - (z - g.top.z) * dx) / long - g.half * (0.8 + 0.2 * Math.min(1, down / long));
  if (down <= 0 || down >= long || across >= apron) return undefined;
  const clods = 0.04 * Math.sin(x * 1.9 + z * 0.7) * Math.sin(z * 1.6 - x * 0.5),
    slope = g.high + (g.low - g.high) * (down / long) + clods * Math.min(1, down, long - down);
  // Into the old ground at its sides and its head. At its foot it runs in under
  // the old ground: eased down to it, its last metres would be too steep to climb.
  const share = ease(1 - across / apron) * ease(down / 0.9);
  return ground + ((long - down < 4 ? Math.max(slope, ground) : slope) - ground) * share;
}

function sag(g: Extract<MomentGround, { kind: "sag" }>, x: number, z: number, ground: number): number | undefined {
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
  const { x, z, x0, x1, z0, z1 } = reach(g),
    size = terrainPatchSize,
    tiles: (MineTile & { away: number })[] = [];
  for (let px = Math.floor(x0 / size); px * size < x1; px++)
    for (let pz = Math.floor(z0 / size); pz * size < z1; pz++)
      tiles.push({ x, z, px, pz, moment: true, away: Math.hypot((px + 0.5) * size - x, (pz + 0.5) * size - z) });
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
        now = groundHeight(wx, wz, map),
        next = momentGround(g, wx, wz, now);
      if (next === undefined || next === now) continue;
      cells.push({ key: `${x},${z}`, depth: Math.round((baseGroundHeight(wx, wz, map) - next) * 1000) / 1000 || 0 });
    }
  return cells;
}
