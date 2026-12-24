import { baseGroundHeight, groundHeight, type MapDefinition } from "./map";
import type { ForestFloorProp } from "./forest-floor";
import { lookNoise } from "./battlefield-look";
import { dressed } from "./map-traits";

// The ground of a town (Mons): setts wall to wall, and the yards behind the
// houses cut out of them in gravel or as kitchen gardens. The map lists its
// yards (MapDefinition.yards, laid by src/mons-city.ts).
const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const inside = (yard: { x: number; z: number; w: number; d: number }, x: number, z: number) =>
  1 - smooth(-0.5, 0.7, Math.max(Math.abs(x - yard.x) - yard.w / 2, Math.abs(z - yard.z) - yard.d / 2));
export function villageYardSurface(map: MapDefinition, x: number, z: number) {
  const ground = { paving: 0, gravel: 0, garden: 0, path: 0 };
  if (!dressed(map, "village-outdoors")) return ground;
  for (const yard of map.yards ?? []) ground[yard.surface] = Math.max(ground[yard.surface], inside(yard, x, z));
  ground.garden *= 1 - ground.gravel;
  ground.paving *= 1 - Math.max(ground.gravel, ground.garden);
  return ground;
}
export const villagePaving = (map: MapDefinition, x: number, z: number) => (map.yards ? villageYardSurface(map, x, z).paving : 0);

/** Beans and ferns in the kitchen gardens, clear of walls and fresh craters. */
export function villageGardenProps(map: MapDefinition): ForestFloorProp[] {
  if (!dressed(map, "village-outdoors")) return [];
  const props: ForestFloorProp[] = [],
    gardens = (map.yards ?? []).filter((y) => y.surface === "garden"),
    each = Math.floor(150 / Math.max(1, gardens.length));
  for (const yard of gardens) {
    const walls = map.boxes.filter((b) => Math.abs(b.x - yard.x) < (yard.w + b.w) / 2 && Math.abs(b.z - yard.z) < (yard.d + b.d) / 2);
    for (let i = 0, kept = 0; i < 70 && kept < each; i++) {
      const x = yard.x + (lookNoise(i * 7.1, 19 + yard.x) - 0.5) * (yard.w - 1.5),
        z = yard.z + (lookNoise(i * 5.7, 37 + yard.z) - 0.5) * (yard.d - 1.5),
        y = groundHeight(x, z, map);
      if (
        walls.some((b) => Math.abs(x - b.x) < b.w / 2 + 0.6 && Math.abs(z - b.z) < b.d / 2 + 0.6) ||
        y < baseGroundHeight(x, z, map) - 0.05 ||
        [
          [-0.4, 0],
          [0.4, 0],
          [0, -0.4],
          [0, 0.4],
        ].some(([dx, dz]) => Math.abs(groundHeight(x + dx, z + dz, map) - y) > 0.1)
      )
        continue;
      const fern = i % 3 === 0;
      props.push({
        x,
        z,
        y: y + 0.008,
        yaw: i * 137.5,
        shape: fern ? "fern" : "grass",
        scale: fern ? [0.55, 0.24, 0.55] : [0.6, 0.17 + (i % 4) * 0.025, 0.6],
        radius: 0.45,
        tint: fern ? "#67784b" : "#83845a",
      });
      kept++;
    }
  }
  return props;
}
