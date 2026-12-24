// The solo motorcycle beside each side's patrol car (Sawmill Valley), as
// merged, vertex-coloured meshes in the car's own hand (src/car-geometry.ts):
// the machine, its front fork with the bars, and one spoked wheel. A V-twin of
// about 1914 with a flat tank under the top tube, a sprung saddle and a pad on
// the rack for the passenger. Local -Z is forward, +X right, y = 0 the ground.
import { CarMeshBuilder, carPalette } from "./car-geometry";
import { rulesOf } from "./car-rules";
import type { TankMeshData } from "./tank-geometry";

type P3 = [number, number, number];
export const motorcycleWheelRadius = 0.34;
const axle = rulesOf({ solo: true }).wheelbase / 2,
  R = motorcycleWheelRadius;
/** The steering head, which the fork turns about, and the grips in the fork's own frame. */
export const motorcycleHead: P3 = [0, 0.86, -0.47];
export const motorcycleGrips: [P3, P3] = [
  [-0.36, 0.16, 0.3],
  [0.36, 0.16, 0.3],
];

/** Everything but the fork and the wheels, in one side's field paint. */
export function motorcycleBodyGeometry(team: "blue" | "red"): TankMeshData {
  const c = carPalette,
    paint = c.paint[team],
    b = new CarMeshBuilder({ mud: c.mud, mudHeight: 0.55 });
  const pipe = (from: P3, to: P3, r = 0.017, hex = c.black) => b.rod(from, to, r, hex, { sides: 7, surface: "steel" });
  const head: P3 = [0, 0.84, -0.46],
    seat: P3 = [0, 0.66, 0.24],
    crank: P3 = [0, 0.24, -0.02];
  // The diamond frame, and the stays to the rear axle.
  pipe(head, [0, 0.74, 0.18]);
  pipe([0, 0.7, -0.43], [0, 0.6, 0.2]);
  pipe([0, 0.68, -0.43], [0, 0.2, -0.26]);
  pipe([0, 0.76, 0.18], [0, 0.22, 0.14]);
  pipe([0, 0.2, -0.26], [0, 0.2, 0.16]);
  for (const s of [-1, 1]) {
    pipe([s * 0.06, 0.62, 0.2], [s * 0.08, R, axle], 0.013);
    pipe([s * 0.05, 0.22, 0.15], [s * 0.08, R, axle], 0.013);
  }
  // The flat tank slung under the top tube, with brass caps and a side's paint.
  b.box(0, 0.745, -0.13, 0.13, 0.15, 0.58, paint);
  b.box(0, 0.745, -0.13, 0.136, 0.03, 0.5, c.brass, { tone: 0.8 });
  for (const z of [-0.3, 0])
    b.lathe(
      [0, 0.82, z],
      [0, 1, 0],
      [
        [0.026, 0],
        [0.026, 0.022],
        [0, 0.022],
      ],
      c.brass,
      { sides: 9 },
    ); // prettier-ignore
  // The V-twin: crankcase and two finned barrels leaning apart, magneto ahead, pipes low on the right.
  b.lathe(
    [-0.09, crank[1] + 0.06, -0.04],
    [1, 0, 0],
    [
      [0, 0],
      [0.13, 0],
      [0.13, 0.18],
      [0, 0.18],
    ],
    c.steel,
    { sides: 14 },
  ); // prettier-ignore
  for (const lean of [-0.42, 0.42]) {
    const up: P3 = [0, Math.cos(lean), Math.sin(lean)],
      from: P3 = [0, 0.37, -0.04 + Math.sin(lean) * 0.12];
    const fins: [number, number][] = [[0, 0]];
    for (let k = 0; k < 7; k++)
      fins.push([0.078, k * 0.03], [0.078, k * 0.03 + 0.012], [0.055, k * 0.03 + 0.014], [0.055, k * 0.03 + 0.028]);
    b.lathe(from, up, [...fins, [0.06, 0.24], [0, 0.25]], c.gunmetal, { sides: 12 });
    const port: P3 = [0.06, from[1] + up[1] * 0.17, from[2] + up[2] * 0.17];
    pipe(port, [0.12, port[1] - 0.05, port[2]], 0.02, c.brass);
    pipe([0.12, port[1] - 0.05, port[2]], [0.13, 0.19, 0.1], 0.02, "#5a4632");
  }
  pipe([0.13, 0.19, 0.1], [0.14, 0.24, 0.95], 0.024, "#5a4632");
  b.lathe(
    [0.14, 0.215, 0.35],
    [0, 0.06, 1],
    [
      [0, 0],
      [0.045, 0.02],
      [0.045, 0.3],
      [0, 0.32],
    ],
    c.gunmetal,
    { sides: 10 },
  ); // prettier-ignore
  b.box(0, 0.33, -0.24, 0.1, 0.12, 0.1, c.gunmetal);
  // The belt to the rear wheel, on the left.
  b.beam(-0.11, [0, 0.38], [axle, R + 0.13], 0.03, 0.012, c.leather);
  b.beam(-0.11, [0, 0.21], [axle, R - 0.13], 0.03, 0.012, c.leather);
  // Mudguard over the rear wheel, the rack on it with the passenger's pad, and a tool roll.
  const arc: [number, number][] = [];
  for (let k = 0; k <= 9; k++) {
    const t = -0.5 + (k / 9) * 2.3;
    arc.push([axle + Math.sin(t) * (R + 0.055), R + Math.cos(t) * (R + 0.055)]);
  }
  b.sweep(
    0,
    arc,
    [
      [-0.075, -0.02],
      [-0.06, 0],
      [0.06, 0],
      [0.075, -0.02],
    ],
    paint,
  ); // prettier-ignore
  for (const s of [-1, 1]) {
    pipe([s * 0.12, 0.77, 0.42], [s * 0.12, 0.77, 0.98], 0.011);
    pipe([s * 0.12, 0.77, 0.94], [s * 0.08, R, axle], 0.011);
    // Footboards for the driver, pegs for the passenger.
    b.box(s * 0.2, 0.22, -0.16, 0.13, 0.018, 0.32, c.timber);
    pipe([s * 0.08, R - 0.02, axle - 0.12], [s * 0.22, R - 0.02, axle - 0.12], 0.014);
  }
  b.box(0, 0.815, 0.68, 0.24, 0.07, 0.34, c.leather);
  b.box(0, 0.8, 0.93, 0.3, 0.1, 0.12, c.canvas);
  // The sprung saddle.
  b.loft(
    [
      {
        z: 0.02,
        pts: [
          [-0.04, 0.8],
          [-0.03, 0.835],
          [0.03, 0.835],
          [0.04, 0.8],
        ],
      }, // prettier-ignore
      {
        z: 0.16,
        pts: [
          [-0.08, 0.8],
          [-0.06, 0.84],
          [0.06, 0.84],
          [0.08, 0.8],
        ],
      }, // prettier-ignore
      {
        z: 0.36,
        pts: [
          [-0.16, 0.8],
          [-0.12, 0.86],
          [0.12, 0.86],
          [0.16, 0.8],
        ],
      }, // prettier-ignore
      {
        z: 0.4,
        pts: [
          [-0.12, 0.8],
          [-0.09, 0.85],
          [0.09, 0.85],
          [0.12, 0.8],
        ],
      }, // prettier-ignore
    ],
    0.8,
    c.leather,
    { surface: "leather" },
  );
  for (const s of [-1, 1]) b.rod([s * 0.09, seat[1] + 0.02, 0.32], [s * 0.1, 0.81, 0.32], 0.022, c.steel, { sides: 8 });
  return b.data;
}

/** The front fork, bars, lamp and mudguard, about the steering head. */
export function motorcycleForkGeometry(team: "blue" | "red"): TankMeshData {
  const c = carPalette,
    b = new CarMeshBuilder({ mud: c.mud, mudHeight: -0.4 });
  const [, hy, hz] = motorcycleHead,
    hub: P3 = [0, R - hy, -axle - hz];
  const pipe = (from: P3, to: P3, r = 0.014, hex = c.black) => b.rod(from, to, r, hex, { sides: 7, surface: "steel" });
  pipe([0, -0.16, -0.05], [0, 0.12, 0.03], 0.022);
  for (const s of [-1, 1]) {
    pipe([s * 0.075, -0.02, -0.02], [s * 0.075, hub[1], hub[2]]);
    pipe([s * 0.075, -0.12, -0.06], [s * 0.075, hub[1] + 0.03, hub[2] - 0.05], 0.01);
    pipe([0, -0.02, -0.02], [s * 0.075, -0.02, -0.02]);
    // Bars swept back to the driver's hands.
    pipe([0, 0.12, 0.02], [s * 0.26, 0.17, 0.02], 0.013, c.brass);
    pipe([s * 0.26, 0.17, 0.02], [s * 0.34, 0.165, 0.16], 0.013, c.brass);
    pipe([s * 0.34, 0.165, 0.16], [s * 0.37, 0.16, 0.4], 0.019, c.rubber);
  }
  // The coil between the links, the acetylene lamp and its lens.
  b.lathe(
    [0, -0.06, -0.09],
    [0, 1, 0.2],
    [
      [0.03, 0],
      [0.04, 0.03],
      [0.03, 0.06],
      [0.04, 0.09],
      [0.03, 0.12],
    ],
    c.steel,
    { sides: 9 },
  ); // prettier-ignore
  b.lathe(
    [0, 0.06, -0.1],
    [0, 0, -1],
    [
      [0, 0],
      [0.05, 0.01],
      [0.075, 0.1],
      [0.07, 0.115],
      [0, 0.115, c.lens],
    ],
    c.brass,
    { sides: 12 },
  ); // prettier-ignore
  b.lathe(
    [0, 0.06, -0.216],
    [0, 0, -1],
    [
      [0, 0.002],
      [0.062, 0.002],
    ],
    c.lens,
    { sides: 12 },
  ); // prettier-ignore
  const arc: [number, number][] = [];
  for (let k = 0; k <= 8; k++) {
    const t = -0.75 + (k / 8) * 1.9;
    arc.push([hub[2] + Math.sin(t) * (R + 0.05), hub[1] + Math.cos(t) * (R + 0.05)]);
  }
  b.sweep(
    0,
    arc,
    [
      [-0.065, -0.02],
      [-0.05, 0],
      [0.05, 0],
      [0.065, -0.02],
    ],
    c.paint[team],
  ); // prettier-ignore
  return b.data;
}

/** A wire wheel about its hub, spinning on x. */
export function motorcycleWheelGeometry(): TankMeshData {
  const c = carPalette,
    b = new CarMeshBuilder({
      mud: c.mud,
      mudHeight: 1,
      grime: (p) => Math.max(0, Math.min(1, (Math.hypot(p[1], p[2]) - 0.2) / 0.14)) * 0.5,
    });
  b.ring([0, 0, 0], [1, 0, 0], R - 0.032, 0.032, c.rubber, { sides: 26, surface: "leather" });
  b.ring([0, 0, 0], [1, 0, 0], R - 0.068, 0.014, c.steel, { sides: 26, segments: 5 });
  b.lathe(
    [-0.05, 0, 0],
    [1, 0, 0],
    [
      [0, 0],
      [0.028, 0],
      [0.028, 0.1],
      [0, 0.1],
    ],
    c.gunmetal,
    { sides: 9 },
  ); // prettier-ignore
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * Math.PI * 2,
      h = a + (k % 2 ? 0.5 : -0.5),
      x = k % 4 < 2 ? 0.045 : -0.045;
    b.rod([x, Math.cos(h) * 0.026, Math.sin(h) * 0.026], [0, Math.cos(a) * (R - 0.075), Math.sin(a) * (R - 0.075)], 0.0035, c.steel, {
      sides: 3,
    });
  }
  return b.data;
}
