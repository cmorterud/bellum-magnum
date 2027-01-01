// What years of living, farming and fighting leave lying about: telegraph
// lines, street lamps, sheaves and hay, broken kit, graves, ferns under the
// trees. Presentation only: nothing here collides, so everything a man could
// take for cover is either thin as a post, no higher than his shin, or out
// beyond the wire where nobody walks.
//
// Every piece is one of a few small shared meshes (`kits`), placed by a fixed
// hash of its position. `share` thins the loose pieces on lower graphics
// levels; the landmarks (poles, lamps) always stand.
import { groundHeight, hillHeight, playArea, type MapDefinition } from "./map";
import { backdropHeight, type BackdropBox } from "./backdrop";
import { woodZone, woodlandDensity } from "./verdun-forest";
import { villageRoad } from "./ground-surface";
import { mapTraits, type FieldDressing } from "./map-traits";
import { scatterHash } from "./ground-scatter";

type Part = Omit<BackdropBox, "x" | "y" | "z"> & { x?: number; y?: number; z?: number };
const box = (x: number, y: number, z: number, w: number, h: number, d: number, color: string, yaw = 0, lean = 0): Part => ({
  x,
  y,
  z,
  w,
  h,
  d,
  color,
  yaw,
  lean,
});

const pole = "#5b4f41",
  iron = "#3f403e",
  rust = "#6b4a36",
  straw = "#c3a75f",
  strawDark = "#a88c4a";
const arms = (y: number) => [
  box(0, y, 0, 0.09, 0.11, 1.7, "#4d4337"),
  box(0, y - 0.45, 0, 0.09, 0.11, 1.3, "#4d4337"),
  ...[-0.74, -0.36, 0.36, 0.74].map((z) => box(0, y + 0.11, z, 0.07, 0.13, 0.07, "#cfd4cd")),
];
// Parts of a sheaf: a waisted bundle splayed at the ears.
const sheaf = (x: number, z: number, yaw: number, lean: number): Part[] => [
  box(x, 0, z, 0.34, 0.52, 0.34, strawDark, yaw, lean),
  { ...box(x + Math.sin(-lean) * 0.5 * Math.cos(yaw), 0.46, z - Math.sin(-lean) * 0.5 * Math.sin(yaw), 0.46, 0.5, 0.46, straw, yaw, lean) },
];

/** The shared meshes, each built about its own foot. */
export const kits = {
  pole: [box(0, -0.4, 0, 0.17, 7.4, 0.17, pole), ...arms(6.35)],
  // Shelled: snapped at head height, the top lying in its wires.
  brokenPole: [
    box(0, -0.4, 0, 0.18, 2.9, 0.18, pole, 0.3, 0.09),
    box(-0.2, 2.35, 0.02, 0.08, 0.5, 0.07, "#85745c", 0.3, 0.2),
    box(0.9, 0.1, 0.4, 0.16, 3.9, 0.16, pole, 0.5, -1.5),
    box(4.1, 0.05, 2.1, 1.5, 0.1, 0.1, "#4d4337", 1.9),
  ],
  leaningPole: [box(0, -0.4, 0, 0.17, 6.9, 0.17, pole, 0, 0.16), box(-1.02, 6.0, 0, 0.09, 0.11, 1.6, "#4d4337", 0, 0.2)],
  lamp: [
    box(0, 0, 0, 0.24, 0.5, 0.24, iron),
    box(0, 0.5, 0, 0.11, 2.5, 0.11, iron),
    box(0, 2.75, 0, 0.5, 0.05, 0.06, iron),
    box(0, 3.0, 0, 0.26, 0.4, 0.26, "#cfc7a4"),
    { ...box(0, 3.4, 0, 0.42, 0.24, 0.42, "#2f302f"), shape: "spire" as const },
    box(0, 2.96, 0, 0.32, 0.05, 0.32, iron),
  ],
  // Cut corn stooked to dry: six sheaves leaning together.
  stook: [-0.42, 0, 0.42].flatMap((z) => [...sheaf(0.27, z, 0, 0.3), ...sheaf(-0.27, z, Math.PI, 0.3)]),
  sheaves: [
    { ...box(0, 0.02, 0, 0.95, 0.22, 0.34, strawDark, 0.4) },
    { ...box(0.35, 0.04, -0.18, 0.5, 0.26, 0.46, straw, 0.4) },
    { ...box(-0.5, 0.02, 0.55, 0.9, 0.2, 0.3, straw, 1.2) },
  ],
  haystack: [
    { ...box(0, 0, 0, 4.4, 2.1, 4.4, strawDark), shape: "crown" as const },
    { ...box(0, 0.7, 0, 4, 3.3, 4, straw), shape: "crown" as const },
    box(0, 3.7, 0, 0.1, 1, 0.1, pole),
  ],
  // A wooden grave cross, a helmet hung on it, over a low mound.
  grave: [
    { ...box(0, -0.12, 0.95, 0.75, 0.34, 1.9, "#7a6c55"), shape: "crown" as const },
    box(0, 0, 0, 0.09, 0.95, 0.05, "#8b7a60", 0, 0.05),
    box(-0.03, 0.62, 0, 0.55, 0.09, 0.05, "#8b7a60", 0, 0.05),
    { ...box(-0.05, 0.88, 0, 0.27, 0.15, 0.3, "#5a5b4b"), shape: "crown" as const },
  ],
  shells: [
    ...[0, 1, 2, 3, 4, 5].map((i) =>
      box(((i % 3) - 1) * 0.16, i > 2 ? 0.1 : 0, i > 2 ? 0.05 : 0, 0.105, 0.105, 0.62, i % 2 ? "#a98a4a" : "#8c7038", i * 0.05),
    ),
    box(0.5, 0, 0.35, 0.105, 0.105, 0.6, "#8c7038", 1.1),
    box(-0.52, 0, -0.28, 0.1, 0.1, 0.55, "#7b6335", 2.2),
  ],
  wheel: [
    ...Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2;
      return box(Math.cos(a) * 0.55, 0.05, Math.sin(a) * 0.55, 0.09, 0.09, 0.37, i > 7 ? "#4a3d30" : "#5c4c3a", -a);
    }),
    ...Array.from({ length: 5 }, (_, i) => box(0, 0.075, 0, 1.02, 0.05, 0.055, "#6a5842", (i / 5) * Math.PI)),
    box(0, 0.03, 0, 0.2, 0.16, 0.2, "#4a3d30", 0.4),
  ],
  planks: [
    box(0, 0, 0, 2.2, 0.05, 0.2, "#7d6c54", 0.2),
    box(0.3, 0.04, 0.12, 1.7, 0.05, 0.18, "#6c5c47", -0.35),
    box(-0.4, 0.02, -0.4, 1.3, 0.05, 0.16, "#87765c", 0.9),
    box(0.6, 0, 0.6, 0.5, 0.18, 0.4, "#5f5038", 0.5),
  ],
  crate: [
    box(0, 0, 0, 0.62, 0.05, 0.4, "#6e5f45"),
    box(0, 0, 0.19, 0.62, 0.27, 0.025, "#7a6a4e"),
    box(0.3, 0, 0, 0.025, 0.24, 0.4, "#66583f"),
    box(-0.55, 0, -0.1, 0.6, 0.03, 0.38, "#7a6a4e", 0.5),
    box(0.05, 0.05, -0.04, 0.3, 0.09, 0.2, "#8a7440", 0.2),
  ],
  tin: [box(0, 0, 0, 1.6, 0.025, 0.75, rust, 0.2, 0.05), box(0.3, 0.05, 0.4, 1.2, 0.025, 0.7, "#6f6a62", -0.5, -0.06)],
  // Rails and sleepers of a light railway torn up by shells.
  rails: [
    ...[-1.4, -0.7, 0, 0.7, 1.4].map((x) => box(x, 0, 0, 0.16, 0.1, 1.05, "#54483a", x * 0.05)),
    box(-0.1, 0.1, 0.3, 3.3, 0.08, 0.06, rust, 0.02),
    box(-0.4, 0.1, -0.3, 2.6, 0.08, 0.06, rust, -0.04, 0.02),
    box(1.6, 0.14, -0.25, 1.2, 0.08, 0.06, rust, -0.5, 0.28),
  ],
  // A new-sawn stack of offcuts and a drift of sawdust.
  sawdust: [
    { ...box(0, -0.14, 0, 1.5, 0.3, 1.2, "#8f7549"), shape: "crown" as const },
    box(1.1, 0, 0.4, 0.9, 0.06, 0.2, "#a18659", 0.6),
    box(-0.9, 0, 0.7, 0.7, 0.06, 0.18, "#8d744c", -0.4),
    box(0.4, 0.04, -0.95, 1.1, 0.06, 0.16, "#9a7f55", 0.2),
  ],
  splinters: [
    box(0, 0, 0, 1.9, 0.13, 0.15, "#5b4c3b", 0.1),
    box(0.75, 0.05, 0.05, 0.6, 0.08, 0.08, "#a08a66", 0.3),
    box(-0.6, 0, 0.5, 1.1, 0.07, 0.1, "#94805e", 1.0),
    box(0.3, 0, -0.55, 0.7, 0.06, 0.07, "#7b6a4f", -0.7),
  ],
} satisfies Record<string, Part[]>;
export type KitName = keyof typeof kits;

export interface DressingPiece {
  kit: KitName;
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  /** Metres round it that a shell clears it from. */
  radius: number;
}
/** A plant from the shared forest shapes (src/forest-geometry.ts, src/foliage.ts). */
export interface DressingPlant {
  shape: "fern" | "branch" | "bush" | "grass" | "root";
  x: number;
  y: number;
  z: number;
  yaw: number;
  size: [number, number, number];
  tint: string;
}
export interface FieldDressingPlan {
  pieces: DressingPiece[];
  plants: DressingPlant[];
  /** Wire segments, two points each. */
  wires: number[];
}

// How many loose pieces each kind of country has at full detail.
const country: Record<
  FieldDressing,
  { loose: [KitName, number][]; plants: number; lines: "standing" | "broken" | "none"; lamps?: true; harvest?: true }
> = {
  "harvest-village": {
    loose: [
      ["sheaves", 26],
      ["planks", 8],
      ["wheel", 5],
      ["crate", 8],
    ],
    plants: 90,
    lines: "standing",
    lamps: true,
    harvest: true,
  },
  "old-battlefield": {
    loose: [
      ["shells", 26],
      ["planks", 26],
      ["wheel", 12],
      ["crate", 22],
      ["tin", 20],
      ["rails", 14],
      ["grave", 16],
      ["splinters", 16],
    ],
    plants: 0,
    lines: "broken",
  },
  "shelled-wood": {
    loose: [
      ["splinters", 70],
      ["shells", 16],
      ["crate", 14],
      ["tin", 12],
      ["grave", 14],
      ["planks", 12],
    ],
    plants: 170,
    lines: "none",
  },
  "mountain-valley": {
    loose: [
      ["sawdust", 9],
      ["planks", 12],
      ["splinters", 14],
    ],
    plants: 170,
    lines: "none",
  },
};
export const dressingShare = { low: 0.35, medium: 0.7, high: 1 } as const;

/** Corn in rows and ricks past the wire. */
export const harvestCountry = (map: MapDefinition) => {
  const kind = mapTraits(map).country;
  return !!(kind && country[kind].harvest);
};

export function fieldDressing(map: MapDefinition, share = 1): FieldDressingPlan {
  const plan: FieldDressingPlan = { pieces: [], plants: [], wires: [] },
    kind = mapTraits(map).country;
  if (!kind || !map.terrain) return plan;
  const rules = country[kind],
    area = playArea(map),
    bank = map.terrain.bankHeight;
  const level = (x: number, z: number, r: number) => {
    const y = groundHeight(x, z, map);
    // On the open field, not a trench floor, a bed or a face.
    if (y < hillHeight(x, z, map) + bank - 0.35) return undefined;
    for (const [dx, dz] of [
      [r, 0],
      [-r, 0],
      [0, r],
      [0, -r],
    ])
      if (Math.abs(groundHeight(x + dx, z + dz, map) - y) > 0.12 + r * 0.16) return undefined;
    return y;
  };
  const clear = (x: number, z: number, r: number) =>
    !map.boxes.some((b) => Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r) &&
    !(map.vegetation ?? []).some((b) => b.kind !== "brush" && Math.hypot(x - b.x, z - b.z) < b.w / 2 + r) &&
    !(map.buildings ?? []).some((b) => Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r) &&
    !map.sectors.some((s) => Math.hypot(x - s.x, z - s.z) < 3) &&
    !Object.values(map.spawn).some((s) => Math.hypot(x - s.x, z - s.z) < 5) &&
    !plan.pieces.some((p) => Math.hypot(x - p.x, z - p.z) < p.radius + r);
  const put = (name: KitName, x: number, z: number, yaw: number, radius: number, scale = 1, y = level(x, z, Math.min(radius, 1))) => {
    if (y === undefined) return false;
    plan.pieces.push({ kit: name, x, y, z, yaw, scale, radius });
    return true;
  };
  const wire = (a: number[], b: number[], sag: number) => {
    let last = a;
    for (let i = 1; i <= 5; i++) {
      const t = i / 5,
        p = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t);
      p[1] -= sag * 4 * t * (1 - t);
      plan.wires.push(...last, ...p);
      last = p;
    }
  };

  // Telegraph lines and lamps down the streets, on opposite verges.
  if (rules.lines !== "none")
    for (const [n, street] of (map.streets ?? []).entries()) {
      let since = 14,
        previous: { x: number; y: number; z: number; yaw: number } | undefined;
      for (let i = 1; i < street.points.length; i++) {
        const a = street.points[i - 1],
          b = street.points[i],
          length = Math.hypot(b.x - a.x, b.z - a.z),
          ux = (b.x - a.x) / length,
          uz = (b.z - a.z) / length,
          yaw = Math.atan2(-uz, ux);
        for (let s = 0; s < length; s += 1) {
          since++;
          const at = (side: number, off: number) => ({ x: a.x + ux * s - uz * side * off, z: a.z + uz * s + ux * side * off });
          if (rules.lamps && Math.round(since) === 14) {
            const p = at(-1, street.width / 2 + 0.55);
            if (villageRoad(map, p.x, p.z) < 0.6 && clear(p.x, p.z, 0.35)) put("lamp", p.x, p.z, yaw, 0.35);
          }
          if (since < 28) continue;
          const p = at(1, street.width / 2 + 0.9),
            y = groundHeight(p.x, p.z, map);
          if (Math.abs(p.x) > map.width / 2 - 2 || Math.abs(p.z) > map.depth / 2 - 2) continue;
          if (villageRoad(map, p.x, p.z) > 0.3 || !clear(p.x, p.z, 0.4) || level(p.x, p.z, 0.5) === undefined) continue;
          const roll = scatterHash(Math.round(p.x), Math.round(p.z), n, 1),
            name: KitName = rules.lines === "standing" ? "pole" : roll < 0.5 ? "brokenPole" : roll < 0.75 ? "leaningPole" : "pole";
          put(name, p.x, p.z, yaw, 0.5, 1, y);
          const here = { ...p, y, yaw };
          if (previous && rules.lines === "standing")
            for (const [dy, dz] of [
              [6.6, -0.74],
              [6.6, 0.74],
              [6.6, 0.36],
              [6.05, -0.5],
            ]) {
              const end = (q: typeof here) => [q.x + Math.sin(q.yaw) * dz, q.y + dy, q.z + Math.cos(q.yaw) * dz];
              wire(end(previous), end(here), 0.55);
            }
          else if (rules.lines === "broken" && name !== "brokenPole") {
            // Cut wire hanging from the arm to the ground.
            const foot = { x: p.x + ux * 3.2 - uz, z: p.z + uz * 3.2 + ux };
            wire(
              [p.x - Math.cos(yaw) * (name === "pole" ? 0 : 1), y + 6.2, p.z],
              [foot.x, groundHeight(foot.x, foot.z, map) + 0.03, foot.z],
              0.7,
            );
          }
          previous = here;
          since = 0;
        }
      }
    }

  // Loose pieces anywhere open, off the roads.
  let seed = 0;
  for (const [name, count] of rules.loose) {
    const want = Math.round(count * share),
      radius = name === "rails" ? 1.8 : name === "splinters" || name === "planks" ? 1 : 0.8;
    for (let i = 0, placed = 0; i < want * 14 && placed < want; i++) {
      seed++;
      const x = (scatterHash(seed, 1, 5, 9) - 0.5) * (area.width - 8),
        z = (scatterHash(seed, 2, 5, 9) - 0.5) * (area.depth - 8);
      // Graves keep behind the lines; sheaves on the grass; sawdust by the mill.
      if (name === "grave" && Math.abs(x) < area.width * 0.24) continue;
      if (name === "sawdust" && Math.hypot(x, z) > 34) continue;
      if (villageRoad(map, x, z) > 0.1 || !clear(x, z, radius + 0.3)) continue;
      if (put(name, x, z, scatterHash(seed, 3, 5, 9) * Math.PI * 2, radius, 0.9 + scatterHash(seed, 4, 5, 9) * 0.25)) placed++;
    }
  }
  // Beyond the wire the harvest stands in rows, and there are ricks.
  if (rules.harvest) {
    const edgeX = area.width / 2 + 5,
      edgeZ = area.depth / 2 + 5;
    for (const side of [-1, 1])
      for (let row = 0; row < 3; row++)
        for (let x = -area.width / 2; x < area.width / 2; x += 7) {
          const px = x + scatterHash(x, row, side, 3) * 1.4,
            pz = side * (edgeZ + row * 6),
            y = Math.abs(pz) < map.depth / 2 - 1 ? groundHeight(px, pz, map) : backdropHeight(map, px, pz);
          if (map.canal?.points.some((p) => Math.abs(p.x - px) < 18) || y < bank - 1 || !clear(px, pz, 1)) continue;
          if (scatterHash(x, row, side, 4) < 0.12) continue;
          put("stook", px, pz, scatterHash(x, row, side, 5) * 0.6, 0.9, 1.05, y);
        }
    for (const [x, z] of [
      [-edgeX - 6, -40],
      [-edgeX - 9, 12],
      [-edgeX - 5, 46],
      [-60, edgeZ + 22],
      [-20, -edgeZ - 22],
    ])
      put("haystack", x, z, x, 2.5, 1.1, backdropHeight(map, x, z));
  }

  // Undergrowth: ferns where trees stand, fallen boughs, reeds by the water.
  const want = Math.round(rules.plants * share);
  for (let i = 0, placed = 0; i < want * 14 && placed < want; i++) {
    const roll = scatterHash(i, 11, 3, 1);
    let x = (scatterHash(i, 12, 3, 1) - 0.5) * (area.width - 6),
      z = (scatterHash(i, 13, 3, 1) - 0.5) * (area.depth - 6);
    const yaw = scatterHash(i, 14, 3, 1) * 360,
      size = 0.8 + scatterHash(i, 15, 3, 1) * 0.5;
    const channel = map.streams?.[0]?.points ?? map.canal?.points;
    if (channel && roll < 0.55) {
      // Along the bank, just off the water.
      const k = 1 + Math.floor(scatterHash(i, 16, 3, 1) * (channel.length - 1)),
        a = channel[k - 1],
        b = channel[k],
        t = scatterHash(i, 17, 3, 1),
        l = Math.hypot(b.x - a.x, b.z - a.z) || 1,
        off = (scatterHash(i, 18, 3, 1) < 0.5 ? -1 : 1) * ((map.canal?.width ?? 2.2) / 2 + 0.9 + scatterHash(i, 19, 3, 1) * 1.3);
      x = a.x + (b.x - a.x) * t - ((b.z - a.z) / l) * off;
      z = a.z + (b.z - a.z) * t + ((b.x - a.x) / l) * off;
      if (Math.abs(x) > area.width / 2 || Math.abs(z) > area.depth / 2 || villageRoad(map, x, z) > 0.1 || !clear(x, z, 0.4)) continue;
      plan.plants.push({
        shape: "grass",
        x,
        y: groundHeight(x, z, map) - 0.04,
        z,
        yaw,
        size: [0.9 * size, 0.75 * size, 0.9 * size],
        tint: roll < 0.28 ? "#7a8145" : "#8f8a4e",
      });
      placed++;
      continue;
    }
    const wood = map.woodland ? woodlandDensity(map.woodland, x, z) : Math.abs(z) > area.depth * 0.27 ? 0.8 : 0;
    if (scatterHash(i, 20, 3, 1) > wood || !clear(x, z, 0.5)) continue;
    const y = level(x, z, 0.5);
    if (y === undefined) continue;
    const living = !map.noMansLand || woodZone(x + (map.cutAt ?? 0)) === "living";
    plan.plants.push(
      living && roll < 0.86
        ? { shape: "fern", x, y: y - 0.02, z, yaw, size: [1.25 * size, 0.62 * size, 1.25 * size], tint: roll < 0.7 ? "#5f7440" : "#77793f" }
        : { shape: "branch", x, y, z, yaw, size: [2.2 * size, 1.6 * size, 1.8 * size], tint: "#5c5040" },
    );
    placed++;
  }
  return plan;
}
