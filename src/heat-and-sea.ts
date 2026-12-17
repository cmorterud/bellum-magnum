import type { BackdropBox } from "./backdrop";
import { coastalRules } from "./coastal-scenery";
import { groundHeight, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import { dressed } from "./map-traits";

// Gallipoli in the heat (polish E5 PR 2): small craft working between the
// ships and the beach, flies over the front trenches, and heat shimmer over
// the slopes. Presentation only; nothing here reaches the simulation.

const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 9.17) * 43758.5453;
  return s - Math.floor(s);
};
export const heatAndSeaOn = (map: Pick<MapDefinition, "id">) => dressed(map, "heat-and-sea");

// ---------------------------------------------------------------------------
// Small craft. Steam pinnaces tow strings of lighters in from the transports
// to Watson's pier and back; rowing cutters and anchored lighters lie off the
// beach. Hulls are built at the origin bows toward +z, and placed per frame.
export type CraftKind = "pinnace" | "lighter" | "cutter";
export function craftBoxes(kind: CraftKind): BackdropBox[] {
  // Freeboard: hulls ride with a hand's breadth or more above the water.
  return hulls(kind).map((b) => ({ ...b, y: b.y + 0.28 }));
}
function hulls(kind: CraftKind): BackdropBox[] {
  const grey = "#5a5f5c",
    dark = "#3a3d3a",
    wood = "#6e5c44",
    deck = "#8a7658";
  if (kind === "pinnace")
    return [
      { x: 0, y: -0.35, z: 0, w: 1.9, h: 0.85, d: 7.5, color: grey },
      { x: 0, y: -0.35, z: 4, w: 1.1, h: 0.8, d: 1.2, color: grey },
      { x: 0, y: 0.5, z: -0.6, w: 1.4, h: 0.9, d: 2.6, color: "#6b6a60" },
      { x: 0, y: 0.5, z: 1.1, w: 0.5, h: 1.7, d: 0.5, color: dark },
      { x: 0, y: 0.5, z: -3, w: 1.5, h: 0.08, d: 1.6, color: deck },
    ];
  if (kind === "lighter")
    return [
      { x: 0, y: -0.4, z: 0, w: 3.4, h: 1.0, d: 9.5, color: "#4f4a40" },
      { x: 0, y: 0.6, z: 0, w: 3.0, h: 0.06, d: 8.6, color: deck },
      { x: 0.6, y: 0.66, z: -1.5, w: 1.2, h: 0.5, d: 1.6, color: "#6c6a58" },
      { x: -0.7, y: 0.66, z: 2.2, w: 1.0, h: 0.4, d: 1.4, color: wood },
    ];
  return [
    { x: 0, y: -0.25, z: 0, w: 1.4, h: 0.55, d: 5, color: wood },
    { x: 0, y: 0.3, z: 0, w: 1.2, h: 0.04, d: 4.4, color: deck },
    ...[-1.2, 0, 1.2].map((z) => ({ x: 0, y: 0.3, z, w: 1.25, h: 0.06, d: 0.22, color: dark })),
    // Oars shipped along the gunwales.
    { x: 0.62, y: 0.33, z: 0, w: 0.05, h: 0.05, d: 3.6, color: "#8c7a5c" },
    { x: -0.62, y: 0.33, z: 0, w: 0.05, h: 0.05, d: 3.6, color: "#8c7a5c" },
  ];
}
export type Craft = {
  kind: CraftKind;
  route?: { from: Vec; to: Vec; period: number; offset: number; behind: number };
  at?: Vec & { yaw: number };
  seed: number;
};
// Watson's pier head sits about 30 m out from the shore at z 2 (gallipoli-map).
const pierHead = { x: -126, z: 4 };
export const harbourCraft: Craft[] = [
  // A tow: pinnace and two lighters, in and out on a slow loop.
  { kind: "pinnace", route: { from: { x: -228, z: 70 }, to: pierHead, period: 240, offset: 0, behind: 0 }, seed: 1 },
  { kind: "lighter", route: { from: { x: -228, z: 70 }, to: pierHead, period: 240, offset: 0, behind: 10 }, seed: 2 },
  { kind: "lighter", route: { from: { x: -228, z: 70 }, to: pierHead, period: 240, offset: 0, behind: 21 }, seed: 3 },
  // A second tow from the northern warship, half a cycle out of step.
  { kind: "pinnace", route: { from: { x: -236, z: -84 }, to: { x: -124, z: -2 }, period: 260, offset: 130, behind: 0 }, seed: 4 },
  { kind: "lighter", route: { from: { x: -236, z: -84 }, to: { x: -124, z: -2 }, period: 260, offset: 130, behind: 10 }, seed: 5 },
  // Lying off the beach.
  { kind: "lighter", at: { x: -112, z: -34, yaw: 0.3 }, seed: 6 },
  { kind: "lighter", at: { x: -116, z: 46, yaw: -0.2 }, seed: 7 },
  { kind: "cutter", at: { x: -106, z: 16, yaw: 1.2 }, seed: 8 },
  { kind: "cutter", at: { x: -108, z: -14, yaw: 2.1 }, seed: 9 },
  { kind: "cutter", at: { x: -132, z: 26, yaw: 0.6 }, seed: 10 },
];
// Where a craft is now: position, heading, and the roll and heave of the swell.
export function craftAt(c: Craft, seconds: number) {
  const sea = coastalRules.seaLevel,
    swell = Math.sin(seconds * 0.9 + c.seed * 2.1);
  let x: number, z: number, yaw: number;
  if (c.route) {
    const { from, to, period, offset, behind } = c.route;
    const length = Math.hypot(to.x - from.x, to.z - from.z),
      dir = { x: (to.x - from.x) / length, z: (to.z - from.z) / length };
    // In, a wait at the pier, out again, a wait at the ship: each leg 40%.
    const t = ((((seconds + offset) % period) + period) % period) / period;
    const inbound = t < 0.5,
      leg = inbound ? Math.min(1, t / 0.4) : Math.min(1, (t - 0.5) / 0.4);
    const ease = leg * leg * (3 - 2 * leg),
      along = inbound ? ease * length : (1 - ease) * length;
    // The tow follows the pinnace: astern going in, ahead of it (still astern of
    // the pinnace's new heading) going out.
    const back = inbound ? -behind : behind;
    const d = Math.max(0, Math.min(length, along + back));
    x = from.x + dir.x * d;
    z = from.z + dir.z * d;
    yaw = Math.atan2(dir.x, dir.z) + (inbound ? 0 : Math.PI);
  } else ({ x, z, yaw } = c.at!);
  return { x, y: sea + swell * 0.07, z, yaw, roll: Math.sin(seconds * 0.7 + c.seed) * (c.kind === "cutter" ? 0.06 : 0.025) };
}

// ---------------------------------------------------------------------------
// Flies: small swarms over the front trench floors, where the dead lay
// unburied in the August heat. Drawn only near the viewer.
export type Swarm = { x: number; y: number; z: number; seed: number };
export function flySwarms(map: MapDefinition): Swarm[] {
  if (!heatAndSeaOn(map)) return [];
  const out: Swarm[] = [];
  for (const line of map.terrain?.trenchLines ?? []) {
    if (line.role !== "front") continue;
    const side = line.team === "blue" ? -1 : 1,
      floor = line.floor ?? { offset: 1, half: 2 };
    for (const s of line.sections)
      for (let z = s.z - s.length / 2 + 2; z < s.z + s.length / 2 - 1; z += 7) {
        const x = s.x - side * floor.offset + (hash(z * 3.3 + s.x) - 0.5) * floor.half;
        out.push({ x, y: groundHeight(x, z, map), z, seed: out.length });
      }
  }
  return out;
}
export const fliesPerSwarm = 10;
export function flyAt(s: Swarm, i: number, seconds: number) {
  const k = s.seed * 13 + i * 7,
    a = hash(k) * 9,
    b = hash(k + 1) * 9,
    f = 1.3 + hash(k + 2) * 1.6;
  // Darting loops: two sines at odd rates, with a quick jitter.
  return {
    x: s.x + Math.sin(seconds * f + a) * 0.45 + Math.sin(seconds * 9.7 + b) * 0.03,
    y: s.y + 0.35 + hash(k + 3) * 0.6 + Math.sin(seconds * f * 1.7 + b) * 0.18,
    z: s.z + Math.cos(seconds * f * 0.83 + b) * 0.45 + Math.cos(seconds * 11.3 + a) * 0.03,
  };
}

// ---------------------------------------------------------------------------
// Heat shimmer: faint wavering bands standing over the ground 25 to 85 m
// ahead, where hot air over the slopes bends the light. Camera-facing quads
// placed in the view direction; the atlas cycles through ripple frames.
export const shimmerCount = { low: 0, medium: 10, high: 16 } as const;
export type Shimmer = { x: number; y: number; z: number; w: number; h: number; alpha: number; frame: number };
export function shimmerBands(
  map: MapDefinition,
  eye: { x: number; y: number; z: number },
  forward: { x: number; z: number },
  seconds: number,
  count: number,
): Shimmer[] {
  const out: Shimmer[] = [],
    len = Math.hypot(forward.x, forward.z) || 1,
    fx = forward.x / len,
    fz = forward.z / len;
  for (let i = 0; i < count; i++) {
    const d = 25 + (i / Math.max(1, count - 1)) * 60,
      lateral = (hash(i * 3.7) - 0.5) * d * 0.9;
    const x = eye.x + fx * d - fz * lateral,
      z = eye.z + fz * d + fx * lateral;
    const ground = groundHeight(x, z, map);
    // Over the sea it is cool: no shimmer there.
    if (ground < coastalRules.seaLevel + 0.6) continue;
    out.push({
      x,
      y: ground + 0.5 + hash(i * 5.1) * 0.6,
      z,
      w: 10 + d * 0.22,
      h: 1 + d * 0.012,
      alpha: 0.2 + 0.06 * Math.sin(seconds * 0.6 + i),
      frame: Math.floor(seconds * 10 + i) % 4,
    });
  }
  return out;
}
// The atlas: four shimmer frames on the top row (horizontal ripples, soft at
// top and bottom), a round fleck for a fly at the start of the second.
export function heatAtlasPixels(cell = 32) {
  const width = cell * 4,
    height = cell * 2,
    out = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const u = ((x % cell) + 0.5) / cell,
        v = ((y % cell) + 0.5) / cell,
        frame = Math.floor(x / cell);
      let a = 0;
      if (y < cell) {
        const ripple = 0.5 + 0.5 * Math.sin(v * 26 + Math.sin(u * 9 + frame * 1.57) * 2.2 + frame * 1.57);
        a = ripple ** 3 * Math.sin(Math.PI * v) ** 1.5 * Math.sin(Math.PI * u) ** 0.6;
      } else if (frame === 0) a = Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.5) * 2.2) ** 0.5;
      out.set([255, 255, 255, Math.round(Math.min(1, a) * 255)], (y * width + x) * 4);
    }
  return out;
}
