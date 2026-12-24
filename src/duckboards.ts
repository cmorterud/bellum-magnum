// The planks along a trench floor: where they lie, and whether the ground
// still holds them up.
import type { Vec } from "./engine/vec";
import { baseGroundHeight, groundHeight, hillHeight, type MapDefinition } from "./map";

// Where a board rests on the ground.
export const boardOffsets = [
  [0, 0],
  [-0.6, 0],
  [0.6, 0],
  [0, -0.85],
  [0, 0.85],
];

// Shared by visible planks and footstep classification. Cosmetic, with no collider.
export function duckboards(map: MapDefinition): Vec[] {
  return (map.terrain?.trenchLines ?? [])
    .flatMap((line) =>
      line.sections.flatMap((s) => {
        const points: Vec[] = [];
        for (let z = s.z - s.length / 2 + 1; z < s.z + s.length / 2; z += 2) points.push({ x: s.x, z });
        return points;
      }),
    )
    .filter((p) =>
      boardOffsets.every(([dx, dz]) => Math.abs(baseGroundHeight(p.x + dx, p.z + dz, map) - hillHeight(p.x + dx, p.z + dz, map)) < 0.06),
    );
}
export function intactBoard(p: Vec, map: MapDefinition) {
  return boardOffsets.every(([dx, dz]) => Math.abs(groundHeight(p.x + dx, p.z + dz, map) - hillHeight(p.x + dx, p.z + dz, map)) < 0.06);
}
