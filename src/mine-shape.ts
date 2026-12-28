// The shape of a mine's crater (src/mine.ts): a steep bowl with a raised lip
// and a skirt of thrown earth, as Hawthorn Ridge and Lochnagar still have.
// The new ground is a pure function of the map, the mine and the ground as it
// stood, worked out in plain arithmetic, so a page digs the same crater from
// the mine's name alone (twenty thousand ground cells never travel).
import { baseGroundHeight, groundHeight, hillHeight, terrainPatchSize, terrainResolution, type MapDefinition } from "./map";

export const mineShape = {
  // The bowl's flat floor: its level, and how far out it runs.
  floor: -0.5,
  pit: 3,
  // The wall's rise per metre: as steep as any shell hole's side
  // (src/destruction.ts), so whoever is in the crater can walk out of it anywhere.
  wall: 0.45,
  // How far the lip stands above the unbroken ground, and how broad its top is.
  lip: 1.6,
  crest: 1.3,
  // How far the thrown earth runs down from the lip to the old ground.
  skirt: 7,
  // The rim wanders in and out by this share, and the earth lies in clods this high.
  wander: 0.07,
  clods: 0.07,
};

/** A tile of a mine's crater: one 8 m patch of ground, by its patch numbers. */
export interface MineTile {
  x: number;
  z: number;
  px: number;
  pz: number;
  /** A patch of the battlefield's great moment instead (src/moment-ground.ts). */
  moment?: true;
}

const topOf = (map: MapDefinition) => (map.terrain?.bankHeight ?? 0) + mineShape.lip;
/** Middle to the inner edge of the lip. */
export const mineRim = (map: MapDefinition) => mineShape.pit + (topOf(map) - mineShape.floor) / mineShape.wall;
/** Middle to the last of the thrown earth. */
export const mineReach = (map: MapDefinition) => (mineRim(map) + mineShape.crest + mineShape.skirt) * (1 + mineShape.wander);

// Smooth noise, -1 to 1, from whole-number hashes: the same on every machine.
function lattice(ix: number, iz: number) {
  let h = Math.imul(ix, 0x27d4eb2d) ^ Math.imul(iz, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return ((h ^ (h >>> 13)) >>> 0) / 2147483648 - 1;
}
function noise(x: number, z: number, size: number) {
  const ix = Math.floor(x / size),
    iz = Math.floor(z / size),
    tx = x / size - ix,
    tz = z / size - iz,
    u = tx * tx * (3 - 2 * tx),
    v = tz * tz * (3 - 2 * tz);
  const a = lattice(ix, iz) + (lattice(ix + 1, iz) - lattice(ix, iz)) * u,
    b = lattice(ix, iz + 1) + (lattice(ix + 1, iz + 1) - lattice(ix, iz + 1)) * u;
  return a + (b - a) * v;
}

/** The ground a mine leaves at a point that stood at `ground`, both above the hillside; undefined out of its reach. */
export function mineGround(map: MapDefinition, mine: { x: number; z: number }, x: number, z: number, ground: number): number | undefined {
  const S = mineShape,
    dx = x - mine.x,
    dz = z - mine.z,
    r = Math.sqrt(dx * dx + dz * dz) * (1 + S.wander * noise(x, z, 9)),
    rim = mineRim(map),
    top = topOf(map),
    out = rim + S.crest;
  if (r >= out + S.skirt) return undefined;
  const clod = S.clods * noise(x, z, 2.3);
  if (r <= S.pit) return S.floor + Math.max(0, clod) * 0.5;
  if (r < rim) return S.floor + (r - S.pit) * S.wall + clod;
  if (r <= out) return top + clod;
  const t = (r - out) / S.skirt;
  return (top + clod) * (1 - t) + ground * t;
}

/** The patches of ground a mine reshapes, nearest its middle first. */
export function mineTiles(map: MapDefinition, mine: { x: number; z: number }): MineTile[] {
  const reach = mineReach(map),
    size = terrainPatchSize,
    tiles: (MineTile & { away: number })[] = [];
  for (let px = Math.floor((mine.x - reach) / size); px <= Math.floor((mine.x + reach) / size); px++)
    for (let pz = Math.floor((mine.z - reach) / size); pz <= Math.floor((mine.z + reach) / size); pz++) {
      // The nearest point of the patch to the mine.
      const nx = Math.max(px * size, Math.min((px + 1) * size, mine.x)) - mine.x,
        nz = Math.max(pz * size, Math.min((pz + 1) * size, mine.z)) - mine.z;
      if (nx * nx + nz * nz >= reach * reach) continue;
      const mx = (px + 0.5) * size - mine.x,
        mz = (pz + 0.5) * size - mine.z;
      tiles.push({ x: mine.x, z: mine.z, px, pz, away: mx * mx + mz * mz });
    }
  return tiles.sort((a, b) => a.away - b.away || a.px - b.px || a.pz - b.pz).map(({ away: _, ...tile }) => tile);
}

/** The cuts a tile of the crater makes in the ground as it stands now (a raised lip is a negative cut). */
export function mineCells(map: MapDefinition, tile: MineTile): { key: string; depth: number }[] {
  const cells: { key: string; depth: number }[] = [],
    n = terrainPatchSize / terrainResolution;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const x = tile.px * n + i,
        z = tile.pz * n + j,
        wx = x * terrainResolution,
        wz = z * terrainResolution;
      if (Math.abs(wx) >= map.width / 2 - 1 || Math.abs(wz) >= map.depth / 2 - 1) continue;
      const hill = hillHeight(wx, wz, map),
        next = mineGround(map, tile, wx, wz, groundHeight(wx, wz, map) - hill);
      if (next === undefined) continue;
      cells.push({ key: `${x},${z}`, depth: Math.round((baseGroundHeight(wx, wz, map) - hill - next) * 1000) / 1000 || 0 });
    }
  return cells;
}
