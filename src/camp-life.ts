// What a battle's own code needs of the Training Grounds' camp: where things
// stand, who is about, and its chimney smoke. The camp's model is
// src/training-camp.ts, fetched only when somebody goes there.
import { groundHeight, type MapDefinition } from "./map";
import { dressed } from "./map-traits";
import type { RearFigure } from "./rear-figures";

export const trainingCampDressed = (map: Pick<MapDefinition, "id">) => dressed(map, "training-camp");

// --- the layout -------------------------------------------------------------
// The course fills the middle; the camp keeps to the margins. The muster yard
// and the player's start are at the north-west (+z), so the tent lines and
// the parade square sit behind them, between the muster road and the hedge.
export const campLayout = {
  hedge: { insetX: 88.6, insetZ: 103.6, gate: { x: -20, half: 3 } },
  square: { x: -20, z: 94.5, w: 34, d: 15 },
  flagpole: { x: -20, z: 101.2, h: 10 },
  tentRows: [88.8, 94.2, 99.6],
  tentXs: Array.from({ length: 9 }, (_, i) => -82 + i * 5),
  nissens: [-6, 5, 16, 27, 38, 49].map((z) => ({ x: -79, z })),
  hutStreet: { x: -71.5, z0: -9, z1: 84 },
  cookhouse: { x: -79, z: 61 },
  stores: { x: -79, z: 72 },
  waterTower: { x: -83, z: 82 },
  ymca: { x: 12, z: 97 },
  fieldKitchen: { x: 22, z: 90 },
  horseLine: { x: 80, z0: -28, z1: 8 },
  wagons: [
    { x: 78, z: 18 },
    { x: 78, z: 27 },
    { x: 81, z: 36 },
  ],
  medical: { x: 78, z: 50 },
  magazine: { x: 79, z: 84 },
  railway: { z: -93 },
  dump: { x0: -24, x1: 30, z: -84 },
  rangeFlags: [
    { x: -22, z: 27 },
    { x: 22, z: 27 },
    { x: 31, z: 98 },
  ],
};

export const ground = (map: MapDefinition, x: number, z: number) =>
  Math.abs(x) < map.width / 2 && Math.abs(z) < map.depth / 2 ? groundHeight(x, z, map) : 0;

// Where smoke rises: the cookhouse chimney, the field kitchen's flue and
// the stove pipes of two of the Nissen huts.
export function campChimneys(map: MapDefinition) {
  const { cookhouse, fieldKitchen, nissens } = campLayout;
  return [
    { x: cookhouse.x - 2, y: ground(map, cookhouse.x, cookhouse.z) + 6.6, z: cookhouse.z + 1.5, scale: 1.5 },
    { x: fieldKitchen.x + 0.8, y: ground(map, fieldKitchen.x, fieldKitchen.z) + 3.15, z: fieldKitchen.z, scale: 0.9 },
    ...[nissens[1], nissens[4]].map((n) => ({ x: n.x - 2.5, y: ground(map, n.x, n.z) + 4.45, z: n.z + 1, scale: 0.6 })),
  ];
}
// One puff of chimney smoke `i` of `count` at `seconds`: rising, swelling,
// carried downwind and fading out at the top.
export const campSmokeRules = { puffs: 8, rise: 9, drift: 5, cycle: 11 };
export function campSmokePuff(
  c: { x: number; y: number; z: number; scale: number },
  i: number,
  seconds: number,
  wind: { dir: { x: number; z: number }; strength: number },
) {
  const k = (seconds / campSmokeRules.cycle + i / campSmokeRules.puffs + c.x * 0.013) % 1;
  const bend = k ** 1.3 * campSmokeRules.drift * c.scale * (0.4 + 1.6 * wind.strength);
  const size = (0.8 + k * 3.4) * c.scale;
  return {
    x: c.x + bend * wind.dir.x,
    y: c.y + k * campSmokeRules.rise * c.scale,
    z: c.z + bend * wind.dir.z,
    size,
    alpha: Math.min(1, k * 6) * (1 - k) ** 1.5,
  };
}

// Life about the camp (src/rear-figures.ts draws them as stand-ins): a squad
// at drill marching up and down the square in two files with its sergeant
// watching, a sentry at the gate, a groom at the horse lines and a fatigue
// party carrying between the stores and the cookhouse.
export const campFigureRules = { files: 2, perFile: 6, gap: 1.25, near: 14 };
export function trainingCampFigures(map: MapDefinition): RearFigure[] {
  if (!trainingCampDressed(map)) return [];
  const { square, hedge, horseLine, stores, cookhouse, hutStreet } = campLayout,
    figures: RearFigure[] = [];
  const reach = square.w / 2 - 3;
  for (let f = 0; f < campFigureRules.files; f++) {
    const z = square.z - 0.6 + f * 1.2;
    for (let i = 0; i < campFigureRules.perFile; i++)
      figures.push({
        team: "blue",
        kind: "carrier",
        at: { x: square.x - reach, z },
        to: { x: square.x + reach, z },
        yaw: 0,
        offset: i * campFigureRules.gap,
      });
  }
  // Facing the squad from the square's near edge (yaw 0 looks toward -z).
  figures.push({ team: "blue", kind: "sentry", at: { x: square.x + 1.5, z: square.z - square.d / 2 + 2.2 }, yaw: Math.PI });
  figures.push({ team: "blue", kind: "sentry", at: { x: hedge.gate.x + hedge.gate.half + 1.6, z: hedge.insetZ - 2.4 }, yaw: 0 });
  figures.push({
    team: "blue",
    kind: "sentry",
    at: { x: horseLine.x - 3.4, z: (horseLine.z0 + horseLine.z1) / 2 + 1.5 },
    yaw: Math.PI / 2,
  });
  for (let i = 0; i < 2; i++)
    figures.push({
      team: "blue",
      kind: "carrier",
      at: { x: hutStreet.x, z: stores.z },
      to: { x: hutStreet.x, z: cookhouse.z - 40 },
      yaw: 0,
      offset: i * 1.6,
    });
  for (const f of figures) f.near = campFigureRules.near;
  return figures;
}
