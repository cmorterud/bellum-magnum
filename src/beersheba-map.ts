import type { Vec } from "./engine/vec";
import { beersheba, trenchAt } from "./cavalry/setting";
import { lazyMap, onceWork } from "./lazy-map";
import { groundHeight, type Box, type Depression, type MapDefinition } from "./map";
import { buildTrenchElevation, buildTrenchRelief } from "./terrain-relief";
import { buildTrenchBanks } from "./trench-banks";

// Beersheba, 31 October 1917: the field of the cavalry charge
// (src/missions/charge.ts). Two lines of shallow trenches with no wire before
// them, a machine gun on either flank, three wells, and the edge of a mud-brick
// town with its mosque. West is -x, where the sun is going down.
//
// The laid-out ground is only this middle. The kilometre of open plain that the
// riders cross is east of it: `open` lets rounds, horses and men go on past the
// edge there, over the same field of heights (`terrain.hill`) that the picture
// of the plain is drawn from (src/backdrop.ts).
const width = 256,
  depth = 176,
  bankHeight = 1.25,
  s = beersheba;

const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hash = (n: number) => {
  const v = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return v - Math.floor(v);
};
/** How far the plain is drawn, and may be ridden. */
export const plain = { x0: -520, x1: 1240, z0: -520, z1: 520, spacing: 10 };
/** The lie of the land above the trenches: level where they are, long swells to the east, a ridge to start from, hills behind the town. */
export function plainRise(x: number, z: number) {
  const out = smooth(100, 240, x),
    swell =
      1.5 * Math.sin(x * 0.0205 + z * 0.006 + 0.7) + 0.9 * Math.sin(z * 0.017 - x * 0.0083 + 2.2) + 0.45 * Math.sin(x * 0.047 + z * 0.031),
    // The crest lies just behind the start line and falls away in front of it.
    ridge = s.ridge * smooth(s.start - 150, s.start + 6, x) - 5 * smooth(s.start + 60, s.start + 220, x),
    flanks = 5 * smooth(150, 460, Math.abs(z)),
    west = smooth(-170, -480, x) * (24 + 13 * Math.sin(z * 0.011 + 1) + 6 * Math.sin(z * 0.031)),
    dip = -1.2 * smooth(100, 300, x) * smooth(s.start - 100, 500, x);
  return (
    (swell + 1.4) * out * (1 - 0.6 * smooth(s.start - 160, s.start - 20, x)) + ridge + flanks * smooth(90, 300, Math.abs(z)) + west + dip
  );
}

export interface House extends Vec {
  id: string;
  w: number;
  d: number;
  h: number;
  /** A second, smaller storey on the roof. */
  upper?: { dx: number; dz: number; w: number; d: number; h: number };
}
/** The houses a man can walk round. The mosque stands among them. */
export const houses: House[] = [
  { id: "a", x: -86, z: -58, w: 9, d: 11, h: 3.6 },
  { id: "b", x: -88, z: -34, w: 11, d: 8, h: 3.4, upper: { dx: -2, dz: 1, w: 5, d: 5, h: 2.6 } },
  { id: "c", x: -84, z: -14, w: 8, d: 10, h: 3.7 },
  { id: "d", x: -86, z: 22, w: 10, d: 9, h: 3.5 },
  { id: "e", x: -85, z: 46, w: 9, d: 12, h: 3.8, upper: { dx: 1, dz: -2, w: 5.5, d: 6, h: 2.5 } },
  { id: "f", x: -88, z: 68, w: 11, d: 9, h: 3.4 },
  { id: "g", x: -106, z: -66, w: 12, d: 10, h: 3.5 },
  { id: "h", x: -108, z: -42, w: 10, d: 13, h: 3.9 },
  { id: "i", x: -106, z: -20, w: 9, d: 9, h: 3.4, upper: { dx: 0, dz: 0, w: 5, d: 5, h: 2.7 } },
  { id: "j", x: -108, z: 34, w: 12, d: 10, h: 3.6 },
  { id: "k", x: -107, z: 58, w: 10, d: 11, h: 3.5 },
];
export const mosque = { x: -110, z: 7, w: 14, d: 15, h: 5.6, tower: { dx: 9.5, dz: -9.5, side: 2.6, h: 21 } };
/** Low field walls and what men get behind on the way from the trenches to the town. */
export const walls: (Vec & { id: string; w: number; d: number; h: number })[] = [
  { id: "north", x: -30, z: -30, w: 0.7, d: 13, h: 1.05 },
  { id: "north-end", x: -34, z: -36.2, w: 8, d: 0.7, h: 1.05 },
  { id: "mid", x: -34, z: -4, w: 0.7, d: 12, h: 1.05 },
  { id: "mid-end", x: -38, z: 15, w: 9, d: 0.7, h: 1.05 },
  { id: "south", x: -28, z: 30, w: 0.7, d: 12, h: 1.05 },
  { id: "south-end", x: -33, z: 62, w: 10, d: 0.7, h: 1.05 },
  { id: "yard", x: -72, z: -24, w: 0.7, d: 11, h: 1.3 },
  { id: "yard-south", x: -71, z: 30, w: 0.7, d: 12, h: 1.3 },
];
export const wellShape = { side: 2.6, h: 0.85, trough: { dx: 0, dz: 4.4, w: 0.9, d: 4.2, h: 0.6 } };
export const drawnByKit = (b: Pick<Box, "kind" | "id">) => b.kind === "building" && !!b.id?.startsWith("beersheba-");

const beershebaField = onceWork(function* () {
  const { spacing } = plain,
    columns = (plain.x1 - plain.x0) / spacing + 1,
    rows = (plain.z1 - plain.z0) / spacing + 1,
    values = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) values[row * columns + col] = plainRise(plain.x0 + col * spacing, plain.z0 + row * spacing);
    if (row % 24 === 0) yield "map";
  }
  const heights = new Float32Array(width * depth).fill(bankHeight),
    boxes: Box[] = [];
  const terrain: NonNullable<MapDefinition["terrain"]> = {
    bankHeight,
    cellSize: 1,
    columns: width,
    rows: depth,
    heights,
    rectangles: [],
    ramps: [],
    lining: [],
    craters: [],
    shellScars: [],
    hill: { originX: plain.x0, originZ: plain.z0, spacing, columns, rows, values },
  };
  const dig = (x: number, z: number, w: number, d: number) => terrain.rectangles.push({ x, z, w, d, h: 0 });
  for (const trench of s.trenches)
    trench.pieces.forEach((p, i) => {
      dig(p.x, (p.from + p.to) / 2, 2, p.to - p.from);
      const before = trench.pieces[i - 1];
      if (before) dig((before.x + p.x) / 2, p.from, Math.abs(before.x - p.x) + 2, 2);
      // A way out to the rear, and one to the front at every other piece.
      const at = (p.from + p.to) / 2 + 4;
      terrain.ramps.push({ x: p.x - 3.5, z: at, w: 5, d: 3, low: 0, high: bankHeight, direction: -1 });
      if (i % 2) terrain.ramps.push({ x: p.x + 3.5, z: at - 8, w: 5, d: 3, low: 0, high: bankHeight, direction: 1 });
    });
  for (const r of terrain.rectangles)
    for (let row = 0; row < depth; row++)
      for (let col = 0; col < width; col++)
        if (Math.abs(col + 0.5 - width / 2 - r.x) < r.w / 2 && Math.abs(row + 0.5 - depth / 2 - r.z) < r.d / 2)
          heights[row * width + col] = 0;
  yield "map";

  const map: MapDefinition = {
    id: "beersheba",
    name: "Beersheba",
    width,
    depth,
    open: true,
    navSpacing: 5,
    navigationPoints: [],
    defaultTeamSize: 32,
    maxTeamSize: 40,
    artillery: false,
    gas: false,
    flamethrower: false,
    backdrop: true,
    scoring: "eliminations",
    spawn: { blue: { x: 118, z: 0 }, red: { x: -78, z: 4 } },
    sectors: [],
    boxes,
    nests: s.posts.map(({ id, x, z, yaw }) => ({ id, x, z, yaw })),
    vegetation: [],
    terrain,
  };
  const solid = (
    id: string,
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    kind: Box["kind"] = "building",
    extra: Partial<Box> = {},
  ) => boxes.push({ id: `beersheba-${id}`, x, z, w, d, h, kind, baseY: bankHeight - 0.05, ...extra });
  for (const h of houses) {
    solid(`house-${h.id}`, h.x, h.z, h.w, h.d, h.h);
    if (h.upper)
      solid(`house-${h.id}-upper`, h.x + h.upper.dx, h.z + h.upper.dz, h.upper.w, h.upper.d, h.upper.h, "building", {
        baseY: bankHeight + h.h - 0.05,
      });
  }
  solid("mosque", mosque.x, mosque.z, mosque.w, mosque.d, mosque.h);
  solid("minaret", mosque.x + mosque.tower.dx, mosque.z + mosque.tower.dz, mosque.tower.side, mosque.tower.side, mosque.tower.h);
  for (const w of walls) solid(`wall-${w.id}`, w.x, w.z, w.w, w.d, w.h);
  for (const w of s.wells) {
    solid(w.id, w.x, w.z, wellShape.side, wellShape.side, wellShape.h);
    const t = wellShape.trough;
    solid(`${w.id}-trough`, w.x + t.dx, w.z + t.dz, t.w, t.d, t.h);
  }
  // Round each gun, sandbags open to the back.
  for (const p of s.posts) {
    solid(`${p.id}-front`, p.x + 2.1, p.z, 0.9, 5, 0.85, "sandbag");
    solid(`${p.id}-left`, p.x + 0.2, p.z - 2.7, 3.8, 0.8, 1.05, "sandbag");
    solid(`${p.id}-right`, p.x + 0.2, p.z + 2.7, 3.8, 0.8, 1.05, "sandbag");
  }
  // What our guns have done already: shallow, so that a horse can gallop through.
  const scars: Depression[] = [];
  for (let i = 0; i < 90 && scars.length < 46; i++) {
    const x = -24 + hash(i * 2.3) * 118,
      z = (hash(i * 5.1 + 3) * 2 - 1) * 78,
      radius = 1.6 + hash(i * 7.9) * 1.7;
    if (s.trenches.some((t) => Math.abs((trenchAt(t, z) ?? 999) - x) < radius + 3)) continue;
    if (s.posts.some((p) => Math.hypot(p.x - x, p.z - z) < radius + 5)) continue;
    scars.push({
      x,
      z,
      radiusX: radius,
      radiusZ: radius * (0.8 + hash(i) * 0.4),
      depth: 0.35 + hash(i * 9.7) * 0.3,
      irregularity: 0.16,
      phase: i,
    });
  }
  terrain.shellScars = scars;
  terrain.banks = buildTrenchBanks(map);
  yield "map";
  terrain.elevation = buildTrenchElevation(map, 30);
  // Dry, level ground: a third of the roll of a shelled field, or a horse would take a hollow for a ditch.
  for (let i = 0; i < terrain.elevation.values.length; i++) terrain.elevation.values[i] *= 0.34;
  yield "map";
  terrain.relief = buildTrenchRelief(map, scars, width / 2);
  yield "map";

  const nav = map.navigationPoints!;
  for (const trench of s.trenches)
    for (const p of trench.pieces) {
      for (let z = p.from + 1; z < p.to; z += 2) nav.push({ x: p.x, z });
      const at = (p.from + p.to) / 2 + 4;
      for (let dx = 0; dx <= 8; dx += 2) nav.push({ x: p.x - dx, z: at }, { x: p.x + dx, z: at - 8 });
    }
  for (const p of s.posts) for (const dx of [0, -2, -4, -7]) nav.push({ x: p.x + dx, z: p.z });
  for (const w of s.wells)
    for (let i = 0; i < 8; i++) nav.push({ x: w.x + Math.cos((i * Math.PI) / 4) * 3, z: w.z + Math.sin((i * Math.PI) / 4) * 3 });
  // Nothing hangs over a scar.
  for (const b of boxes) if (b.kind === "sandbag") b.baseY = Math.min(b.baseY!, groundHeight(b.x, b.z, map) - 0.05);
  return map;
});
export const beershebaMap: MapDefinition = lazyMap({ id: "beersheba", name: "Beersheba" }, beershebaField);
