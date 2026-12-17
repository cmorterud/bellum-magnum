import type { MapDefinition } from "./map";
import { railheadRules, railheadWagonPlacements, wagonWidth } from "./railhead-map";
import { Builder, linear, type CampMesh } from "./training-camp";
import { dressed } from "./map-traits";

// The look of the Railhead goods yard (src/railhead-map.ts). The wagons, the
// ration stores, the water cranes and the yard walls are plain solid boxes in
// the map; this draws them, with the sidings' rails and sleepers, as one
// vertex-coloured mesh (a handful of draws for the whole yard). Presentation
// only: nothing here collides, and every piece stays inside the box that
// stands for it, so what a player sees is what stops a bullet.
export const railheadDressed = (map: Pick<MapDefinition, "id">) => dressed(map, "railhead-yard");
// The map's solid boxes this mesh draws in place of the plain box renderer.
export const railheadDrawsBox = (map: Pick<MapDefinition, "id">, box: { kind: string; id?: string }) =>
  railheadDressed(map) && (box.kind === "container" || box.kind === "building") && !!box.id?.startsWith("railhead-");

type P3 = [number, number, number];
const y0 = railheadRules.ground,
  half = railheadRules.yard / 2;
const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
};
const quad = (b: Builder, points: P3[], hex: string, centre: P3) => b.face(points, linear(hex), centre);

// Wheels, axle boxes, the frame and buffers: every wagon's running gear.
function runningGear(b: Builder, x: number, z: number, length: number) {
  const gauge = 0.72,
    r = 0.46;
  for (const az of [-1, 1]) {
    const axle = z + az * (length / 2 - 1.15);
    for (const s of [-1, 1]) {
      b.frustum([x + s * gauge - 0.05 * s, y0 + 0.12 + r, axle], [s, 0, 0], r, r, 0.1, 12, "#2b2926");
      b.frustum([x + s * gauge, y0 + 0.12 + r, axle], [s, 0, 0], 0.13, 0.13, 0.26, 6, "#1f1e1c");
      // Axle box and the leaf spring over it.
      b.box(x + s * 0.98, y0 + 0.42, axle, 0.24, 0.34, 0.34, "#262523");
      b.box(x + s * 0.98, y0 + 0.78, axle, 0.14, 0.08, 1.2, "#2f2d2a");
    }
    b.box(x, y0 + 0.12 + r - 0.05, axle, 1.7, 0.1, 0.1, "#1f1e1c");
  }
  // Solebars and the floor frame.
  for (const s of [-1, 1]) b.box(x + s * 1.08, y0 + 0.62, z, 0.12, 0.3, length - 0.1, "#2a2826");
  b.box(x, y0 + 0.66, z, 2.1, 0.22, length - 0.3, "#222120");
  // Buffer beams and sprung buffers at both ends.
  for (const e of [-1, 1]) {
    const end = z + e * (length / 2 - 0.08);
    b.box(x, y0 + 0.62, end, wagonWidth, 0.3, 0.16, "#4a2a22");
    for (const s of [-1, 1]) {
      b.frustum([x + s * 0.85, y0 + 0.8, end], [0, 0, e], 0.09, 0.09, 0.3, 6, "#2b2926");
      b.frustum([x + s * 0.85, y0 + 0.8, end + e * 0.3], [0, 0, e], 0.17, 0.17, 0.05, 8, "#3a3835");
    }
    // The coupling hook and a slack link of chain.
    b.box(x, y0 + 0.74, end + e * 0.22, 0.08, 0.08, 0.3, "#1f1e1c");
  }
}

// Vertical boarding, corner posts and the diagonal braces on both long sides.
function boarding(
  b: Builder,
  x: number,
  z: number,
  length: number,
  from: number,
  to: number,
  body: string,
  seam: string,
  frame: string,
  salt: number,
) {
  const tall = to - from;
  for (const s of [-1, 1]) {
    const face = x + s * (wagonWidth / 2);
    for (let k = -length / 2 + 0.3; k < length / 2 - 0.1; k += 0.42) b.box(face + s * 0.004, y0 + from, z + k, 0.012, tall, 0.025, seam);
    for (const e of [-1, 1]) b.box(face, y0 + from, z + e * (length / 2 - 0.07), 0.08, tall, 0.14, frame);
    // A planked panel's weathering: a few boards a shade lighter or darker.
    for (let k = 0; k < 5; k++) {
      const at = -length / 2 + 0.5 + hash(salt * 17 + k * 3 + s) * (length - 1);
      b.box(face + s * 0.006, y0 + from + 0.02, z + at, 0.012, tall - 0.04, 0.36, hash(salt + k) > 0.5 ? body : seam);
    }
    if (tall > 1.2)
      for (const e of [-1, 1]) {
        const span = length / 2 - 0.6,
          rise = tall - 0.2,
          angle = Math.atan2(span * 0.9, rise);
        b.box(
          face + s * 0.03,
          y0 + from + 0.08,
          z + e * (length / 2 - 0.25),
          0.05,
          Math.hypot(rise, span * 0.9) * 0.98,
          0.12,
          frame,
          0,
          -e * angle,
        );
      }
  }
}

function wagon(b: Builder, p: ReturnType<typeof railheadWagonPlacements>[number], salt: number) {
  const { x, z, length, height } = p;
  runningGear(b, x, z, length);
  // French Nord vans in oxide brown, War Department ones in grey.
  const grey = hash(salt * 7.3) > 0.5;
  const body = grey ? "#5c605e" : "#6a3b2b",
    seam = grey ? "#474b4a" : "#4f2b20",
    frame = "#2a2826";
  if (p.type === "van") {
    const eave = height - 0.26;
    b.box(x, y0 + 0.82, z, wagonWidth - 0.02, eave - 0.82, length - 0.04, body);
    boarding(b, x, z, length, 0.82, eave, body, seam, frame, salt);
    // A sliding door on each side, its runner rail and stencilled capacity board.
    for (const s of [-1, 1]) {
      const face = x + s * (wagonWidth / 2 + 0.03);
      b.box(face, y0 + 0.9, z + 0.25, 0.05, eave - 1.05, 1.7, seam);
      b.box(face + s * 0.02, y0 + eave - 0.2, z + 0.25, 0.04, 0.06, 3.2, frame);
      b.box(face + s * 0.03, y0 + 1.1, z + 0.25, 0.03, 0.06, 1.5, frame);
      b.box(face, y0 + eave - 0.85, z - length / 2 + 1.1, 0.03, 0.42, 0.9, "#cfc6b0");
      b.box(face + s * 0.005, y0 + eave - 0.75, z - length / 2 + 1.1, 0.03, 0.06, 0.7, "#3a3530");
      b.box(face + s * 0.005, y0 + eave - 0.62, z - length / 2 + 1.1, 0.03, 0.06, 0.5, "#3a3530");
    }
    // A low curved roof: two shallow slopes with an overhang at the ends.
    b.box(x, y0 + eave - 0.04, z, wagonWidth + 0.08, 0.06, length + 0.12, "#3c3d3b");
    b.prism(x, y0 + eave + 0.02, z, length + 0.12, wagonWidth + 0.1, 0.24, grey ? "#45494a" : "#4a4440", Math.PI / 2, frame);
    // Ladder rungs up one end.
    const end = z + (p.turned ? -1 : 1) * (length / 2 + 0.03);
    for (let r = 1.0; r < eave - 0.1; r += 0.32) b.box(x + 0.85, y0 + r, end, 0.36, 0.035, 0.035, frame);
  } else if (p.type === "open") {
    // A planked open wagon, brim-full of coal: waist-high cover you can climb.
    for (const s of [-1, 1]) b.box(x + s * (wagonWidth / 2 - 0.05), y0 + 0.82, z, 0.1, height - 0.82, length - 0.04, body);
    for (const e of [-1, 1]) b.box(x, y0 + 0.82, z + e * (length / 2 - 0.07), wagonWidth - 0.04, height - 0.82, 0.1, body);
    boarding(b, x, z, length, 0.82, height, body, seam, frame, salt);
    b.box(x, y0 + 0.82, z, wagonWidth - 0.2, height - 0.86, length - 0.24, "#1c1b1a");
    for (let k = 0; k < 7; k++) {
      const cx = x + (hash(salt + k * 5) - 0.5) * 1.6,
        cz = z + (hash(salt * 3 + k) - 0.5) * (length - 1.2);
      b.blob(cx, y0 + height - 0.08, cz, 0.7 + hash(k) * 0.5, 0.16, 0.6 + hash(k + 9) * 0.5, k % 2 ? "#232220" : "#161514", salt + k);
    }
  } else {
    // A flat wagon: a plank deck with stanchion pockets; its crates are the map's.
    b.box(x, y0 + 0.82, z, wagonWidth, height - 0.82, length, "#5b4734");
    for (let k = -length / 2 + 0.15; k < length / 2; k += 0.3) b.box(x, y0 + height, z + k, wagonWidth - 0.04, 0.006, 0.012, "#3d3024");
    for (const s of [-1, 1])
      for (const e of [-1, 0, 1]) b.box(x + s * (wagonWidth / 2 - 0.05), y0 + height, z + e * (length / 2 - 0.4), 0.08, 0.5, 0.08, frame);
    // Lashing ropes over the load.
    for (const k of [-0.9, 0.9]) b.box(x, y0 + height + 1.25, z + k, wagonWidth - 0.15, 0.03, 0.03, "#8a7a5c");
  }
}

// The sidings' ballast, sleepers and rails, under the yard walls' gates.
function sidings(b: Builder) {
  for (const x of railheadRules.sidings) {
    quad(
      b,
      [
        [x - 1.4, y0 + 0.012, -half],
        [x + 1.4, y0 + 0.012, -half],
        [x + 1.4, y0 + 0.012, half],
        [x - 1.4, y0 + 0.012, half],
      ],
      "#4b4741",
      [x, y0 - 1, 0],
    );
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
  railheadWagonPlacements().forEach((p, i) => wagon(b, p, i + 1));
  for (const box of map.boxes) {
    if (!box.id?.startsWith("railhead-store")) continue;
    store(b, box.x, box.z, box.w, box.d, box.h, box.x < 0 ? 1 : -1);
  }
  for (const box of map.boxes) if (box.id?.startsWith("railhead-water-crane")) waterCrane(b, box.x, box.z, box.h, box.z > 0 ? 1 : -1);
  walls(b);
  beyond(b);
  return b.mesh;
}
