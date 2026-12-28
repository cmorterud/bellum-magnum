import type { MapDefinition } from "./map";
import { railheadRules } from "./railhead-map";
import { footbridge } from "./railhead-trains";
import { Builder, linear, type CampMesh } from "./painted-builder";

// The look of the Railhead goods yard (src/railhead-map.ts). The footbridge, the
// ration stores, the water cranes and the yard walls are plain solid boxes in
// the map; this draws them, with the sidings' rails and sleepers, as one
// vertex-coloured mesh (a handful of draws for the whole yard). Presentation
// only: nothing here collides, and every piece stays inside the box that
// stands for it, so what a player sees is what stops a bullet. What rolls is
// drawn apart, each rake its own mesh (src/railhead-trains.ts).
// The map's solid boxes this mesh draws in place of the plain box renderer.
export const railheadDrawsBox = (box: { kind: string; id?: string }) =>
  (box.kind === "container" || box.kind === "building") && !!box.id?.startsWith("railhead-");

type P3 = [number, number, number];
const y0 = railheadRules.ground,
  half = railheadRules.yard / 2;
const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
};
const quad = (b: Builder, points: P3[], hex: string, centre: P3) => b.face(points, linear(hex), centre);

// The trolley's light railway up the middle of the yard: 60 cm track on steel
// sleepers, a buffer of old sleepers at each end.
function lightRailway(b: Builder) {
  const { trolley } = railheadRules,
    end = trolley.d / 2 + 8.15;
  ballast(b, 0, 0.75, end, 40, 260);
  for (let z = -end + 0.2; z < end; z += 0.55) b.box(0, y0 + 0.01, z, 1.15, 0.05, 0.14, hash(z * 5) > 0.4 ? "#3f3a34" : "#4a4138");
  for (const s of [-1, 1]) {
    b.box(s * 0.3, y0 + 0.05, 0, 0.045, 0.06, end * 2, "#5c5852");
    b.box(0, y0, s * (end + 0.12), 1.3, 0.24, 0.24, "#3a2f25");
  }
}

// The stone the tracks are packed in, as beds with a texture of their own
// (ballastPixels), ragged at the edges and level with a man's sole.
const beds = [
  ...railheadRules.sidings.map((x) => ({ x, wide: 1.5, end: half })),
  { x: 0, wide: 0.72, end: railheadRules.trolley.d / 2 + 8.15 },
];
export function ballastBeds() {
  const positions: number[] = [],
    normals: number[] = [],
    uvs: number[] = [],
    indices: number[] = [],
    step = 0.5;
  for (const { x, wide, end } of beds) {
    const n = Math.round((end * 2) / step);
    for (let i = 0; i <= n; i++) {
      const z = -end + (i / n) * end * 2;
      for (const [k, [at, y]] of [
        [-1, -0.012],
        [-0.72, 0.024],
        [0.72, 0.024],
        [1, -0.012],
      ].entries()) {
        const px = x + at * wide + (k % 3 ? 0 : (hash(z * 7.1 + k + x) - 0.5) * 0.34);
        positions.push(px, y0 + y, z);
        normals.push(k % 3 ? 0 : at * 0.2, 1, 0);
        uvs.push(px / 1.3, z / 1.3);
      }
      if (!i) continue;
      const f = positions.length / 3 - 8;
      for (let k = 0; k < 3; k++) indices.push(f + k, f + k + 4, f + k + 1, f + k + 1, f + k + 4, f + k + 5);
    }
  }
  return { positions, normals, uvs, indices };
}
/** Broken stone from above: each lump lit from one side, dark in the gaps, sooty and oily in drifts. */
export function ballastPixels(size = 512, across = 22) {
  const out = new Uint8Array(size * size * 4),
    cell = size / across,
    lumps = Array.from({ length: across * across }, (_, i) => ({
      x: (i % across) + 0.5 + (hash(i * 1.1) - 0.5) * 0.7,
      y: Math.floor(i / across) + 0.5 + (hash(i * 2.3) - 0.5) * 0.7,
      size: 0.8 + hash(i * 3.7) * 0.5,
      tone: 0.62 + hash(i * 4.9) * 0.5,
      warm: hash(i * 6.1),
      tilt: (hash(i * 7.7) - 0.5) * 0.5,
      roll: (hash(i * 8.3) - 0.5) * 0.5,
    }));
  for (let y = 0, o = 0; y < size; y++)
    for (let x = 0; x < size; x++, o += 4) {
      const u = x / cell,
        v = y / cell;
      let first = 9,
        second = 9,
        best = lumps[0],
        bx = 0,
        by = 0;
      for (let j = Math.floor(v) - 1; j <= Math.floor(v) + 1; j++)
        for (let i = Math.floor(u) - 1; i <= Math.floor(u) + 1; i++) {
          const lump = lumps[((j + across) % across) * across + ((i + across) % across)],
            dx = u - (lump.x + i - ((i + across) % across)),
            dy = v - (lump.y + j - ((j + across) % across)),
            d = (Math.abs(dx) * 0.55 + Math.hypot(dx, dy) * 0.6) / lump.size;
          if (d < first) {
            second = first;
            first = d;
            best = lump;
            bx = dx;
            by = dy;
          } else if (d < second) second = d;
        }
      const gap = Math.min(1, (second - first) * 5),
        light = 1 + (bx * (0.5 + best.tilt) + by * (0.35 + best.roll)) * 0.8,
        tone = best.tone * light * (0.38 + 0.62 * gap) * 105 + hash(o * 0.37) * 9;
      out[o] = tone * (1.02 + best.warm * 0.1);
      out[o + 1] = tone;
      out[o + 2] = tone * (0.94 - best.warm * 0.1);
      out[o + 3] = 255;
    }
  return out;
}
// Loose stones on the bed and kicked off it.
function ballast(b: Builder, x: number, wide: number, end: number, seed: number, loose: number) {
  for (let i = 0; i < loose; i++) {
    const at = (hash(i * 1.7 + seed) + hash(i * 2.9 + seed) - 1) * wide * 1.4;
    stone(b, x + at, -end + hash(i * 4.3 + seed) * 2 * end, 0.022 + hash(i * 5.9 + seed) ** 3 * 0.045, i + seed);
  }
}
const stoneTints = ["#5c574f", "#67625a", "#4d4a45", "#433f3b", "#6f675b"].map(linear);
/** One lump of ballast: a crooked point over four crooked corners. */
function stone(b: Builder, x: number, z: number, size: number, seed: number) {
  const centre: P3 = [x, y0 + 0.02, z],
    tint = stoneTints[Math.floor(hash(seed * 1.3) * 5)],
    turn = hash(seed * 2.1) * 6.28,
    foot = Array.from({ length: 5 }, (_, k): P3 => {
      const a = turn + k * 1.257,
        r = size * (0.75 + hash(seed + k * 9.1) * 0.5);
      return [x + Math.cos(a) * r, y0 + 0.01, z + Math.sin(a) * r];
    }),
    head = foot.map(
      ([fx, , fz], k): P3 => [x + (fx - x) * 0.6, y0 + 0.02 + size * (0.75 + hash(seed + k * 3.3) * 0.5), z + (fz - z) * 0.6],
    );
  for (let k = 0; k < 5; k++) b.face([foot[k], foot[(k + 1) % 5], head[(k + 1) % 5], head[k]], tint, centre);
  b.face(head, tint, centre);
}

// The sidings' ballast, sleepers and rails, under the yard walls' gates.
function sidings(b: Builder) {
  for (const x of railheadRules.sidings) {
    ballast(b, x, 1.55, half, x, 2200);
    for (let z = -half + 0.3; z < half; z += 0.68) b.box(x, y0 + 0.012, z, 2.3, 0.07, 0.2, hash(z * 3 + x) > 0.3 ? "#3a3027" : "#4a3d30");
    for (const s of [-1, 1]) {
      b.box(x + s * 0.72, y0 + 0.08, 0, 0.12, 0.03, half * 2, "#2e2c29");
      b.box(x + s * 0.72, y0 + 0.11, 0, 0.05, 0.08, half * 2, "#5c5852");
    }
  }
}

// The ration store: a weatherboarded hut under a corrugated roof, its door
// toward its own spawn and two shuttered windows toward the yard.
function store(b: Builder, x: number, z: number, w: number, d: number, h: number, facing: 1 | -1) {
  const wall = h - 0.75;
  b.box(x, y0, z, w - 0.04, wall, d - 0.04, "#5d4c39");
  for (let y = 0.3; y < wall; y += 0.28) {
    b.box(x, y0 + y, z, w + 0.01, 0.025, d + 0.01, "#4a3c2d");
  }
  for (const s of [-1, 1]) for (const e of [-1, 1]) b.box(x + s * (w / 2 - 0.06), y0, z + e * (d / 2 - 0.06), 0.14, wall, 0.14, "#3a2f24");
  // Door at the back, shutters on the yard side.
  b.box(x - facing * (w / 2 + 0.02), y0, z + 1.2, 0.05, 2.0, 0.95, "#3c3026");
  b.box(x - facing * (w / 2 + 0.04), y0 + 1.0, z + 1.5, 0.03, 0.06, 0.08, "#8a8478");
  for (const k of [-1.6, 1.6]) {
    b.box(x + facing * (w / 2 + 0.02), y0 + 1.1, z + k, 0.04, 0.8, 0.9, "#1d1915");
    b.box(x + facing * (w / 2 + 0.04), y0 + 1.1, z + k - 0.55, 0.04, 0.8, 0.2, "#4b3b2c");
    b.box(x + facing * (w / 2 + 0.04), y0 + 1.1, z + k + 0.55, 0.04, 0.8, 0.2, "#4b3b2c");
  }
  b.prism(x, y0 + wall, z, d + 0.3, w + 0.5, h - wall, "#575b57", Math.PI / 2, "#5d4c39");
  // Corrugations as light bands down each slope.
  for (let k = -d / 2; k < d / 2; k += 0.3) {
    for (const s of [-1, 1]) {
      const a: P3 = [x + s * (w / 2 + 0.25), y0 + wall + 0.005, z + k],
        c: P3 = [x, y0 + h + 0.005, z + k];
      quad(b, [a, [a[0], a[1], a[2] + 0.1], [c[0], c[1], c[2] + 0.1], c], "#686c67", [x, y0, z + k]);
    }
  }
  // A notice board by the door and a fire bucket.
  b.box(x - facing * (w / 2 + 0.03), y0 + 1.2, z - 0.8, 0.04, 0.6, 0.8, "#cfc6b0");
  b.frustum([x - facing * (w / 2 + 0.3), y0, z - 2], [0, 1, 0], 0.13, 0.16, 0.3, 8, "#8a2d22");
}

// A cast-iron water crane: column, swinging arm and a leather bag hanging down.
function waterCrane(b: Builder, x: number, z: number, h: number, toward: 1 | -1) {
  b.box(x, y0, z, 0.7, 0.25, 0.7, "#55524c");
  b.frustum([x, y0 + 0.25, z], [0, 1, 0], 0.22, 0.17, h - 0.65, 10, "#2f3a35");
  b.frustum([x, y0 + h - 0.45, z], [toward, 0, 0], 0.11, 0.09, 1.9, 8, "#2f3a35");
  b.box(x, y0 + h - 0.42, z, 0.3, 0.42, 0.3, "#29322e");
  b.box(x + toward * 1.85, y0 + h - 1.75, z, 0.18, 1.35, 0.18, "#3a2c22");
  b.frustum([x, y0 + h - 0.05, z], [0, 1, 0], 0.08, 0.02, 0.2, 6, "#29322e");
}

// The yard walls. Behind each spawn a brick goods shed backs onto the yard;
// north and south, a close-boarded fence with double gates where the sidings
// run out. Every face stays on the yard side of its collider.
function walls(b: Builder) {
  const h = railheadRules.wallHeight,
    t = 1;
  for (const s of [-1, 1]) {
    const x = s * (half + t / 2);
    b.box(x, y0, 0, t, h, half * 2 + 2 * t, "#74402f");
    // Pilasters, a blue-brick plinth, a string course and coping.
    for (let z = -half + 2.2; z < half; z += 4.4) b.box(x - s * 0.5, y0, z, 0.3, h, 0.55, "#6b3a2b");
    b.box(x - s * 0.5, y0, 0, 0.06, 0.55, half * 2, "#3d3a3a");
    b.box(x - s * 0.52, y0 + 3.3, 0, 0.06, 0.16, half * 2, "#8c5a44");
    b.box(x, y0 + h, 0, t + 0.2, 0.12, half * 2 + 2 * t, "#6d6a63");
    // Boarded windows in every bay but one, which has a painted yard sign.
    for (let z = -half + 4.4; z < half - 1; z += 4.4) {
      b.box(x - s * 0.505, y0 + 2.25, z, 0.04, 1.0, 1.5, "#4e3f30");
      for (const k of [-0.4, 0, 0.4]) b.box(x - s * 0.52, y0 + 2.25, z + k, 0.03, 1.0, 0.03, "#2f261e");
      b.box(x - s * 0.52, y0 + 3.2, z, 0.05, 0.12, 1.7, "#8c5a44");
    }
    // Brick courses as faint bands.
    for (let y = 0.7; y < h; y += 0.45) b.box(x - s * 0.502, y0 + y, 0, 0.004, 0.02, half * 2, "#62362a");
    // The shed roof beyond, falling away from the yard.
    const out = s * (half + t),
      far = s * (half + 9);
    quad(
      b,
      [
        [out, y0 + h + 0.12, -half - t],
        [far, y0 + h - 1.2, -half - t],
        [far, y0 + h - 1.2, half + t],
        [out, y0 + h + 0.12, half + t],
      ],
      "#4a4b4c",
      [s * (half + 4), y0, 0],
    );
    for (let z = -half; z < half; z += 0.9)
      quad(
        b,
        [
          [out, y0 + h + 0.13, z],
          [far, y0 + h - 1.19, z],
          [far, y0 + h - 1.19, z + 0.06],
          [out, y0 + h + 0.13, z + 0.06],
        ],
        "#3b3c3d",
        [s * (half + 4), y0, z],
      );
  }
  for (const s of [-1, 1]) {
    const z = s * (half + t / 2);
    b.box(0, y0, z, half * 2 + 2 * t, h, t, "#4e4134");
    for (let x = -half + 0.12; x < half; x += 0.24) b.box(x, y0, z - s * 0.5, 0.015, h, 0.01, "#3b3027");
    for (let x = -half; x <= half; x += 2.75) b.box(x, y0, z - s * 0.56, 0.16, h + 0.15, 0.14, "#352b22");
    for (const y of [0.4, 2.0, 3.7]) b.box(0, y0 + y, z - s * 0.58, half * 2, 0.14, 0.05, "#3e3228");
    // The gates where each siding runs out: two leaves, ledged and braced.
    for (const gx of railheadRules.sidings) {
      b.box(gx, y0, z - s * 0.52, 3.6, h - 0.2, 0.04, "#5b4a38");
      b.box(gx, y0, z - s * 0.56, 0.05, h - 0.2, 0.04, "#2b231c");
      for (const leaf of [-1, 1]) {
        const cx = gx + leaf * 0.9;
        for (const y of [0.3, 1.9, 3.4]) b.box(cx, y0 + y, z - s * 0.57, 1.7, 0.16, 0.05, "#463829");
        b.box(cx, y0 + 0.4, z - s * 0.58, 0.12, 3.25, 0.04, "#463829", 0, leaf * 0.48);
      }
      for (const post of [-1.85, 1.85]) b.box(gx + post, y0, z - s * 0.6, 0.3, h + 0.3, 0.3, "#3a2f25");
    }
  }
  // Brick piers at the corners.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * (half + 0.5), y0, sz * (half + 0.5), 1.4, h + 0.4, 1.4, "#6b3a2b");
}

// What shows over the walls: the station's water tower, a signal gantry and
// the roofs of the sheds beyond, so the yard sits in a town, not a void.
function beyond(b: Builder) {
  // The ground out there, the line and the town are src/railhead-backdrop.ts.
  const tx = -14,
    tz = -(half + 7);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(tx + sx * 1.6, y0, tz + sz * 1.6, 0.4, 7, 0.4, "#6b3a2b");
  b.box(tx, y0 + 7, tz, 4.4, 2.4, 4.4, "#3d4442");
  b.box(tx, y0 + 9.4, tz, 4.6, 0.14, 4.6, "#2e3433");
  const gz = half + 6;
  for (const sx of [-1, 1]) b.box(10 + sx * 3, y0, gz, 0.3, 7.5, 0.3, "#3d3a36");
  b.box(10, y0 + 7.2, gz, 6.4, 0.35, 0.35, "#3d3a36");
  for (const k of [-1.5, 0, 1.5]) {
    b.box(10 + k, y0 + 7.55, gz, 0.12, 1.6, 0.12, "#2c2a27");
    b.box(10 + k + 0.08, y0 + 8.5, gz, 0.06, 0.12, 0.7, k ? "#8a2b22" : "#d8d2c4", 0, k ? 0.6 : -0.6);
  }
  for (const [x, z, w, d, rise] of [
    [24, -half - 9, 12, 7, 2.6],
    [-28, half + 8, 14, 7, 2.4],
    [28, half + 10, 8, 6, 2],
  ] as const) {
    b.box(x, y0, z, w, 5, d, "#6b4a3a");
    b.prism(x, y0 + 5, z, w + 0.4, d + 0.4, rise, "#4b4d4f", 0, "#6b4a3a");
  }
}

export function railheadYard(map: MapDefinition): CampMesh {
  const b = new Builder();
  sidings(b);
  lightRailway(b);
  footbridge(b);
  for (const box of map.boxes) {
    if (!box.id?.startsWith("railhead-store")) continue;
    store(b, box.x, box.z, box.w, box.d, box.h, box.x < 0 ? 1 : -1);
  }
  for (const box of map.boxes) if (box.id?.startsWith("railhead-water-crane")) waterCrane(b, box.x, box.z, box.h, box.z > 0 ? 1 : -1);
  walls(b);
  beyond(b);
  return b.mesh;
}
