import { buildKitHouse, type KitPlacement, type KitPlan } from "./house-kit";
import { bakery, barn, cottage, farmhouse, manor, schoolhouse, townHall, villageInn } from "./house-kit-plans";
import type { MapDefinition } from "./map";
import { villageMap } from "./village-map";

// A village of nine kit houses (docs/HOUSE_KIT.md) on open paved ground, one of
// nearly every plan: for tests of what the kit's houses do. Mons itself
// (src/village-map.ts) is built of lighter houses and has only the manor.
const plots: (Omit<KitPlacement, "baseY"> & { plan: KitPlan })[] = [
  // The station on the Mons side: two storeys, the goods yard beside it.
  {
    id: "manor",
    name: "Mons station",
    plan: manor,
    x: -70,
    z: -44,
    entrance: { at: "C1", side: "north", sign: "GARE", porch: true },
  },
  {
    id: "school",
    name: "Pithead lamp room",
    plan: schoolhouse,
    x: -54,
    z: 66,
    bell: true,
    entrance: { at: "C1", side: "north", sign: "CHARBONNAGE", porch: true },
  },
  {
    id: "stable",
    name: "Pottery works",
    plan: barn,
    x: 28,
    z: -52,
    turns: 1,
    style: "stable",
    entrance: { at: "A2", side: "west", sign: "FAIENCERIE" },
  },
  {
    id: "hall",
    name: "Maison communale",
    plan: townHall,
    x: 22,
    z: 62,
    clock: true,
    entrance: { at: "C1", side: "north", sign: "MAISON COMMUNALE", porch: true },
  },
  {
    id: "farm",
    name: "Presbytery",
    plan: farmhouse,
    x: 8,
    z: 22,
    bell: true,
    entrance: { at: "C1", side: "north", sign: "EGLISE", porch: true },
  },
  {
    id: "inn",
    name: "Estaminet du Pont",
    plan: villageInn,
    x: 76,
    z: 16,
    entrance: { at: "C1", side: "north", sign: "ESTAMINET", porch: true },
  },
  {
    id: "cottage",
    name: "Lock-keeper's house",
    plan: cottage,
    x: 80,
    z: 75,
    entrance: { at: "B1", side: "north", sign: "ECLUSE" },
  },
  {
    id: "bakery",
    name: "Crossing keeper's house",
    plan: bakery,
    x: 78,
    z: -36,
    turns: 1,
    entrance: { at: "B1", side: "north", sign: "GARDE-BARRIERE" },
  },
  {
    id: "smithy",
    name: "Brewery",
    plan: barn,
    x: -26,
    z: -14,
    turns: 3,
    style: "smithy",
    entrance: { at: "A2", side: "west", sign: "BRASSERIE" },
  },
];

const flags: [string, string, number, number, "blue" | "red"][] = [
  ["A", "The slag heap", -84, 44, "blue"],
  ["B", "Mons station", -70, -47.75, "blue"],
  ["C", "Brewery yard", -26, -3, "blue"],
  ["D", "Nimy church", 8, 20, "red"],
  ["E", "Pottery works", 19, -50, "red"],
  ["F", "Railway bridge", 90, -47, "red"],
  ["G", "Swing bridge", 100, 1, "red"],
];
const ground = 2.4,
  width = 256,
  depth = 192;
export const kitVillage: MapDefinition = {
  id: villageMap.id,
  name: "Kit village",
  width,
  depth,
  navSpacing: 4,
  navigationPoints: [],
  buildings: [],
  boxes: [],
  vegetation: [],
  era: 1914,
  gas: false,
  flamethrower: false,
  scoring: "domination",
  spawn: { blue: { x: -118, z: 2 }, red: { x: 118, z: 2 } },
  sectors: flags.map(([id, name, x, z, home]) => ({ id, name, x, z, home })),
  streets: [
    [7, -124, 4, 124, 2],
    [5, 58, -80, 58, 80],
    [5, -6, -80, -6, 80],
    [5, -46, -78, -46, 30],
  ].map(([w, x0, z0, x1, z1]) => ({
    width: w,
    points: [
      { x: x0, z: z0 },
      { x: x1, z: z1 },
    ],
  })),
  terrain: {
    columns: width,
    rows: depth,
    cellSize: 1,
    heights: new Float32Array(width * depth).fill(ground),
    bankHeight: ground,
    rectangles: [],
    ramps: [],
    trenchLines: [],
    communicationRoutes: [],
    lining: [],
    craters: [],
    shellScars: [],
  },
};
plots.forEach(({ plan, ...at }, i) =>
  buildKitHouse(kitVillage, plan, { ...at, baseY: ground, variant: i, flag: at.entrance?.porch ? at.id : undefined }),
);
