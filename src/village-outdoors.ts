import { baseGroundHeight, groundHeight, type Box, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import type { ForestFloorProp } from "./forest-floor";
import { lookNoise } from "./battlefield-look";
import { dressed } from "./map-traits";

export type VillageYard = { id: string; name: string; x: number; z: number; w: number; d: number; surface: "paving" | "gravel" | "garden" };
// Each building's outdoor room on its street side, filled in by
// addVillageOutdoors from wherever the buildings stand: paving before the
// public buildings, gravel at the works and yards, gardens behind houses.
export const villageYards: VillageYard[] = [];
const yardSurface: Record<string, VillageYard["surface"]> = {
  manor: "paving",
  hall: "paving",
  inn: "paving",
  stable: "gravel",
  smithy: "gravel",
  bakery: "gravel",
  school: "gravel",
  farm: "garden",
  cottage: "garden",
};
function layYards(map: MapDefinition) {
  villageYards.length = 0;
  for (const b of map.buildings ?? []) {
    const surface = yardSurface[b.id] ?? "garden";
    // In front (north, the street side) for most; the barns' doors face west.
    const west = b.id === "stable" || b.id === "smithy";
    villageYards.push(
      west
        ? { id: b.id, name: b.name + " yard", x: b.x - b.w / 2 - 4.5, z: b.z, w: 8, d: Math.min(16, b.d + 2), surface }
        : { id: b.id, name: b.name + " forecourt", x: b.x, z: b.z - b.d / 2 - 4.5, w: Math.min(22, b.w + 5), d: 8, surface },
    );
    if (!west)
      villageYards.push({
        id: b.id + "-rear",
        name: b.name + " garden",
        x: b.x,
        z: b.z + b.d / 2 + 4.5,
        w: Math.min(22, b.w + 4),
        d: 7,
        surface: "garden",
      });
  }
}
const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const yardWeight = (yard: VillageYard, x: number, z: number) =>
  1 - smooth(-0.5, 0.7, Math.max(Math.abs(x - yard.x) - yard.w / 2, Math.abs(z - yard.z) - yard.d / 2));
export function villagePaving(map: MapDefinition, x: number, z: number) {
  if (!dressed(map, "village-outdoors")) return 0;
  let value = 0;
  for (const yard of villageYards) if (yard.surface === "paving") value = Math.max(value, yardWeight(yard, x, z));
  return value;
}
export function villageYardSurface(map: MapDefinition, x: number, z: number) {
  let paving = 0,
    gravel = 0,
    garden = 0,
    path = 0;
  if (!dressed(map, "village-outdoors")) return { paving, gravel, garden, path };
  for (const yard of villageYards) {
    const weight = yardWeight(yard, x, z);
    if (yard.surface === "paving") paving = Math.max(paving, weight);
    else if (yard.surface === "gravel") gravel = Math.max(gravel, weight);
    else garden = Math.max(garden, weight);
  }
  for (const lane of yardPaths(map)) path = Math.max(path, 1 - smooth(0.65, 1.3, segmentDistance({ x, z }, lane.a, lane.b)));
  return { paving, gravel, garden: garden * (1 - path), path };
}
function segmentDistance(p: Vec, a: Vec, b: Vec) {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
}
const paths = new WeakMap<NonNullable<MapDefinition["buildings"]>, { a: Vec; b: Vec }[]>();
export function yardPaths(map: MapDefinition) {
  if (!dressed(map, "village-outdoors") || !map.buildings) return [];
  let found = paths.get(map.buildings);
  if (found) return found;
  found = [];
  // Kit buildings know their real doors.
  for (const building of map.buildings)
    for (const a of building.kit?.entrances ?? []) {
      let closest: Vec | undefined,
        best = Infinity;
      for (const street of map.streets ?? [])
        for (let i = 1; i < street.points.length; i++) {
          const p = street.points[i - 1],
            q = street.points[i],
            dx = q.x - p.x,
            dz = q.z - p.z;
          const t = Math.max(0, Math.min(1, ((a.x - p.x) * dx + (a.z - p.z) * dz) / (dx * dx + dz * dz || 1)));
          const b = { x: p.x + dx * t, z: p.z + dz * t },
            distance = Math.hypot(a.x - b.x, a.z - b.z);
          if (distance < best) {
            closest = b;
            best = distance;
          }
        }
      if (closest) found.push({ a, b: closest });
    }
  for (const building of map.buildings)
    if (!building.kit)
      for (const side of ["north", "south", "west", "east"] as const) {
        const alongX = side === "north" || side === "south",
          length = alongX ? building.w : building.d,
          count = Math.ceil(length / 2.5);
        // Match the real omitted doorway panel, including even-panel offsets.
        const offset = -length / 2 + ((Math.floor(count / 2) + 0.5) * length) / count;
        const a = {
          x: building.x + (alongX ? offset : (side === "west" ? -1 : 1) * (building.w / 2 + 0.7)),
          z: building.z + (alongX ? (side === "north" ? -1 : 1) * (building.d / 2 + 0.7) : offset),
        };
        let closest: Vec | undefined,
          best = Infinity;
        for (const street of map.streets ?? [])
          for (let i = 1; i < street.points.length; i++) {
            const p = street.points[i - 1],
              q = street.points[i],
              dx = q.x - p.x,
              dz = q.z - p.z;
            const t = Math.max(0, Math.min(1, ((a.x - p.x) * dx + (a.z - p.z) * dz) / (dx * dx + dz * dz || 1)));
            const b = { x: p.x + dx * t, z: p.z + dz * t },
              distance = Math.hypot(a.x - b.x, a.z - b.z);
            if (distance < best) {
              closest = b;
              best = distance;
            }
          }
        if (closest) found.push({ a, b: closest });
      }
  paths.set(map.buildings, found);
  return found;
}
export function villageStreetClearance(map: MapDefinition, x: number, z: number) {
  let nearest = Infinity;
  for (const street of map.streets ?? [])
    for (let i = 1; i < street.points.length; i++)
      nearest = Math.min(nearest, segmentDistance({ x, z }, street.points[i - 1], street.points[i]) - street.width / 2);
  return nearest;
}
export function addVillageOutdoors(map: MapDefinition) {
  layYards(map);
  const add = (
    id: string,
    prop: NonNullable<Box["farmProp"]>,
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    kind: Box["kind"] = "wood",
  ) => {
    const radius = Math.hypot(w, d) / 2;
    if (
      villageStreetClearance(map, x, z) < radius + 0.35 ||
      yardPaths(map).some((l) => segmentDistance({ x, z }, l.a, l.b) < radius + 1.35) ||
      map.buildings!.some((b) => Math.abs(x - b.x) < (w + b.w) / 2 + 1.6 && Math.abs(z - b.z) < (d + b.d) / 2 + 1.6) ||
      map.boxes.some((b) => Math.abs(x - b.x) < (w + b.w) / 2 + 0.35 && Math.abs(z - b.z) < (d + b.d) / 2 + 0.35) ||
      Object.values(map.spawn).some((s) => Math.hypot(x - s.x, z - s.z) < 14)
    )
      return;
    map.boxes.push({ id: "village-outdoor-" + id, x, z, w, d, h, kind, farmProp: prop, baseY: groundHeight(x, z, map) });
    for (const side of [-1, 1]) map.navigationPoints!.push({ x: x + side * (w / 2 + 1.2), z });
  };
  // Yard furniture beside each building's door, never on the door axis.
  const furniture: [NonNullable<Box["farmProp"]>, number, number, number][] = [
    ["bench", 2.2, 0.7, 0.92],
    ["crate", 1.4, 1, 0.85],
    ["barrels", 1.7, 1.3, 0.94],
    ["worktable", 1.8, 1, 0.82],
    ["planter", 2.1, 0.85, 0.76],
    ["timber", 2.2, 0.9, 0.88],
    ["cart", 2.4, 1.3, 0.95],
    ["trough", 2.1, 1, 0.88],
  ];
  for (const [i, b] of (map.buildings ?? []).entries())
    for (const side of [-1, 1]) {
      const west = b.id === "stable" || b.id === "smithy";
      for (const k of [0, 1]) {
        const [prop, w, d, h] = furniture[(i * 3 + k * 2 + (side > 0 ? 1 : 0)) % furniture.length];
        const x = west ? b.x - b.w / 2 - 3.5 - k * 3 : b.x + side * (5.8 + k * 2.6),
          z = west ? b.z + side * (5.5 + k * 1.5) : b.z - b.d / 2 - 3.2 - k * 2.2;
        add(b.id + "-" + prop + "-" + side + "-" + k, prop, x, z, w, d, h, prop === "trough" ? "masonry" : "wood");
      }
    }
  // Stopping places along the long streets: carts, barrels and timber stacks
  // a few metres off the carriageway, staggered side to side.
  for (const [n, street] of (map.streets ?? []).entries())
    for (let i = 1; i < street.points.length; i++) {
      const a = street.points[i - 1],
        c = street.points[i],
        length = Math.hypot(c.x - a.x, c.z - a.z);
      const nx = (c.z - a.z) / length,
        nz = -(c.x - a.x) / length;
      for (let s = 9; s < length - 6; s += 17) {
        const side = (Math.floor(s / 17) + n) % 2 ? 1 : -1,
          off = street.width / 2 + 1.6,
          t = s / length;
        const [prop, w, d, h] = furniture[(n * 5 + Math.floor(s)) % furniture.length];
        add(
          `street-${n}-${i}-${s}`,
          prop,
          a.x + (c.x - a.x) * t + nx * side * off,
          a.z + (c.z - a.z) * t + nz * side * off,
          w,
          d,
          h,
          prop === "trough" ? "masonry" : "wood",
        );
      }
    }
  // Yard trees: one or two in each garden, clear of paths and walls.
  let tree = 0;
  for (const yard of villageYards.filter((y) => y.surface === "garden"))
    for (const side of [-1, 1]) {
      const x = yard.x + side * (yard.w / 2 - 2.5),
        z = yard.z + (side > 0 ? 1 : -1) * 0.8;
      if (
        villageStreetClearance(map, x, z) < 1.5 ||
        yardPaths(map).some((l) => segmentDistance({ x, z }, l.a, l.b) < 1.7) ||
        map.boxes.some((b) => Math.abs(x - b.x) < b.w / 2 + 1 && Math.abs(z - b.z) < b.d / 2 + 1)
      )
        continue;
      map.vegetation!.push({
        id: "tree-village-yard-" + tree,
        x,
        z,
        w: 0.5,
        d: 0.5,
        h: 3.6 + (tree % 3) * 0.3,
        kind: "tree",
        treeStyle: "sparse",
        baseY: groundHeight(x, z, map),
      });
      tree++;
    }
}
export function villageGardenProps(map: MapDefinition): ForestFloorProp[] {
  if (!dressed(map, "village-outdoors")) return [];
  const props: ForestFloorProp[] = [];
  const gardens = villageYards.filter((y) => y.surface === "garden"),
    each = Math.floor(150 / Math.max(1, gardens.length));
  for (const yard of gardens)
    for (let i = 0, kept = 0; i < 70 && kept < each; i++) {
      const x = yard.x + (lookNoise(i * 7.1, 19 + yard.x) - 0.5) * (yard.w - 1.5),
        z = yard.z + (lookNoise(i * 5.7, 37 + yard.z) - 0.5) * (yard.d - 1.5),
        y = groundHeight(x, z, map);
      if (
        villageYardSurface(map, x, z).garden < 0.7 ||
        villageStreetClearance(map, x, z) < 0.6 ||
        map.boxes.some((b) => Math.abs(x - b.x) < b.w / 2 + 0.6 && Math.abs(z - b.z) < b.d / 2 + 0.6) ||
        y < 2 ||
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
  return props.slice(0, 150);
}
