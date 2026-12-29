import { baseGroundHeight, terrainPatchSize, terrainResolution, type MapDefinition } from "./map";
import { insideFlood, trackDistance, type Flood } from "./standing-water";

// The Hanebeek in August 1917: shelling had broken the stream's banks, and it
// lay across the whole of no man's land as a belt of water and mud, some 25 m
// wide. It is the crossing at Ypres. Four duckboard tracks go over it, quick
// and in full view; anyone else wades, slowly, among drowned shell holes that
// hide him to the shoulders.
export const hanebeek: Flood = {
  level: 1.95,
  banks: [
    { z: -96, west: -16, east: 18 },
    { z: -79, west: -14, east: 17 },
    { z: -50, west: -8, east: 13 },
    { z: -25, west: -14, east: 15 },
    { z: 0, west: -10, east: 12 },
    { z: 24, west: -14, east: 13 },
    { z: 50, west: -11, east: 17 },
    { z: 79, west: -8, east: 13 },
    { z: 96, west: -9, east: 14 },
  ],
  tracks: [
    [
      { x: -38, z: -45 },
      { x: -15, z: -41 },
      { x: 0, z: -44 },
      { x: 15, z: -41 },
      { x: 33, z: -43 },
    ],
    [
      { x: -38, z: -21 },
      { x: -15, z: -23 },
      { x: 0, z: -21 },
      { x: 15, z: -25 },
      { x: 33, z: -24 },
    ],
    [
      { x: -38, z: 29 },
      { x: -15, z: 31 },
      { x: 0, z: 27 },
      { x: 15, z: 30 },
      { x: 33, z: 28 },
    ],
    [
      { x: -38, z: 53 },
      { x: -15, z: 50 },
      { x: 0, z: 53 },
      { x: 15, z: 51 },
      { x: 33, z: 53 },
    ],
  ],
};

export const hanebeekRules = {
  // Water over the mud away from any shell hole, and how far it wanders:
  // knee-deep in places, with bars of mud breaking the surface in others.
  depth: 0.42,
  bars: 0.32,
  // The bed shelves down from the bank over this many metres.
  shelve: 3.5,
  // No shell hole is deeper than this under water, so nobody is out of his depth.
  deepest: 0.95,
  // Tracks and banks stand this far clear of it.
  proud: 0.1,
  // Dry ground kept round the culvert.
  culvert: 7,
};
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// Digs the valley into the finished relief, a cell at a time: down to the
// flood's bed between the banks, and never below the water under a track, along
// a bank or round the culvert, whatever shell holes were cut there before.
export function cutHanebeek(map: MapDefinition, flood: Flood, dry: { x: number; z: number }[]) {
  // The ground as it would lie with no shell hole cut in it.
  const bare: MapDefinition = { ...map, terrain: { ...map.terrain!, relief: undefined } };
  const relief = map.terrain!.relief!,
    grid = relief.grid!,
    R = hanebeekRules,
    rows = Math.round(94 / terrainResolution);
  // The rolling ground dips below the water in places: lift it under the
  // tracks and the banks, so that what is left to stand clear of the flood can.
  const roll = map.terrain!.elevation!,
    dryAt = flood.level + R.proud + 0.08;
  for (let row = 0; row < roll.rows; row++)
    for (let col = 0; col < roll.columns; col++) {
      const x = roll.originX + col * roll.spacing,
        z = roll.originZ + row * roll.spacing;
      if (x < -39 || x > (map.layoutBend ? 39 : 35)) continue;
      const near =
        trackDistance(flood, x, z) < 4 ||
        Math.abs(insideFlood(flood, x, z)) < 4.5 ||
        dry.some((p) => Math.hypot(x - p.x, z - p.z) < R.culvert + 4);
      if (!near) continue;
      // Not the floor of a trench that a track leads out from: it stood up as a ridge on the bank.
      const lies = baseGroundHeight(x, z, bare);
      if (lies > 1.2) roll.values[row * roll.columns + col] += Math.max(0, dryAt - lies);
    }
  let lastX = NaN,
    lastZ = NaN;
  for (let iz = -rows; iz <= rows; iz++)
    for (let ix = Math.round(-39 / terrainResolution); ix <= Math.round((map.layoutBend ? 38 : 34) / terrainResolution); ix++) {
      const x = ix * terrainResolution,
        z = iz * terrainResolution,
        at = (iz - grid.originZ) * grid.columns + ix - grid.originX,
        was = grid.values[at],
        inside = insideFlood(flood, x, z),
        track = trackDistance(flood, x, z);
      if (inside < -1.5 && track > 2.2) continue;
      const base = baseGroundHeight(x, z, bare);
      let ground = base - was;
      if (inside > 0) {
        const wander = Math.sin(x * 0.55 + Math.sin(z * 0.31) * 1.7) * Math.sin(z * 0.43 + Math.sin(x * 0.27) * 1.3);
        const bed = flood.level + R.proud - (R.proud + R.depth + R.bars * wander) * smooth(inside / R.shelve);
        ground = Math.max(flood.level - R.deepest, Math.min(ground, bed));
      }
      // How much of the ground here has to stay clear of the water.
      let kept = Math.max(smooth((1.9 - track) / 1), smooth(1.5 - Math.abs(inside)));
      for (const p of dry) kept = Math.max(kept, smooth((R.culvert + 2 - Math.hypot(x - p.x, z - p.z)) / 2));
      const clear = Math.min(base, flood.level + R.proud);
      if (ground < clear) ground += (clear - ground) * kept;
      const cut = Math.max(0, base - ground);
      if (Math.abs(cut - was) < 0.001) continue;
      grid.values[at] = cut;
      const x0 = Math.floor((x - terrainResolution) / terrainPatchSize),
        z0 = Math.floor((z - terrainResolution) / terrainPatchSize),
        x1 = Math.floor((x + terrainResolution) / terrainPatchSize),
        z1 = Math.floor((z + terrainResolution) / terrainPatchSize);
      // In the middle of the patch that was marked last.
      if (x0 === x1 && z0 === z1 && x0 === lastX && z0 === lastZ) continue;
      for (const px of [x0, x1]) for (const pz of [z0, z1]) relief.patches[`${px},${pz}`] = true;
      lastX = x1;
      lastZ = z1;
    }
}
