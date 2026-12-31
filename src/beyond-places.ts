// Where the models past the wire stand (src/beyond-models.ts): the shelled
// villages behind both lines, their telegraph poles and splintered woods, and
// the edge of Mons. Each takes the place of boxes that src/backdrop.ts and
// src/verdun-backdrop.ts lay for those who have no models. Presentation only.
import type { BeyondPaint, BeyondPiece } from "./beyond-models";

type Ground = (x: number, z: number) => number;
const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 4.1414) * 43758.5453;
  return s - Math.floor(s);
};
const quarter = Math.PI / 2;
const ruin = (name: string, x: number, z: number, yaw: number, ground: Ground, paint: BeyondPaint, size = 1): BeyondPiece => ({
  file: "far_ruins",
  name,
  x,
  // A hand's breadth into the ground, for the slope.
  y: ground(x, z) - 0.2,
  z,
  yaw,
  size,
  paint,
});

/** Brick and rendered walls after three years of shelling, with the tiles or slates they had. */
const shelled: BeyondPaint[] = [
  { wall: "#6e5a4c", roof: "#5b4238" },
  { wall: "#6a645a", roof: "#474b4e" },
  { wall: "#75553f", roof: "#50392f" },
  { wall: "#7b7363", roof: "#4c4a47" },
];
const stone: BeyondPaint = { wall: "#6d675c", trim: "#8f8776", roof: "#454a4e" };

/** Behind the lines of 1917 and 1918: a village street and its church to the west; a château and a windmill to the east. */
export function frontPieces(ground: Ground, out: number, edge: number): BeyondPiece[] {
  const west = -out,
    east = out;
  const street = (
    [
      ["farmhouse", -166, 25, -quarter],
      ["stub", -167, 40, -quarter],
      ["cottage", -166, 54, -quarter],
      ["barn", -186, 21, quarter],
      ["cottage", -184, 38, quarter],
      ["farmhouse", -185, 53, quarter],
      ["stub", -184, 68, quarter],
      ["cottage", -186, 82, quarter],
      ["barn", -203, 60, 0.3],
    ] as const
  ).map(([name, x, z, yaw], i) => ruin(name, x + west, z, yaw + (hash(i * 4.1) - 0.5) * 0.24, ground, shelled[i % 4]));
  return [
    ...street,
    ruin("church", -163 + west, 80, Math.PI + 0.06, ground, stone),
    ruin("chateau", 186 + east, -60, -quarter + 0.08, ground, { wall: "#7d7565", trim: "#9a927f", roof: "#454c52" }),
    ruin("barn", 206 + east, -28, 0.5, ground, shelled[2]),
    ruin("stub", 176 + east, -88, 1.9, ground, shelled[1]),
    ruin("mill", 160 + east, 95, -quarter - 0.35, ground, { wall: "#6b6358", roof: "#3f3b37", cloth: "#8d866f" }),
    ruin("cottage", 178 + east, 108, -2.4, ground, shelled[0]),
    // What the roads back are strewn with.
    ...[-1, 1].flatMap((side) =>
      [50, 84].map((far, i) =>
        ruin("wagon", side * (edge + far), side * 9 - (i ? 0.5 : 8), quarter + 0.5 * side + i, ground, { cloth: "#a39d88" }),
      ),
    ),
  ];
}

/** Verdun's village: two rows of limestone houses, and the church they were built round. */
export function shelledStreet(at: { x: number; z: number }, ground: Ground): BeyondPiece[] {
  const kinds = ["cottage", "stub", "farmhouse", "stub", "cottage", "barn"],
    lime = ["#7b7465", "#6b665d", "#837a68"];
  return [
    ...Array.from({ length: 10 }, (_, i) => {
      const side = i % 2 ? 1 : -1,
        name = kinds[(i * 5 + (i >> 2)) % 6];
      return ruin(
        name,
        at.x + (i >> 1) * 12.5 - 26,
        at.z + side * (8 + hash(i) * 3),
        (side > 0 ? Math.PI : 0) + (hash(i * 4.1) - 0.5) * 0.3,
        ground,
        { wall: lime[i % 3], roof: "#5a4238" },
        name === "barn" ? 0.75 : 0.92,
      );
    }),
    ruin("church", at.x + 6, at.z - 26, 0.1, ground, { ...stone, wall: "#7f7767" }, 0.85),
  ];
}

/** A splintered tree in the place, and of the height, of this trunk. */
export const trunkPiece = (
  b: { x: number; y: number; z: number; h: number; yaw?: number; lean?: number; color: string },
  seed: number,
): BeyondPiece => ({
  file: "far_ruins",
  name: `trunk_${Math.floor(hash(seed * 1.7) * 4)}`,
  x: b.x,
  y: b.y,
  z: b.z,
  yaw: (b.yaw ?? 0) * 2,
  lean: (b.lean ?? 0) * 0.7,
  // A short one is what is left of a thick one.
  size: [b.h + 2.2, b.h, b.h + 2.2],
  paint: { wood: b.color },
});

/** Poles every 24 m along both rear roads, in step with the wires of src/backdrop.ts. */
export function polePieces(ground: Ground, from: number, road: (side: number) => number): BeyondPiece[] {
  const out: BeyondPiece[] = [];
  for (const side of [-1, 1])
    for (let x = from; x < 290; x += 24)
      out.push({ file: "far_ruins", name: "pole_0", x: side * x, y: ground(side * x, road(side)), z: road(side) });
  return out;
}

/** A stretch of the trench line's parapet, running on to the horizon: with its bags where it is `near` the field, else only the crest. */
export const bankPiece = (
  b: { x: number; z: number; h: number; color: string },
  y: number,
  alongZ: boolean,
  near: boolean,
): BeyondPiece => ({
  file: "far_ruins",
  name: near ? "bank" : "ridge",
  x: b.x,
  y,
  z: b.z,
  yaw: (alongZ ? quarter : 0) + (hash(b.x + b.z) > 0.5 ? Math.PI : 0),
  size: [1, b.h / 0.5, 1],
  paint: { earth: b.color },
});

const brick = ["#7d5144", "#8a5c4c", "#71503f", "#93836c", "#86604a"],
  tiles = ["#4f565b", "#5a5f61", "#6f4638", "#545552"],
  shutters = ["#4d5b45", "#4a5a63", "#6d3f33", "#8a8468"];
/** A house of Mons, `long` metres of it along its street. The road runs along x at z 2; a turned house looks out over the field. */
export function townHouse(
  x: number,
  y: number,
  z: number,
  long: number,
  deep: number,
  floors: number,
  turned: boolean,
  seed: number,
): BeyondPiece {
  const name =
      floors === 1 ? "low" : floors === 3 ? "terrace_1" : long > 10 || seed % 5 === 0 ? "corner" : seed % 2 ? "terrace_0" : "terrace_2",
    width = name === "low" ? 10 : name === "corner" ? 9 : 7.6,
    depth = name === "low" ? 7 : 8;
  return {
    file: "far_town",
    name,
    x,
    y,
    z,
    yaw: turned ? quarter : z > 2 ? Math.PI : 0,
    size: [long / width, 0.97 + 0.08 * hash(seed * 3.3), deep / depth],
    paint: {
      wall: brick[seed % 5],
      roof: tiles[(seed * 3) % 4],
      paint: shutters[(seed * 7) % 4],
      trim: "#a79e8a",
      dark: "#3b4044",
    },
  };
}
/** A colliery: the winding tower over its shaft, and the engine house whose ropes it carries. */
export const townPit = (x: number, z: number, seed: number, ground: Ground): BeyondPiece[] => [
  { file: "far_town", name: "headframe", x, y: ground(x, z), z, yaw: 0.5, paint: { roof: "#4b5053", wood: "#4a4038" } },
  {
    file: "far_town",
    name: "engine_house",
    x: x + 19 * Math.cos(0.5),
    y: ground(x + 16, z - 9),
    z: z - 19 * Math.sin(0.5),
    yaw: 0.5,
    paint: { wall: brick[seed % 3], roof: "#4f565b", dark: "#3b4044" },
  },
];
export const townSpoil = (x: number, y: number, z: number, r: number, h: number): BeyondPiece => ({
  file: "far_town",
  name: "spoil",
  x,
  y,
  z,
  yaw: x,
  size: [r * 2, h, r * 1.9],
});
