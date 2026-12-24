import type { BackdropBox } from "./backdrop";
import { verdunCorduroy } from "./verdun-relief";
import { layoutOf } from "./ypres-layout";
import type { FarmPart } from "./farm-props";
import { dist, groundHeight, playArea, type Box, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import { rainPonds, type RainPond } from "./weather";
import { dressed } from "./map-traits";

// Ypres, August 1917 (polish E4): the farm pillboxes as shell-scarred
// concrete, duckboard tracks laid over the mud of no man's land and the rear
// areas, and wreckage afloat in the drowned shell holes. Presentation only:
// nothing here collides, moves a soldier or changes the simulation.

const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
};
const seedOf = (text: string) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 100003, 7);

export const ypresDressed = (map: MapDefinition) => dressed(map, "ypres-field");

// Weathered concrete for the pillbox pieces: darker and greener than the
// fresh grey other maps use, after a wet month under fire.
// A closed one still held (src/pillbox.ts) is newer and paler, and tells from the ruins.
export const pillboxConcrete = (stage: number, closed = false) =>
  closed ? (stage ? "#8b897d" : "#9d9b8d") : stage ? "#5a5b53" : "#64655c";

// The scar palette (drawn as one vertex-coloured mesh per piece).
export const scarTints = { dark: "#262722", pock: "#3e3f39", mud: "#43392b", rust: "#5a3a26", lump: "#64655c", grass: "#454a2e" } as const;
// Scars on one concrete piece of a farm pillbox (Borry Farm, landmark D):
// spalled corners and pocks where shells and bullets struck, rusted rebar
// ends where an edge broke away, a skin of camouflage mud splashed up the
// walls and broken lumps lying at the foot. Parts are in the piece's own frame
// (x and z from its centre, y from its base), like farm props, so they go
// with the piece when it is destroyed.
export function pillboxScars(b: Box, h: number, stage = 0): FarmPart[] {
  const parts: FarmPart[] = [],
    { w, d } = b,
    seed = seedOf(b.id ?? `${b.x}:${b.z}`);
  const r = (k: number) => hash(seed * 7.13 + k * 3.71);
  const add = (name: string, at: FarmPart["at"], size: FarmPart["size"], tint: string, extra: Partial<FarmPart> = {}) =>
    parts.push({ name, shape: "box", at, size, tint, ...extra });
  const roof = h < 0.65;
  // Pocks and spalls: shallow darker plates proud of each face by a few
  // millimetres, ragged by their mixed sizes. More once the piece is damaged.
  // A closed pillbox (src/pillbox.ts) is whole until it is hit.
  if (b.founded && !roof && !stage) return parts;
  const pocks = (b.founded ? 0 : roof ? 4 : 7) + stage * 4;
  for (let i = 0; i < pocks; i++) {
    const face = Math.floor(r(i) * 4),
      u = r(i + 40) - 0.5,
      v = roof ? 0.5 : 0.18 + r(i + 80) * 0.75;
    const s = 0.12 + r(i + 120) * (i % 3 ? 0.18 : 0.4),
      along = face < 2 ? w : d;
    const x = face < 2 ? u * (w - s) : (face === 2 ? -1 : 1) * (w / 2 + 0.006);
    const z = face < 2 ? (face === 0 ? -1 : 1) * (d / 2 + 0.006) : u * (d - s);
    if (s > along * 0.8) continue;
    add("spalled concrete", [x, v * h, z], face < 2 ? [s, s * 0.8, 0.012] : [0.012, s * 0.8, s], i % 3 ? scarTints.pock : scarTints.dark);
  }
  // A broken corner: a bite out of the top edge shown as a dark socket, with
  // rebar ends bent out of it.
  const corners = b.founded ? Math.min(1, stage) : roof ? 2 : 1 + (stage ? 1 : 0);
  for (let i = 0; i < corners; i++) {
    const sx = r(200 + i) < 0.5 ? -1 : 1,
      sz = r(210 + i) < 0.5 ? -1 : 1,
      bite = 0.18 + r(220 + i) * 0.16;
    const cx = sx * (w / 2 - bite / 2 + 0.008),
      cz = sz * (d / 2 - bite / 2 + 0.008);
    add("broken concrete edge", [cx, h - bite / 2 + 0.004, cz], [bite + 0.01, bite, bite + 0.01], scarTints.dark);
    for (let k = 0; k < 3; k++) {
      const lean = (r(230 + i * 5 + k) - 0.5) * 60,
        len = 0.18 + r(240 + i * 5 + k) * 0.22;
      parts.push({
        name: "rusted rebar end",
        shape: "cylinder",
        at: [cx + (k - 1) * 0.07 * sx, h + len * 0.35, cz - (k - 1) * 0.05 * sz],
        size: [0.022, len, 0.022],
        tint: scarTints.rust,
        rotation: [lean * sz, 0, -lean * sx * 0.7 + 18 * sx],
      });
    }
  }
  if (!roof) {
    // Camouflage mud thrown up the walls: broad low smears, thinning upward.
    for (let i = 0; i < (b.founded ? 0 : 8); i++) {
      const face = i % 4,
        u = r(300 + i) - 0.5,
        tall = h * (0.3 + r(310 + i) * 0.4),
        wide = 0.5 + r(320 + i) * 0.8;
      const x = face < 2 ? u * Math.max(0, w - wide) : (face === 2 ? -1 : 1) * (w / 2 + 0.009);
      const z = face < 2 ? (face === 0 ? -1 : 1) * (d / 2 + 0.009) : u * Math.max(0, d - wide);
      const width = Math.min(wide, (face < 2 ? w : d) * 0.95);
      add("camouflage mud", [x, tall / 2, z], face < 2 ? [width, tall, 0.012] : [0.012, tall, width], scarTints.mud);
    }
    // A firing slit in the tall piers, facing west toward the British.
    if (h > 2.2 && !b.founded) add("loophole", [-(w / 2 + 0.01), h * 0.62, 0], [0.012, 0.16, Math.min(0.8, d * 0.6)], scarTints.dark);
    // Lumps of concrete at the foot.
    for (let i = 0; i < 2 + stage * 2; i++) {
      const a = r(400 + i) * Math.PI * 2,
        s = 0.12 + r(410 + i) * 0.16;
      add("concrete lump", [Math.cos(a) * (w / 2 + 0.18), s * 0.4, Math.sin(a) * (d / 2 + 0.18)], [s, s * 0.75, s * 0.9], scarTints.lump, {
        rotation: [r(420 + i) * 30, r(430 + i) * 180, r(440 + i) * 25],
        stone: true,
      });
    }
  } else {
    // Roof slab: a mud and turf skin on top, laid for cover from the air.
    add("turf and mud on the roof", [0, h + 0.02, 0], [w * 0.86, 0.04, d * 0.8], "#3b3d2b");
    for (let i = 0; i < 4; i++)
      add(
        "tussock on the roof",
        [(r(500 + i) - 0.5) * w * 0.7, h + 0.07, (r(510 + i) - 0.5) * d * 0.6],
        [0.3, 0.08, 0.26],
        scarTints.grass,
      );
  }
  return parts;
}

// Duckboard tracks laid across the open ground. Each segment is one stretch
// of track about 2.4 m long: a pair of runners with slats across, following
// the ground. Shell holes, trenches and old bits of the farm break it.
export type TrackSegment = {
  x: number;
  z: number;
  yaw: number;
  // Planks in the segment's frame: x across the track, z along it, y the
  // ground under each part (already added).
  boxes: BackdropBox[];
};
// Polylines of track: the first `fieldTracks` laid over no man's land, where
// the August attacks pushed them forward, and the ration and ammunition tracks behind
// each side's lines.
const fieldTracks = 4;
export const trackRoutes: Vec[][] = [
  [
    { x: -50, z: 6 },
    { x: -47, z: 11 },
    { x: -33, z: 14 },
    { x: -19, z: 9 },
    { x: -9, z: 13 },
    { x: 2, z: 8 },
    { x: 11, z: 12 },
    { x: 18, z: 10 },
  ],
  [
    { x: -19, z: -31 },
    { x: -10, z: -28 },
    { x: -2, z: -31 },
    { x: 7, z: -27 },
    { x: 18, z: -30 },
  ],
  [
    { x: -18, z: -12 },
    { x: -8, z: -9 },
    { x: 4, z: -13 },
    { x: 18, z: -9 },
  ],
  [
    { x: -18, z: 55 },
    { x: -9, z: 58 },
    { x: 0, z: 54 },
  ],
  [
    { x: -76, z: -16 },
    { x: -64, z: -12 },
    { x: -55, z: -18 },
    { x: -50, z: -30 },
  ],
  [
    { x: -74, z: 30 },
    { x: -62, z: 26 },
    { x: -52, z: 32 },
    { x: -50, z: 50 },
  ],
  [
    { x: 76, z: 18 },
    { x: 64, z: 14 },
    { x: 54, z: 20 },
    { x: 49, z: 30 },
  ],
  [
    { x: 74, z: -30 },
    { x: 62, z: -26 },
    { x: 50, z: -32 },
    { x: 49, z: -50 },
  ],
];
const segmentLength = 2.4;
const surface = (map: MapDefinition) => map.terrain?.bankHeight ?? 0;
export function duckboardTracks(map: MapDefinition): TrackSegment[] {
  // Verdun's corduroy roads share the duckboards' one mesh.
  if (!ypresDressed(map)) return verdunCorduroy(map);
  const out: TrackSegment[] = [],
    top = surface(map),
    area = playArea(map);
  const clear = (p: Vec) =>
    Math.abs(p.x) < area.width / 2 - 3 &&
    Math.abs(p.z) < area.depth / 2 - 3 &&
    !Object.values(map.spawn).some((s) => dist(s, p) < 8) &&
    !map.sectors.some((s) => dist(s, p) < 5) &&
    !map.boxes.some((b) => Math.abs(b.x - p.x) < b.w / 2 + 0.6 && Math.abs(b.z - p.z) < b.d / 2 + 0.6);
  const { widened } = layoutOf(map);
  // Across no man's land the tracks lie where the ground carries them over the flood.
  [...(map.flood?.tracks ?? []), ...trackRoutes.slice(map.flood ? fieldTracks : 0).map((route) => route.map(widened))].forEach(
    (route, n) => {
      for (let i = 1; i < route.length; i++) {
        const a = route[i - 1],
          b = route[i],
          length = dist(a, b),
          steps = Math.max(1, Math.round(length / segmentLength));
        const yaw = Math.atan2(b.x - a.x, b.z - a.z);
        for (let k = 0; k < steps; k++) {
          const t = (k + 0.5) / steps,
            c = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
          const id = n * 1000 + i * 50 + k;
          // Shelled away: a stretch here and there is simply gone.
          if (hash(id * 1.31) < 0.08 || !clear(c)) continue;
          const along = { x: Math.sin(yaw), z: Math.cos(yaw) },
            across = { x: Math.cos(yaw), z: -Math.sin(yaw) };
          const at = (u: number, v: number) => groundHeight(c.x + across.x * u + along.x * v, c.z + across.z * u + along.z * v, map);
          // Only on the open surface: never down into a trench, crater or sap.
          const levels = [-1.2, 0, 1.2].flatMap((v) => [-0.5, 0.5].map((u) => at(u, v)));
          if (Math.min(...levels) < top - 0.7 || Math.max(...levels) - Math.min(...levels) > 0.5) continue;
          const sunk = hash(id * 2.17) < 0.18 ? 0.06 + hash(id * 2.9) * 0.05 : 0;
          const boxes: BackdropBox[] = [];
          for (const u of [-0.42, 0.42])
            boxes.push({ x: u, y: (at(u, -1.1) + at(u, 1.1)) / 2 - sunk - 0.02, z: 0, w: 0.09, h: 0.09, d: 2.36, color: "#4a3f30" });
          for (let s = 0; s < 8; s++) {
            if (hash(id * 7 + s) < 0.1) continue; // a missing slat
            const v = -1.05 + s * 0.3,
              wear = hash(id * 11 + s) - 0.5;
            boxes.push({
              x: wear * 0.06,
              y: at(0, v) + 0.06 - sunk + wear * 0.02,
              z: v,
              w: 1.12 + wear * 0.1,
              h: 0.04,
              d: 0.2,
              yaw: wear * 0.08,
              lean: sunk ? wear * 0.12 : 0,
              color: s % 3 ? (wear > 0.2 ? "#6c5c45" : "#65563f") : "#55493a",
            });
          }
          // Mud trodden over the boards.
          if (hash(id * 3.3) < 0.45)
            boxes.push({
              x: (hash(id * 4.1) - 0.5) * 0.4,
              y: at(0, 0) + 0.075 - sunk,
              z: (hash(id * 5.3) - 0.5) * 1.4,
              w: 0.7,
              h: 0.012,
              d: 0.5,
              color: "#3f3727",
            });
          out.push({ x: c.x, z: c.z, yaw, boxes });
        }
      }
    },
  );
  return out;
}
// Where a raindrop landing at (x, z) hits a track's slats: its height, or
// undefined off the boards. Used for splashes, cheaply, from a coarse grid.
export function trackSurface(segments: TrackSegment[]) {
  const cells = new Map<string, number>(),
    key = (x: number, z: number) => `${Math.round(x * 2)}:${Math.round(z * 2)}`;
  for (const s of segments) {
    const along = { x: Math.sin(s.yaw), z: Math.cos(s.yaw) },
      across = { x: Math.cos(s.yaw), z: -Math.sin(s.yaw) };
    for (const b of s.boxes) {
      if (b.h !== 0.04) continue;
      for (const u of [-0.4, 0, 0.4]) cells.set(key(s.x + across.x * u + along.x * b.z, s.z + across.z * u + along.z * b.z), b.y + b.h);
    }
  }
  return (x: number, z: number) => cells.get(key(x, z));
}
// A track segment's boxes in world space, for one merged mesh or a test.
export function worldTrackBoxes(s: TrackSegment): BackdropBox[] {
  const c = Math.cos(s.yaw),
    n = Math.sin(s.yaw);
  return s.boxes.map((b) => ({ ...b, x: s.x + b.x * c + b.z * n, z: s.z - b.x * n + b.z * c, yaw: (b.yaw ?? 0) + s.yaw }));
}

// Wreckage afloat in the drowned shell holes: planks, a broken duckboard,
// a ration tin, a helmet crown, a water bottle. Pieces sit at the pond's
// centre offset by a fraction of its radius, so they stay on the water as it
// rises; the view lifts them with the level and bobs them.
export type FloatingPiece = { pond: number; dx: number; dz: number; yaw: number; box: BackdropBox };
export function floatingDebris(map: MapDefinition, ponds: RainPond[] = rainPonds(map)): FloatingPiece[] {
  if (!ypresDressed(map)) return [];
  const out: FloatingPiece[] = [];
  ponds.forEach((p, i) => {
    const count = p.radius > 1.4 ? 3 : 2;
    for (let k = 0; k < count; k++) {
      const id = i * 17 + k,
        a = hash(id * 1.7) * Math.PI * 2,
        reach = 0.25 + hash(id * 2.3) * 0.4;
      const kind = Math.floor(hash(id * 3.1) * 5);
      const box: BackdropBox =
        kind === 0
          ? { x: 0, y: 0, z: 0, w: 0.16, h: 0.035, d: 1.1, color: "#5e4f3b" }
          : kind === 1
            ? { x: 0, y: 0, z: 0, w: 0.55, h: 0.04, d: 0.8, color: "#56493a" }
            : kind === 2
              ? { x: 0, y: 0, z: 0, w: 0.1, h: 0.1, d: 0.13, color: "#6f6b5c", lean: 1.2 }
              : kind === 3
                ? { x: 0, y: 0, z: 0, w: 0.32, h: 0.05, d: 0.32, color: "#4a4f43", shape: "crown" }
                : { x: 0, y: 0, z: 0, w: 0.05, h: 0.05, d: 0.62, color: "#3c3428" };
      out.push({ pond: i, dx: Math.cos(a) * reach, dz: Math.sin(a) * reach, yaw: hash(id * 4.7) * Math.PI * 2, box });
    }
  });
  return out;
}
// The world position of a floating piece at this water level and time.
export function floatingAt(piece: FloatingPiece, pond: RainPond, level: number, seconds: number) {
  // Smaller ponds early in the flood are narrow: keep pieces inside the water.
  const room = Math.max(0.15, Math.min(1, (level - pond.low) / Math.max(0.05, pond.high - pond.low)));
  const phase = piece.pond * 1.9 + piece.dx * 5;
  return {
    x: pond.x + piece.dx * pond.radius * room + Math.sin(seconds * 0.11 + phase) * 0.05,
    y: level + piece.box.h * 0.3 + Math.sin(seconds * 1.3 + phase) * 0.008,
    z: pond.z + piece.dz * pond.radius * room + Math.cos(seconds * 0.09 + phase) * 0.05,
    yaw: piece.yaw + Math.sin(seconds * 0.05 + phase) * 0.3,
  };
}
