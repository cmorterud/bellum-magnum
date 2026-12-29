import { groundHeight, dist, playArea, type MapDefinition, type Box, type Depression } from "./map";
import type { Vec } from "./engine/vec";
import { layoutOf } from "./ypres-layout";

export interface FarmFront {
  tracks: { points: Vec[]; width: number }[];
  pools: Vec[];
}
export const farmDrainage: Depression[] = [
  { x: -2, z: -44, radiusX: 2.4, radiusZ: 6, depth: 0.28 },
  { x: 1, z: -34, radiusX: 2.8, radiusZ: 7, depth: 0.38 },
  { x: -1, z: -22, radiusX: 2.4, radiusZ: 6, depth: 0.27 },
];
export function buildFarmFront(map: MapDefinition): { parts: Box[]; farm: FarmFront } {
  const parts: Box[] = [];
  const { widened } = layoutOf(map);
  const place = (
    id: string,
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    kind: Box["kind"],
    farmProp?: Box["farmProp"],
    lift = 0,
  ) => {
    if (Math.abs(x) > playArea(map).width / 2 - 4 || Math.abs(z) > playArea(map).depth / 2 - 3) return;
    if (Object.values(map.spawn).some((p) => dist(p, { x, z }) < 13)) return;
    // Flags, and the landmarks the deeper field puts its flags beside.
    if ([...map.sectors, ...(map.landmarks ?? [])].some((p) => dist(p, { x, z }) < 3)) return;
    if (map.terrain?.firingPositions?.some((p) => Math.abs(x - p.x) < w / 2 + 1.3 && Math.abs(z - p.z) < d / 2 + 1.3)) return;
    // Keep whole footprints off rounded shoulders, trench lanes and entrances.
    const levels: number[] = [];
    for (let px = x - w / 2 - 0.7; px <= x + w / 2 + 0.701; px += 0.4)
      for (let pz = z - d / 2 - 0.7; pz <= z + d / 2 + 0.701; pz += 0.4) levels.push(groundHeight(px, pz, map));
    if (Math.min(...levels) < 1.6 || Math.max(...levels) - Math.min(...levels) > 0.45) return;
    if (
      [...map.boxes, ...parts].some(
        (b) =>
          Math.abs(b.x - x) < (b.w + w) / 2 + 0.18 &&
          Math.abs(b.z - z) < (b.d + d) / 2 + 0.18 &&
          (b.baseY ?? 0) + b.h > Math.min(...levels) + lift,
      )
    )
      return;
    const bottom = Math.min(...levels) - 0.025;
    parts.push({
      id: `farm-${id}`,
      landmark: "farm",
      kind,
      x,
      z,
      w,
      d,
      h: h + groundHeight(x, z, map) - bottom,
      baseY: bottom + lift,
      ...(farmProp ? { farmProp, footingY: bottom } : {}),
    });
  };
  // The supply districts are asymmetric, behind each force's front line.
  for (const [group, ax, cz] of [
    ["west", -55, -49],
    ["east", 55, 43],
  ] as const) {
    const cx = widened({ x: ax, z: cz }).x;
    for (let i = 0; i < 7; i++)
      place(
        `${group}-crate-${i}`,
        cx + (i % 3) * 2.1 - 2.2,
        cz + Math.floor(i / 3) * 2.4,
        1.1,
        0.9,
        0.65 + (i % 2) * 0.13,
        "wood",
        "crate",
      );
    // On the deeper Ypres the German dump is served by the field railway
    // (src/german-line.ts): carts stay a British sight.
    if (!(map.layoutRear && cx > 0)) place(`${group}-cart`, cx + 2, cz - 4, 2.8, 1.5, 0.85, "wood", "cart");
    for (let i = 0; i < 6; i++)
      place(`${group}-orchard-${i}`, cx - 8 + (i % 3) * 4.2, cz - 8 + Math.floor(i / 3) * 4.6, 0.45, 0.45, 2.9 + (i % 3) * 0.45, "tree");
  }
  // Broken farm boundaries offer crouched pauses without screening standing fire.
  for (const [group, ax, cz] of [
    ["north", -8, -55],
    ["south", 8, 52],
    ["west-yard", -33, -43],
    ["east-yard", 34, 49],
    ["drain-edge", -10, -24],
    ["ruined-garden", 9, 28],
    ["west-orchard", -66, -56],
    ["east-orchard", 63, 55],
    ["west-reserve", -34, 22],
    ["east-reserve", 34, -28],
  ] as const) {
    const cx = widened({ x: ax, z: cz }).x;
    for (let i = 0; i < 5; i++) {
      const z = cz + (i - 2) * 3.3;
      place(`${group}-post-${i}`, cx, z, 0.16, 0.16, 0.9, "wood", "fence");
      if (i === 1 || i === 3) continue; // broad gaps rather than a continuous barrier
      place(`${group}-rail-${i}`, cx, z + 1.15, 0.14, 2.05, 0.13, "wood", "fence", 0.48);
    }
    for (let i = 0; i < 3; i++) place(`${group}-stone-${i}`, cx + 2.4 + i * 2.5, cz + 4, 1.6, 0.45, 0.65 + (i % 2) * 0.2, "masonry");
    if (!(map.layoutRear && cx > 0)) place(`${group}-cart`, cx - 2.5, cz - 5.5, 2.8, 1.5, 0.82, "wood", "cart");
  }
  // Low, discontinuous garden walls make the existing farmhouse read as a place.
  const house = map.landmarks?.find((l) => l.kind === "farmhouse");
  if (house)
    for (const [i, [dx, dz, w, d]] of [
      [-6, -5, 2.4, 0.4],
      [5, -5, 2.4, 0.4],
      [-6, 5, 2.4, 0.4],
      [5, 5, 2.4, 0.4],
      [-7, 1, 0.4, 2.1],
      [7, -1, 0.4, 2.1],
    ].entries())
      place(`house-garden-${i}`, house.x + dx, house.z + dz, w, d, 0.8, "masonry");
  for (const [i, bay] of (map.terrain?.shelterBays ?? []).entries()) {
    const x = bay.x + 1.15,
      z = bay.z + 1.1,
      w = 0.55,
      d = 0.5;
    const y = groundHeight(x, z, map);
    if (
      y < 0.1 &&
      [
        [-0.4, -0.4],
        [0.4, 0.4],
        [-0.4, 0.4],
        [0.4, -0.4],
      ].every(([dx, dz]) => Math.abs(groundHeight(x + dx, z + dz, map) - y) < 0.04)
    )
      parts.push({
        id: `farm-bay-cache-${i}`,
        landmark: "farm",
        kind: "wood",
        farmProp: "crate",
        x,
        z,
        w,
        d,
        h: 0.55,
        baseY: y,
        footingY: y,
      });
  }
  // Trunks have no dense crowns; their real colliders disappear as they fall.
  for (const b of parts) if (b.kind === "tree") b.treeStyle = "bare";
  return {
    parts,
    farm: {
      tracks: [
        {
          width: 2.8,
          points: [
            { x: -65, z: -37 },
            { x: -54, z: -46 },
            { x: -34, z: -49 },
            { x: -12, z: -53 },
          ].map(widened),
        },
        {
          width: 2.7,
          points: [
            { x: 66, z: 34 },
            { x: 55, z: 44 },
            { x: 35, z: 49 },
            { x: 12, z: 54 },
          ].map(widened),
        },
      ],
      pools: (map.terrain?.shelterBays ?? [])
        .filter((_, i) => i % 2 === 0)
        .slice(0, 4)
        .map((p) => ({ x: p.x, z: p.z })),
    },
  };
}
