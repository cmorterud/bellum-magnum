import { engineBoiler, powderVanBox, railheadRules, railheadWagonPlacements, wagonWidth } from "./railhead-map";
import type { V3 } from "./engine/vec";
import { Builder, type CampMesh } from "./painted-builder";

// What rolls through the Railhead goods yard (src/railhead-map.ts), and the
// footbridge over it: the two rakes with their engines, and the ammunition
// trolley. Presentation only, each piece inside the solid box that stands for
// it; src/render/rolling-stock.ts moves the meshes with those boxes.
// Shown when the models made in Blender don't come (src/railway-models.ts).

const y0 = railheadRules.ground;
const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
};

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
  if (p.type === "engine") return engine(b, x, z, length, height, p.turned ? 1 : -1);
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
    // A flat wagon: a plank deck with stanchion pockets; its crates are chained down.
    b.box(x, y0 + 0.82, z, wagonWidth, height - 0.82, length, "#5b4734");
    for (let k = -length / 2 + 0.15; k < length / 2; k += 0.3) b.box(x, y0 + height, z + k, wagonWidth - 0.04, 0.006, 0.012, "#3d3024");
    for (const s of [-1, 1])
      for (const e of [-1, 0, 1]) b.box(x + s * (wagonWidth / 2 - 0.05), y0 + height, z + e * (length / 2 - 0.4), 0.08, 0.5, 0.08, frame);
    const way = p.turned ? -1 : 1;
    for (const [at, w, h, d] of [
      [-1.1, 1.5, 1.2, 1.5],
      [1.2, 1.4, 0.95, 1.3],
    ] as const)
      crate(b, x, y0 + height, z + way * at, w, h, d);
  }
}

// A stout case: planks, battens and two turns of chain over it.
function crate(b: Builder, x: number, y: number, z: number, w: number, h: number, d: number) {
  b.box(x, y, z, w - 0.05, h - 0.02, d - 0.05, "#7a6242");
  for (const s of [-1, 1]) {
    for (const k of [0.12, h - 0.2]) {
      b.box(x + s * (w / 2 - 0.02), y + k, z, 0.04, 0.1, d, "#5b4734");
      b.box(x, y + k, z + s * (d / 2 - 0.02), w, 0.1, 0.04, "#5b4734");
    }
    for (const e of [-1, 1]) b.box(x + s * (w / 2 - 0.06), y, z + e * (d / 2 - 0.02), 0.1, h - 0.02, 0.05, "#5b4734");
    b.box(x + s * (w / 2 + 0.005), y, z + d * 0.12, 0.02, h, 0.05, "#2b2926");
  }
  b.box(x, y + h - 0.01, z + d * 0.12, w, 0.02, 0.05, "#2b2926");
}

// A little saddle of an engine for shoving wagons about: side tanks, a short
// boiler and a tall chimney at the end marked by `way`, a closed cab at the other.
function engine(b: Builder, x: number, z: number, length: number, height: number, way: 1 | -1) {
  const paint = "#2f4238",
    dark = "#1d211f",
    brass = "#a98544",
    cab = length - engineBoiler.length,
    at = (k: number) => z + way * k,
    front = length / 2,
    cabAt = -front + cab / 2,
    tall = engineBoiler.height;
  // Six coupled wheels, their rods, and the frame over them.
  for (const s of [-1, 1]) {
    for (const k of [-1.9, 0, 1.9]) {
      b.frustum([x + s * 0.67, y0 + 0.66, at(k)], [s, 0, 0], 0.54, 0.54, 0.11, 14, "#8a2f25");
      b.frustum([x + s * 0.78, y0 + 0.66, at(k)], [s, 0, 0], 0.13, 0.13, 0.12, 8, "#3a3835");
    }
    b.box(x + s * 0.92, y0 + 0.5, z, 0.05, 0.12, 4.1, "#6b6963");
    b.box(x + s * 0.95, y0 + 0.62, at(2.55), 0.42, 0.42, 0.8, dark);
    b.box(x + s * 0.55, y0 + 0.72, z, 0.1, 0.34, length - 0.2, dark);
    // Tanks beside the boiler, a brass plate on each.
    b.box(x + s * 0.93, y0 + 1.02, at(0.75), 0.62, 0.98, 3.2, paint);
    b.box(x + s * 1.245, y0 + 1.1, at(0.75), 0.015, 0.82, 3.0, "#3b5145");
    b.box(x + s * 1.25, y0 + 1.4, at(0.75), 0.02, 0.2, 0.5, brass);
    // Cab steps and handrails.
    b.box(x + s * 1.1, y0 + 0.4, at(cabAt), 0.24, 0.05, 0.6, dark);
    for (const k of [-0.42, 0.42]) b.box(x + s * 1.22, y0 + 1.1, at(cabAt + k), 0.03, 1, 0.03, brass);
  }
  b.box(x, y0 + 0.98, z, wagonWidth, 0.08, length - 0.1, dark);
  for (const e of [-1, 1]) {
    b.box(x, y0 + 0.62, z + e * (length / 2 - 0.08), wagonWidth, 0.36, 0.16, "#8a2f25");
    for (const s of [-1, 1]) {
      b.frustum([x + s * 0.85, y0 + 0.8, z + e * (length / 2 - 0.08)], [0, 0, e], 0.1, 0.1, 0.3, 8, "#2b2926");
      b.frustum([x + s * 0.85, y0 + 0.8, z + e * (length / 2 + 0.2)], [0, 0, e], 0.19, 0.19, 0.05, 10, "#3a3835");
    }
  }
  // The boiler, its bands, smokebox, door, dome and chimney.
  const mid = tall - 0.68;
  b.frustum([x, y0 + mid, at(-front + cab)], [0, 0, way], 0.66, 0.66, engineBoiler.length - 0.7, 16, paint);
  b.frustum([x, y0 + mid, at(front - 0.72)], [0, 0, way], 0.68, 0.68, 0.62, 16, dark);
  b.frustum([x, y0 + mid, at(front - 0.12)], [0, 0, way], 0.5, 0.42, 0.08, 14, "#2b302d");
  b.box(x, y0 + mid - 0.03, at(front - 0.03), 0.5, 0.06, 0.05, "#6b6963");
  for (const k of [-0.6, 0.5, 1.6]) b.frustum([x, y0 + mid, at(k)], [0, 0, way], 0.675, 0.675, 0.05, 16, brass, false);
  b.frustum([x, y0 + tall - 0.08, at(0.5)], [0, 1, 0], 0.27, 0.2, 0.38, 12, brass);
  b.frustum([x, y0 + tall - 0.08, at(engineChimney)], [0, 1, 0], 0.17, 0.2, 0.92, 12, dark);
  b.frustum([x, y0 + tall + 0.78, at(engineChimney)], [0, 1, 0], 0.26, 0.24, 0.1, 12, brass);
  // The cab: sheet sides, two round spectacles fore and aft, a doorway and a curved roof.
  b.box(x, y0 + 1.02, at(cabAt), wagonWidth - 0.04, height - 1.26, cab - 0.1, paint);
  for (const s of [-1, 1]) {
    b.box(x + s * (wagonWidth / 2 - 0.01), y0 + 2.05, at(cabAt), 0.03, 0.75, 1.1, "#14171a");
    b.box(x + s * (wagonWidth / 2 - 0.01), y0 + 1.12, at(cabAt), 0.03, 0.82, 0.8, "#26352d");
    for (const e of [-1, 1])
      b.frustum([x + s * 0.72, y0 + 2.62, at(cabAt + e * (cab / 2 - 0.06))], [0, 0, way * e], 0.2, 0.2, 0.04, 12, "#14171a");
  }
  b.box(x, y0 + height - 0.26, at(cabAt), wagonWidth + 0.06, 0.08, cab + 0.1, dark);
  b.prism(x, y0 + height - 0.18, at(cabAt), cab + 0.1, wagonWidth + 0.04, 0.16, "#262b29", Math.PI / 2, dark);
  // The whistle on the cab's roof edge, and a lamp on the bunker.
  b.frustum([x + 0.3, y0 + tall, at(-front + cab + 0.25)], [0, 1, 0], 0.035, 0.035, 0.34, 6, brass);
  b.box(x, y0 + 1.1, at(-front + 0.06), 0.22, 0.28, 0.2, "#b9b2a0");
}
/** How far in front of the engine's middle its chimney stands, and where the smoke leaves it. */
const engineChimney = 2.75,
  engineSmoke = engineBoiler.height + 0.9;

// The ammunition trolley: a low iron deck on four small wheels, with shells
// stacked in their cages at both ends and room between for the flag.
function trolley(b: Builder) {
  const { w, d, h, stack } = railheadRules.trolley;
  b.box(0, y0 + 0.1, 0, w, h - 0.1, d, "#4a4a46");
  for (let k = -d / 2 + 0.15; k < d / 2; k += 0.3) b.box(0, y0 + h, k, w - 0.06, 0.006, 0.02, "#33332f");
  for (const s of [-1, 1]) {
    b.box(s * (w / 2 - 0.04), y0 + 0.05, 0, 0.08, h - 0.05, d, "#33332f");
    for (const e of [-1, 1]) b.frustum([s * 0.3 - 0.03, y0 + 0.17, e * 1.5], [1, 0, 0], 0.13, 0.13, 0.06, 10, "#26241f");
    // Shells standing nose up, three deep and six across, in a slatted cage.
    const z = s * stack.z;
    b.box(0, y0 + h, z, stack.w, 0.1, stack.d, "#5b4734");
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 3; j++) {
        const x = (i - 2.5) * 0.3,
          at = z + (j - 1) * 0.28;
        b.frustum([x, y0 + h + 0.1, at], [0, 1, 0], 0.125, 0.125, 0.6, 8, i % 2 ? "#8f7a3c" : "#6e7350", false);
        b.frustum([x, y0 + h + 0.7, at], [0, 1, 0], 0.125, 0.03, 0.27, 8, "#6b3a2b");
      }
    for (const e of [-1, 1]) {
      for (const k of [-1, 1]) b.box(k * (stack.w / 2 - 0.04), y0 + h, z + e * (stack.d / 2 - 0.04), 0.08, stack.h, 0.08, "#5b4734");
      for (const y of [0.32, 0.68]) b.box(0, y0 + h + y, z + e * (stack.d / 2 - 0.03), stack.w, 0.13, 0.05, "#6d5638");
    }
    for (const k of [-1, 1]) for (const y of [0.32, 0.68]) b.box(k * (stack.w / 2 - 0.03), y0 + h + y, z, 0.05, 0.13, stack.d, "#6d5638");
  }
}

/** The footbridge over the yard: trestles, a plank deck, boarded screens over the sidings and a flight at each end. */
export function footbridge(b: Builder) {
  const { reach, width: w, clear, thick, steps, tread } = railheadRules.bridge,
    top = clear + thick,
    iron = "#3b403e",
    plank = "#6a563d";
  b.box(0, y0 + clear, 0, reach * 2, thick - 0.04, w, iron);
  for (let x = -reach + 0.12; x < reach; x += 0.25) b.box(x, y0 + top - 0.04, 0, 0.22, 0.04, w, hash(x * 7) > 0.5 ? plank : "#5b4932");
  for (const s of [-1, 1]) {
    for (let i = 0; i < steps; i++) {
      const x = s * (reach + (steps - i - 0.5) * tread),
        h = (top * (i + 1)) / (steps + 1);
      b.box(x, y0, 0, tread, h - 0.05, w, i % 2 ? "#5a4a37" : "#54452f");
      b.box(x, y0 + h - 0.05, 0, tread, 0.05, w, plank);
    }
    for (const e of [-1, 1]) {
      const z = e * (w / 2 - 0.12);
      for (const x of [5, 9.6]) b.box(s * x, y0, z, 0.22, clear, 0.22, iron);
      b.box(s * 7, y0 + top, e * (w / 2 - 0.04), 2.8, 0.95, 0.08, plank);
      for (const x of [5.75, 7, 8.25]) b.box(s * x, y0 + top, e * (w / 2 - 0.09), 0.09, 1, 0.05, "#4a3a28");
    }
    // Cross bracing under the deck's ends.
    for (const lean of [-1, 1]) b.box(s * 9.6, y0 + 0.5, lean * 0.45, 0.05, 2.9, 0.07, iron, 0, lean * 0.34);
  }
}

type Placed = ReturnType<typeof railheadWagonPlacements>[number];
/** What tells a powder van from any other across the yard: a broad pale band with a red bar through it, on all four sides. */
export function powderSigns(b: Builder, { x, z, length }: Pick<Placed, "x" | "z" | "length">) {
  const band = "#d8cfb4",
    bar = "#a3271c";
  for (const s of [-1, 1]) {
    const face = x + s * (wagonWidth / 2 + 0.05);
    for (const e of [-1, 1]) {
      const at = z + e * (length / 2 - 0.95);
      b.box(face, y0 + 1.25, at, 0.03, 1.15, 1.15, band);
      b.box(face + s * 0.02, y0 + 1.66, at, 0.02, 0.34, 1.15, bar);
    }
    const end = z + s * (length / 2 + 0.05);
    b.box(x - 0.35, y0 + 1.25, end, 1.15, 1.15, 0.03, band);
    b.box(x - 0.35, y0 + 1.66, end + s * 0.02, 1.15, 0.34, 0.02, bar);
  }
}
/** What is left of one: its floor burnt black and beaten flat between the rails, low enough to walk over, and bent iron. */
export function powderWreck({ x, z, length }: Pick<Placed, "x" | "z" | "length">): CampMesh {
  const b = new Builder();
  for (const s of [-1, 1]) b.box(x + s * 0.62, y0 + 0.02, z, 0.14, 0.12, length - 0.2, "#1b1917", s * 0.03);
  for (let k = 0; k < 13; k++) {
    const at = z - length / 2 + 0.4 + k * ((length - 0.8) / 12),
      long = 1.1 + hash(k * 5.1) * 1.1;
    b.box(
      x + (hash(k * 3.7) - 0.5) * 0.5,
      y0 + 0.08 + hash(k) * 0.03,
      at,
      long,
      0.05,
      0.28,
      hash(k * 9) > 0.4 ? "#171412" : "#2b211a",
      (hash(k * 2.3) - 0.5) * 0.5,
    );
  }
  // Wheels lying on their sides, and hoops off the roof.
  for (const [i, [dx, dz]] of [
    [-1.25, -2.1],
    [1.3, -0.6],
    [-1.15, 1.4],
    [1.2, 2.4],
  ].entries()) {
    b.frustum([x + dx, y0 + 0.02, z + dz], [0, 1, 0], 0.46, 0.46, 0.1, 12, "#24211e");
    b.frustum([x + dx, y0 + 0.02, z + dz], [0, 1, 0], 0.13, 0.13, 0.16, 6, i % 2 ? "#3a2a20" : "#1b1917");
  }
  return b.mesh;
}

/** The yard's rakes and the trolley, each its own mesh standing where the map has it; the page rolls them along z. */
export function railheadTrains(): { id: string; mesh: CampMesh; chimney?: V3; wagon?: { box: string; mesh: CampMesh; wreck: CampMesh } }[] {
  const placed = railheadWagonPlacements(),
    rakes = [false, true].map((turned) => {
      const b = new Builder(),
        own = new Builder();
      placed.forEach((p, i) => p.turned === turned && wagon(p.type === "van" ? own : b, p, i + 1));
      const van = placed.find((p) => p.turned === turned && p.type === "van")!;
      powderSigns(own, van);
      const engine = placed.find((p) => p.turned === turned && p.type === "engine")!,
        chimney = { x: engine.x, y: y0 + engineSmoke, z: engine.z + (turned ? 1 : -1) * engineChimney };
      return {
        id: turned ? "east" : "west",
        mesh: b.mesh,
        chimney,
        wagon: { box: powderVanBox(turned), mesh: own.mesh, wreck: powderWreck(van) },
      };
    }),
    b = new Builder();
  trolley(b);
  return [...rakes, { id: "trolley", mesh: b.mesh }];
}
