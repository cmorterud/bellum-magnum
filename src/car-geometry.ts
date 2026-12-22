// The patrol car (a Model T light patrol car) as merged, vertex-coloured
// meshes, drawn by src/sidecar-render.ts with the shared model material: one
// body (chassis, brass radiator, louvred bonnet, cowl, tufted seat, slatted
// bed and its stores, crowned mudguards and running boards, lamps, horn,
// pedestal foot), one wooden artillery wheel per side of the car (shared by
// every car; it spins on its hub), the steering wheel (turns with the front
// wheels) and the pedestal Lewis gun. Round parts are lathed with smooth
// normals; the rest are boxes and lofts. Local -Z is forward, +X right,
// +Y up, y = 0 the ground under the wheels.
import { modelUV, type ModelSurface } from "./model-surfaces";
import { hexRgb, TankMeshBuilder, type TankMeshData } from "./tank-geometry";
import { gunPivot, sidecarRules } from "./sidecar";

type P3 = [number, number, number];
type XY = [number, number];
// A lathe profile point: radius, distance along the axis, and the colour of
// the band from this point to the next (else the lathe's colour).
type Ring = [number, number, string?];

export const carWheelRadius = 0.4;

export const carPalette = {
  // Field paint per side, and the black of the chassis, guards and boards.
  paint: { blue: "#575a3e", red: "#5e5c4b" } as Record<"blue" | "red", string>,
  black: "#3d3329",
  brass: "#b48a42",
  steel: "#3b3c39",
  gunmetal: "#2b2c2a",
  dark: "#141311",
  leather: "#5a3723",
  timber: "#80603d",
  canvas: "#7d7459",
  rubber: "#2e2c29",
  lens: "#efe6c4",
  mud: "#5b4c38",
};

const add = (a: P3, b: P3): P3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: P3, k: number): P3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: P3): P3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

export class CarMeshBuilder extends TankMeshBuilder {
  // A flat quad wound so its face looks along `out`.
  face(a: P3, b: P3, c: P3, d: P3, hex: string, out: P3, surface: ModelSurface = "metal", tone = 1) {
    const n = cross(sub(c, a), sub(d, b));
    if (dot(n, out) < 0) this.quad(d, c, b, a, hex, surface, tone);
    else this.quad(a, b, c, d, hex, surface, tone);
  }
  // A triangle, the same way.
  tri(a: P3, b: P3, c: P3, hex: string, out: P3, surface: ModelSurface = "metal", tone = 1) {
    this.face(a, a, b, c, hex, out, surface, tone);
  }
  // A quad with a normal at each corner, for round surfaces.
  smoothQuad(p: P3[], n: P3[], hex: string, surface: ModelSurface, tone: number) {
    const facing = cross(sub(p[2], p[0]), sub(p[3], p[1]));
    const avg = add(add(n[0], n[1]), add(n[2], n[3]));
    if (dot(facing, avg) < 0) {
      p = [p[3], p[2], p[1], p[0]];
      n = [n[3], n[2], n[1], n[0]];
    }
    const rgb = hexRgb(hex),
      uv = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ];
    const du = Math.min(1, Math.hypot(...sub(p[1], p[0]))),
      dv = Math.min(1, Math.hypot(...sub(p[3], p[0])));
    for (let i = 0; i < 4; i++) {
      this.data.positions.push(...p[i]);
      this.data.normals.push(...n[i]);
      const [u, v] = modelUV((uv[i][0] * du) % 1.0001, (uv[i][1] * dv) % 1.0001, surface);
      this.data.uvs.push(u, v);
      const [r, g, b] = this.colour(rgb, p[i][1], n[i][1], tone, p[i]);
      this.data.colors.push(r, g, b, 1);
    }
    const k = this.n;
    this.data.indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
    this.n += 4;
  }

  // A surface of revolution about `axis` through `origin`: the profile runs
  // from the axis at the start, out, along and back to the axis (or round a
  // closed loop), so its faces look away from the material.
  lathe(
    origin: P3,
    axis: P3,
    profile: Ring[],
    hex: string,
    o: { sides?: number; surface?: ModelSurface; tone?: number; turn?: number } = {},
  ) {
    const a = norm(axis),
      helper: P3 = Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = norm(cross(a, helper)),
      v = cross(a, u);
    const sides = o.sides ?? 16,
      surface = o.surface ?? "steel",
      tone = o.tone ?? 1,
      turn = o.turn ?? 0;
    const radial = (t: number): P3 => add(mul(u, Math.cos(t)), mul(v, Math.sin(t)));
    const at = (t: number, r: number, along: number) => add(origin, add(mul(a, along), mul(radial(t), r)));
    for (let i = 0; i + 1 < profile.length; i++) {
      const [r0, l0, c0] = profile[i],
        [r1, l1] = profile[i + 1];
      if (r0 === 0 && r1 === 0) continue;
      // The profile's outward normal: the tangent turned a right angle.
      const dr = r1 - r0,
        dl = l1 - l0,
        len = Math.hypot(dr, dl) || 1,
        nr = dl / len,
        nl = -dr / len;
      const colour = c0 ?? hex;
      for (let s = 0; s < sides; s++) {
        const t0 = turn + (s / sides) * Math.PI * 2,
          t1 = turn + ((s + 1) / sides) * Math.PI * 2;
        const n0 = add(mul(radial(t0), nr), mul(a, nl)),
          n1 = add(mul(radial(t1), nr), mul(a, nl));
        this.smoothQuad([at(t0, r0, l0), at(t1, r0, l0), at(t1, r1, l1), at(t0, r1, l1)], [n0, n1, n1, n0], colour, surface, tone);
      }
    }
  }
  // A round rod from one point to another.
  rod(from: P3, to: P3, radius: number, hex: string, o: { sides?: number; surface?: ModelSurface; tone?: number } = {}) {
    const length = Math.hypot(...sub(to, from));
    this.lathe(
      from,
      sub(to, from),
      [
        [0, 0],
        [radius, 0],
        [radius, length],
        [0, length],
      ],
      hex,
      { sides: o.sides ?? 8, surface: o.surface, tone: o.tone },
    );
  }
  // A ring (a torus) of tube radius `tube` about `axis`.
  ring(
    origin: P3,
    axis: P3,
    radius: number,
    tube: number,
    hex: string,
    o: { sides?: number; segments?: number; surface?: ModelSurface; tone?: number } = {},
  ) {
    const seg = o.segments ?? 8,
      profile: Ring[] = [];
    for (let i = 0; i <= seg; i++) {
      const t = (i / seg) * Math.PI * 2;
      profile.push([radius + Math.cos(t) * tube, Math.sin(t) * tube]);
    }
    this.lathe(origin, axis, profile, hex, { sides: o.sides ?? 20, surface: o.surface, tone: o.tone });
  }
  // A ball.
  ball(at: P3, radius: number, hex: string, o: { sides?: number; surface?: ModelSurface; tone?: number; squash?: number } = {}) {
    const profile: Ring[] = [],
      h = radius * (o.squash ?? 1);
    for (let i = 0; i <= 6; i++) {
      const t = -Math.PI / 2 + (i / 6) * Math.PI;
      profile.push([Math.cos(t) * radius, Math.sin(t) * h + h]);
    }
    profile[0][0] = 0;
    profile[6][0] = 0;
    this.lathe(add(at, [0, -h, 0]), [0, 1, 0], profile, hex, { sides: o.sides ?? 10, surface: o.surface, tone: o.tone });
  }
  // Cross-sections in x/y stacked along z, joined panel to panel; faces look
  // away from the line (0, cy) through them.
  loft(sections: { z: number; pts: XY[] }[], cy: number, hex: string, o: { surface?: ModelSurface; tone?: number } = {}) {
    for (let s = 0; s + 1 < sections.length; s++) {
      const A = sections[s],
        B = sections[s + 1];
      for (let i = 0; i + 1 < A.pts.length; i++) {
        const a: P3 = [A.pts[i][0], A.pts[i][1], A.z],
          b: P3 = [A.pts[i + 1][0], A.pts[i + 1][1], A.z];
        const c: P3 = [B.pts[i + 1][0], B.pts[i + 1][1], B.z],
          d: P3 = [B.pts[i][0], B.pts[i][1], B.z];
        const mid = mul(add(add(a, b), add(c, d)), 0.25);
        this.face(a, b, c, d, hex, [mid[0], mid[1] - cy, 0], o.surface ?? "metal", o.tone ?? 1);
      }
    }
  }
  // A convex outline in x/y extruded from z0 to z1.
  prism(outline: XY[], z0: number, z1: number, hex: string, o: { surface?: ModelSurface; tone?: number } = {}) {
    const n = outline.length,
      cx = outline.reduce((s, p) => s + p[0], 0) / n,
      cy = outline.reduce((s, p) => s + p[1], 0) / n;
    const s = o.surface ?? "metal",
      tone = o.tone ?? 1;
    for (let i = 0; i < n; i++) {
      const p = outline[i],
        q = outline[(i + 1) % n];
      this.face(
        [p[0], p[1], z0],
        [q[0], q[1], z0],
        [q[0], q[1], z1],
        [p[0], p[1], z1],
        hex,
        [(p[0] + q[0]) / 2 - cx, (p[1] + q[1]) / 2 - cy, 0],
        s,
        tone,
      );
    }
    for (let i = 1; i + 1 < n; i++) {
      const p = outline[0],
        q = outline[i],
        r = outline[i + 1];
      this.tri([p[0], p[1], z0], [q[0], q[1], z0], [r[0], r[1], z0], hex, [0, 0, Math.sign(z0 - z1)], s, tone * 0.95);
      this.tri([p[0], p[1], z1], [q[0], q[1], z1], [r[0], r[1], z1], hex, [0, 0, Math.sign(z1 - z0)], s, tone * 0.95);
    }
  }
  // A thin shell swept along a path in the side (z, y) plane at x: each
  // section point is [across in x, out from the path]. Both faces drawn.
  sweep(x: number, path: XY[], section: XY[], hex: string, o: { surface?: ModelSurface; tone?: number } = {}) {
    const frames = path.map((p, i) => {
      const a = path[Math.max(0, i - 1)],
        b = path[Math.min(path.length - 1, i + 1)];
      const dz = b[0] - a[0],
        dy = b[1] - a[1],
        l = Math.hypot(dz, dy) || 1;
      // The path's normal, up and out (the path runs front to back).
      return section.map(([dx, dn]): P3 => [x + dx, p[1] + (dz / l) * dn, p[0] - (dy / l) * dn]);
    });
    for (let i = 0; i + 1 < frames.length; i++)
      for (let j = 0; j + 1 < section.length; j++) {
        const a = frames[i][j],
          b = frames[i][j + 1],
          c = frames[i + 1][j + 1],
          d = frames[i + 1][j];
        const n = cross(sub(c, a), sub(d, b));
        this.face(a, b, c, d, hex, n, o.surface ?? "metal", o.tone ?? 1);
        this.face(a, b, c, d, hex, mul(n, -1), o.surface ?? "metal", (o.tone ?? 1) * 0.6);
      }
  }
}

// A leaf spring across the car: leaves stacked under the top one, each
// bowed down to its ends.
function transverseSpring(b: CarMeshBuilder, y: number, z: number, half: number) {
  for (let i = 0; i < 5; i++) {
    const l = half - i * 0.085,
      top = y - i * 0.016,
      drop = 0.13 * (l / half) ** 2;
    if (l <= 0.05) break;
    for (const side of [-1, 1]) {
      b.box((side * l) / 2, top - drop / 2, z, l, 0.014, 0.06, carPalette.black, { rz: Math.atan2(-drop * side, l), tone: 0.9 });
    }
  }
}

/** The car's body, in one side's field paint. */
export function carBodyGeometry(team: "blue" | "red"): TankMeshData {
  const c = carPalette,
    paint = c.paint[team];
  const b = new CarMeshBuilder({ mud: c.mud, mudHeight: 0.85 });
  const r = sidecarRules,
    axle = r.wheelbase / 2,
    wheelX = r.track;
  // ---- Chassis and running gear (the parts that do not turn) ----
  for (const x of [-0.4, 0.4]) {
    b.box(x, 0.57, 0.12, 0.06, 0.11, 3.4, c.black);
    b.box(x - Math.sign(x) * 0.025, 0.52, 0.12, 0.05, 0.015, 3.4, c.black, { tone: 0.8 });
  }
  for (const z of [-1.45, -0.62, 0.52, 1.74]) b.box(0, 0.57, z, 0.86, 0.07, 0.06, c.black, { tone: 0.85 });
  // Front axle beam and its spring; the wishbone back to the engine.
  b.box(0, 0.43, -axle, 1.28, 0.06, 0.045, c.black);
  b.box(0, 0.43, -axle, 1.28, 0.02, 0.07, c.black, { tone: 0.8 });
  transverseSpring(b, 0.64, -axle, 0.56);
  for (const x of [-0.56, 0.56]) b.rod([x, 0.62, -axle], [x, 0.45, -axle], 0.018, c.steel);
  for (const x of [-0.6, 0.6]) b.rod([x, 0.42, -axle], [0, 0.42, -0.3], 0.018, c.black);
  // Engine, crankcase and gearbox under the bonnet.
  b.box(0, 0.62, -1.0, 0.36, 0.32, 0.7, "#2d2d2a", { surface: "steel" });
  b.box(0, 0.44, -0.95, 0.32, 0.12, 0.85, "#262522", { surface: "steel" });
  b.box(0, 0.47, -0.45, 0.3, 0.2, 0.36, "#262522", { surface: "steel" });
  b.rod([0, 0.42, -0.3], [0, 0.41, axle - 0.1], 0.045, c.black, { sides: 10 });
  // Rear axle: the differential, tapered tubes out to the hubs, the spring over it.
  b.lathe(
    [0, 0.4, axle],
    [1, 0, 0],
    [
      [0, -0.13],
      [0.09, -0.12],
      [0.14, -0.06],
      [0.15, 0],
      [0.14, 0.06],
      [0.09, 0.12],
      [0, 0.13],
    ],
    c.black,
    { sides: 14 },
  );
  for (const s of [-1, 1])
    b.lathe(
      [s * 0.12, 0.4, axle],
      [s, 0, 0],
      [
        [0, 0],
        [0.065, 0],
        [0.035, 0.5],
        [0, 0.5],
      ],
      c.black,
      { sides: 10 },
    );
  transverseSpring(b, 0.64, axle, 0.56);
  for (const x of [-0.56, 0.56]) b.rod([x, 0.62, axle], [x, 0.44, axle], 0.018, c.steel);
  // Exhaust: down pipe, silencer under the right side, tail pipe out the back.
  b.rod([0.2, 0.68, -0.95], [0.3, 0.42, -0.55], 0.024, "#3b2f27");
  b.rod([0.3, 0.42, -0.55], [0.3, 0.38, 0.05], 0.024, "#3b2f27");
  b.lathe(
    [0.3, 0.38, 0.05],
    [0, 0, 1],
    [
      [0, 0],
      [0.075, 0.02],
      [0.08, 0.1],
      [0.08, 0.6],
      [0.075, 0.68],
      [0, 0.7],
    ],
    "#3a302a",
    { sides: 12 },
  );
  b.rod([0.3, 0.38, 0.75], [0.3, 0.36, r.back + 0.08], 0.022, "#2e2622");

  // ---- Radiator, crank and bonnet ----
  const rz0 = -1.52,
    rz1 = -1.41;
  const shell: XY[] = [
    [-0.3, 0.6],
    [0.3, 0.6],
    [0.31, 1.1],
    [0.29, 1.17],
    [0.23, 1.215],
    [0.12, 1.24],
    [0, 1.25],
    [-0.12, 1.24],
    [-0.23, 1.215],
    [-0.29, 1.17],
    [-0.31, 1.1],
  ];
  b.prism(shell, rz0, rz1, c.brass, { surface: "metal", tone: 1.05 });
  // The honeycomb core behind a brass grid.
  const core: XY[] = shell.map(([x, y]) => [x * 0.82, 0.6 + (y - 0.6) * 0.84 + 0.035]);
  for (let i = 1; i + 1 < core.length; i++)
    b.tri(
      [core[0][0], core[0][1], rz0 - 0.004],
      [core[i][0], core[i][1], rz0 - 0.004],
      [core[i + 1][0], core[i + 1][1], rz0 - 0.004],
      "#2b2318",
      [0, 0, -1],
      "solid",
    );
  for (let x = -0.22; x <= 0.221; x += 0.044) b.box(x, 0.88, rz0 - 0.008, 0.007, 0.46, 0.006, "#7a6232", { tone: 1 });
  for (let y = 0.69; y <= 1.1; y += 0.058) b.box(0, y, rz0 - 0.008, 0.46, 0.006, 0.006, "#7a6232", { tone: 1 });
  b.rod([0, 1.24, -1.47], [0, 1.31, -1.47], 0.035, c.brass, { sides: 10, surface: "metal" });
  b.lathe(
    [0, 1.31, -1.47],
    [0, 1, 0],
    [
      [0, 0],
      [0.05, 0],
      [0.05, 0.02],
      [0.035, 0.035],
      [0, 0.04],
    ],
    c.brass,
    { sides: 12, surface: "metal" },
  );
  b.box(0, 0.56, -1.47, 0.62, 0.08, 0.09, c.black);
  // Starting handle.
  b.rod([0, 0.5, -1.5], [0, 0.5, -1.66], 0.016, c.steel);
  b.box(0, 0.43, -1.665, 0.03, 0.16, 0.03, c.steel);
  b.rod([0, 0.36, -1.665], [0.09, 0.36, -1.665], 0.016, c.black);
  // The bonnet: hinged along the top, louvred low on each side.
  const hood: XY[] = [
    [-0.3, 0.68],
    [-0.3, 1.07],
    [-0.27, 1.12],
    [-0.14, 1.165],
    [0, 1.18],
    [0.14, 1.165],
    [0.27, 1.12],
    [0.3, 1.07],
    [0.3, 0.68],
  ];
  b.loft(
    [
      { z: rz1, pts: hood },
      { z: -0.66, pts: hood },
    ],
    0.85,
    paint,
  );
  b.rod([0, 1.184, rz1], [0, 1.184, -0.66], 0.012, c.black, { sides: 6 });
  for (const s of [-1, 1]) {
    b.rod([s * 0.3, 1.07, rz1], [s * 0.3, 1.07, -0.66], 0.01, c.black, { sides: 6 });
    b.box(s * 0.3, 0.675, -1.03, 0.02, 0.025, 0.75, c.black);
    for (let z = -1.3; z <= -0.79; z += 0.04) {
      b.box(s * 0.303, 0.86, z + 0.011, 0.004, 0.17, 0.012, c.dark, { tone: 1 });
      b.box(s * 0.308, 0.86, z, 0.014, 0.19, 0.016, paint, { tone: 0.82 });
    }
    for (const z of [-1.25, -0.78]) b.box(s * 0.31, 0.72, z, 0.02, 0.06, 0.03, c.steel);
    // A painted vehicle number panel.
    b.box(s * 0.302, 1.0, -1.02, 0.006, 0.075, 0.3, "#cfc8b2", { tone: 1, surface: "solid" });
    for (let i = 0; i < 4; i++) b.box(s * 0.305, 1.0, -1.12 + i * 0.065, 0.004, 0.045, 0.012, c.dark, { tone: 1, surface: "solid" });
  }

  // ---- Cowl, dash and body tub ----
  const body: XY[] = [
    [-0.62, 0.6],
    [-0.62, 1.03],
    [-0.56, 1.1],
    [-0.3, 1.15],
    [0, 1.165],
    [0.3, 1.15],
    [0.56, 1.1],
    [0.62, 1.03],
    [0.62, 0.6],
  ];
  b.loft(
    [
      { z: -0.66, pts: hood },
      { z: -0.44, pts: body },
    ],
    0.85,
    paint,
  );
  b.loft(
    [
      { z: -0.44, pts: body },
      { z: -0.38, pts: body },
    ],
    0.85,
    paint,
  );
  // The dash board facing the driver.
  for (let i = 1; i + 1 < body.length; i++)
    b.tri(
      [body[0][0], body[0][1], -0.38],
      [body[i][0], body[i][1], -0.38],
      [body[i + 1][0], body[i + 1][1], -0.38],
      "#3b2a1c",
      [0, 0, 1],
      "walnut",
    );
  for (const x of [-0.05, 0.12])
    b.lathe(
      [x, 1.0, -0.38],
      [0, 0, 1],
      [
        [0, 0],
        [0.035, 0],
        [0.035, 0.012],
        [0, 0.014],
      ],
      c.brass,
      { sides: 10, surface: "metal" },
    );
  // Tub sides with a rolled, leather-bound top edge and door seams.
  for (const s of [-1, 1]) {
    const x = s * 0.615;
    b.box(x, 0.815, 0.06, 0.03, 0.43, 0.88, paint);
    b.rod([x, 1.03, -0.38], [x, 1.03, 0.5], 0.024, c.black, { sides: 8, surface: "leather" });
    for (const z of [-0.3, 0.3]) b.box(x + s * 0.016, 0.81, z, 0.004, 0.36, 0.008, c.dark, { tone: 1 });
    b.box(x + s * 0.016, 0.64, 0, 0.004, 0.008, 0.6, c.dark, { tone: 1 });
    b.box(x + s * 0.02, 0.95, 0.24, 0.014, 0.016, 0.06, c.brass, { surface: "metal" });
    // Seat-back wing sweeping up to the back.
    b.slab(
      x - 0.02,
      x + 0.02,
      [
        [0.2, 1.02],
        [0.36, 1.22],
        [0.5, 1.27],
        [0.5, 1.02],
      ],
      paint,
    );
  }
  b.box(0, 0.92, 0.49, 1.27, 0.66, 0.04, paint);
  // Floor, toe board, pedals and the hand brake.
  b.box(0, 0.6, -0.02, 1.2, 0.03, 0.82, c.timber, { surface: "walnut" });
  b.box(0, 0.7, -0.34, 1.16, 0.03, 0.2, c.timber, { surface: "walnut", rx: -0.9 });
  for (const x of [-0.47, -0.37, -0.27]) {
    b.box(x, 0.74, -0.33, 0.012, 0.16, 0.02, c.steel, { rx: -0.4 });
    b.box(x, 0.8, -0.36, 0.06, 0.012, 0.07, c.black, { surface: "leather" });
  }
  b.box(-0.54, 0.86, -0.06, 0.022, 0.42, 0.028, c.black, { rx: -0.3 });
  b.ball([-0.54, 1.05, -0.12], 0.026, c.black);
  // The steering column; the wheel itself turns (carSteeringWheelGeometry).
  b.rod([-0.36, 0.62, -0.62], [-0.36, 1.15, -0.3], 0.022, c.black);
  for (const x of [-0.46, -0.26]) b.box(x, 1.11, -0.33, 0.1, 0.012, 0.02, c.steel, { ry: x < -0.36 ? -0.3 : 0.3 });
  // Tufted leather seat: rolled pleats on the cushion and up the back.
  b.box(0, 0.61, 0.15, 1.18, 0.1, 0.5, c.leather, { surface: "leather" });
  for (let i = 0; i < 10; i++) {
    const x = -0.53 + i * 0.118;
    b.rod([x, 0.69, -0.08], [x, 0.69, 0.4], 0.05, c.leather, { sides: 8, surface: "leather", tone: 0.96 + (i % 2) * 0.05 });
    b.rod([x, 0.75, 0.39], [x, 1.2, 0.43], 0.05, c.leather, { sides: 8, surface: "leather", tone: 0.96 + (i % 2) * 0.05 });
  }
  b.rod([-0.6, 0.68, -0.1], [0.6, 0.68, -0.1], 0.052, c.leather, { sides: 8, surface: "leather", tone: 0.9 });
  b.rod([-0.62, 1.25, 0.47], [0.62, 1.25, 0.47], 0.045, c.leather, { sides: 8, surface: "leather", tone: 0.9 });

  // ---- Mudguards, running boards, lamps and horn ----
  const arc = (zc: number, from: number, to: number, radius: number, steps: number): XY[] =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const t = from + ((to - from) * i) / steps;
      return [zc - Math.cos(t) * radius, carWheelRadius + Math.sin(t) * radius];
    });
  const crown: XY[] = [
    [-0.13, -0.06],
    [-0.125, -0.01],
    [-0.08, 0.018],
    [0, 0.026],
    [0.08, 0.018],
    [0.125, -0.01],
    [0.13, -0.06],
  ];
  const boardFront = -0.6,
    boardBack = 0.74,
    boardY = 0.49;
  for (const s of [-1, 1]) {
    const x = s * (wheelX + 0.01);
    const front = arc(-axle, 0.35, 2.6, 0.5, 12);
    front.push([-0.66, 0.56], [boardFront, boardY + 0.02]);
    b.sweep(x, front, crown, c.black, { surface: "solid" });
    const rear = [[boardBack, boardY + 0.02], ...arc(axle, 0.55, 2.85, 0.5, 12)] as XY[];
    b.sweep(x, rear, crown, c.black, { surface: "solid" });
    // The board: rubber matting, a steel edge, an apron to the body.
    const bx = s * 0.73,
      mid = (boardFront + boardBack) / 2,
      len = boardBack - boardFront;
    b.box(bx, boardY, mid, 0.26, 0.03, len, c.black, { surface: "solid" });
    for (let k = -2; k <= 2; k++)
      b.box(bx + k * 0.045, boardY + 0.017, mid, 0.012, 0.006, len - 0.08, "#1a1917", { tone: 1, surface: "leather" });
    b.box(s * 0.86, boardY, mid, 0.012, 0.04, len, c.steel, { surface: "steel" });
    b.box(s * 0.6, 0.55, mid, 0.02, 0.1, len, c.black);
    for (const z of [boardFront + 0.1, boardBack - 0.1]) b.rod([s * 0.42, 0.55, z], [s * 0.8, boardY - 0.01, z], 0.014, c.black);
    // Head lamp on its fork, brass, with a lens.
    const lx = s * 0.47,
      ly = 0.98,
      lz = -1.46;
    b.lathe(
      [lx, ly, lz + 0.12],
      [0, 0, -1],
      [
        [0, 0],
        [0.06, 0.01],
        [0.1, 0.05],
        [0.112, 0.11],
        [0.122, 0.13, c.brass],
        [0.122, 0.16, c.brass],
        [0.105, 0.165, c.lens],
        [0.06, 0.178, c.lens],
        [0, 0.182],
      ],
      c.brass,
      { sides: 16, surface: "metal" },
    );
    b.rod([lx, ly - 0.11, lz + 0.05], [s * 0.4, 0.6, -1.44], 0.016, c.black);
    b.rod([lx - s * 0.09, ly, lz + 0.05], [s * 0.31, 0.9, lz + 0.05], 0.012, c.black);
    // Side oil lamp on the cowl.
    const ox = s * 0.66,
      oy = 1.05,
      oz = -0.5;
    b.box(ox, oy, oz, 0.09, 0.13, 0.09, c.black);
    b.box(ox, oy + 0.005, oz - 0.047, 0.06, 0.07, 0.006, c.lens, { tone: 1, surface: "solid" });
    b.lathe(
      [ox, oy + 0.065, oz],
      [0, 1, 0],
      [
        [0, 0],
        [0.05, 0],
        [0.025, 0.05],
        [0.015, 0.07, c.brass],
        [0.015, 0.09],
        [0, 0.09],
      ],
      c.brass,
      { sides: 8, surface: "metal" },
    );
  }
  // Bulb horn on the driver's side: a brass trumpet and its rubber bulb.
  b.lathe(
    [-0.7, 1.0, -0.5],
    [0, 0, -1],
    [
      [0, 0],
      [0.016, 0],
      [0.016, 0.34],
      [0.028, 0.44],
      [0.06, 0.52],
      [0.055, 0.525, c.dark],
      [0, 0.525],
    ],
    c.brass,
    { sides: 12, surface: "metal" },
  );
  b.ball([-0.7, 1.0, -0.43], 0.045, "#3d1c14", { squash: 1.2, surface: "leather" });
  b.box(-0.66, 1.0, -0.62, 0.07, 0.02, 0.02, c.black);
  // Tool box on the left board, a petrol tin strapped on the right.
  b.box(-0.74, 0.61, -0.28, 0.22, 0.2, 0.42, c.black);
  b.box(-0.74, 0.715, -0.28, 0.23, 0.015, 0.43, paint, { tone: 0.9 });
  b.box(-0.852, 0.66, -0.28, 0.008, 0.04, 0.03, c.brass);
  b.box(0.75, 0.68, -0.32, 0.14, 0.34, 0.24, "#4c513f");
  b.rod([0.75, 0.85, -0.38], [0.75, 0.89, -0.38], 0.022, c.brass, { sides: 8, surface: "metal" });
  b.box(0.75, 0.88, -0.28, 0.025, 0.03, 0.1, c.black);
  b.box(0.75, 0.68, -0.32, 0.15, 0.025, 0.25, c.black, { surface: "leather" });

  // ---- The bed: plank floor, stake sides, tailboard and stores ----
  const bedFront = 0.52,
    bedBack = r.back - 0.02,
    mid = (bedFront + bedBack) / 2,
    len = bedBack - bedFront;
  b.box(0, 0.7, mid, 1.3, 0.05, len, c.timber, { surface: "walnut" });
  for (const x of [-0.43, -0.215, 0, 0.215, 0.43]) b.box(x, 0.7255, mid, 0.008, 0.002, len, c.dark, { tone: 1, surface: "solid" });
  for (const s of [-1, 1]) {
    const x = s * 0.65;
    b.box(x, 0.84, mid, 0.04, 0.1, len, c.timber, { surface: "walnut" });
    b.box(x, 1.0, mid, 0.04, 0.08, len, c.timber, { surface: "walnut", tone: 0.95 });
    for (const z of [0.56, 0.95, 1.35, bedBack - 0.03]) {
      b.box(x + s * 0.03, 0.9, z, 0.04, 0.38, 0.05, c.timber, { surface: "walnut", tone: 0.85 });
      b.box(x + s * 0.035, 0.72, z, 0.055, 0.08, 0.07, c.black);
    }
  }
  for (const y of [0.78, 0.88, 0.98])
    b.box(0, y, bedBack, 1.3, 0.085, 0.035, c.timber, { surface: "walnut", tone: 0.9 + (y > 0.85 ? 0.06 : 0) });
  for (const x of [-0.4, 0.4]) b.box(x, 0.88, bedBack + 0.02, 0.04, 0.3, 0.008, c.black);
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) b.box(s * (0.62 - i * 0.012), 1.0 - i * 0.04, bedBack + 0.03, 0.012, 0.03, 0.012, c.steel);
  // Spare tyre on its carrier, a tail lamp and a number plate.
  const spare: P3 = [0, 0.98, bedBack + 0.11];
  b.ring(spare, [0, 0, 1], 0.36, 0.042, c.rubber, { sides: 22, segments: 8, surface: "leather" });
  b.ring(spare, [0, 0, 1], 0.315, 0.012, c.steel, { sides: 22, segments: 4 });
  b.box(0, 0.98, bedBack + 0.11, 0.04, 0.72, 0.02, c.black);
  b.box(-0.6, 0.95, bedBack + 0.06, 0.08, 0.1, 0.07, c.black);
  b.box(-0.6, 0.95, bedBack + 0.098, 0.05, 0.05, 0.006, "#8c1e14", { tone: 1, surface: "solid" });
  b.box(0.42, 0.66, bedBack + 0.04, 0.3, 0.12, 0.01, c.dark, { tone: 1, surface: "solid" });
  for (let i = 0; i < 4; i++) b.box(0.32 + i * 0.065, 0.66, bedBack + 0.046, 0.012, 0.07, 0.004, "#d8d2bf", { tone: 1, surface: "solid" });
  // Stores: a .303 box with rope handles, a rack of Lewis pans, petrol tins,
  // a lashed tarpaulin, pick and shovel strapped outside.
  b.box(0.42, 0.83, 0.7, 0.3, 0.2, 0.26, "#5d4a30", { surface: "walnut" });
  b.box(0.42, 0.935, 0.7, 0.31, 0.02, 0.27, "#4f3f29", { surface: "walnut" });
  for (const z of [0.56, 0.84]) b.ring([0.42, 0.86, z], [0, 0, 1], 0.03, 0.008, "#a3946b", { sides: 8, segments: 4, surface: "webbing" });
  b.rod([-0.42, 0.72, 0.7], [-0.42, 0.98, 0.7], 0.012, c.steel);
  for (let i = 0; i < 4; i++) {
    b.lathe(
      [-0.42, 0.73 + i * 0.055, 0.7],
      [0, 1, 0],
      [
        [0, 0],
        [0.13, 0],
        [0.135, 0.01],
        [0.13, 0.045],
        [0.04, 0.05],
        [0, 0.05],
      ],
      "#33352f",
      { sides: 16, surface: "steel", tone: 0.95 + (i % 2) * 0.08 },
    );
  }
  for (const s of [-1, 1]) {
    b.box(s * 0.5, 0.88, bedBack - 0.18, 0.14, 0.3, 0.22, "#4c513f");
    b.rod([s * 0.5, 1.03, bedBack - 0.24], [s * 0.5, 1.07, bedBack - 0.24], 0.02, c.brass, { sides: 8, surface: "metal" });
    b.box(s * 0.5, 1.06, bedBack - 0.14, 0.025, 0.03, 0.1, c.black);
  }
  b.rod([-0.33, 0.82, bedBack - 0.15], [0.33, 0.82, bedBack - 0.15], 0.09, c.canvas, { sides: 10, surface: "cloth" });
  for (const x of [-0.18, 0.18])
    b.ring([x, 0.82, bedBack - 0.15], [1, 0, 0], 0.092, 0.01, "#4a3a28", { sides: 12, segments: 4, surface: "leather" });
  b.rod([-0.69, 0.92, 0.62], [-0.69, 0.92, 1.38], 0.018, c.timber, { surface: "walnut" });
  b.box(-0.69, 0.92, 1.48, 0.012, 0.2, 0.22, c.steel, { surface: "steel" });
  b.rod([-0.69, 0.81, 0.7], [-0.69, 0.81, 1.45], 0.02, c.timber, { surface: "walnut" });
  b.box(-0.69, 0.81, 0.66, 0.02, 0.36, 0.035, c.steel, { surface: "steel" });
  for (const z of [0.85, 1.25]) b.box(-0.69, 0.87, z, 0.03, 0.16, 0.025, "#4a3a28", { surface: "leather" });

  // ---- The pedestal's foot, stays and collar (the post itself stretches) ----
  const pz = -gunPivot.f,
    px = gunPivot.s;
  b.box(px, 0.745, pz, 0.36, 0.04, 0.36, c.steel, { surface: "steel" });
  for (const [dx, dz] of [
    [-0.16, -0.16],
    [0.16, -0.16],
    [-0.16, 0.16],
    [0.16, 0.16],
  ]) {
    b.rod([px + dx, 0.76, pz + dz], [px + dx * 0.25, 1.2, pz + dz * 0.25], 0.016, c.steel);
    b.box(px + dx, 0.77, pz + dz, 0.03, 0.02, 0.03, c.dark);
  }
  b.lathe(
    [px, 1.16, pz],
    [0, 1, 0],
    [
      [0, 0],
      [0.07, 0],
      [0.07, 0.1],
      [0, 0.1],
    ],
    c.steel,
    { sides: 12 },
  );
  return b.data;
}

/** A wooden artillery wheel, hub at the origin, its axle along x; `side` is
 * the outboard direction (the brass hub cap faces it). */
export function carWheelGeometry(side: -1 | 1): TankMeshData {
  const c = carPalette,
    R = carWheelRadius;
  const b = new CarMeshBuilder({
    mud: c.mud,
    mudHeight: 1,
    grime: (p) => Math.max(0, Math.min(1, (Math.hypot(p[1], p[2]) - 0.12) / 0.3)) * 0.5,
  });
  const ax: P3 = [1, 0, 0],
    o: P3 = [0, 0, 0];
  // Tyre (a rounded section), clincher rim and wooden felloe.
  b.lathe(
    o,
    ax,
    [
      [0.325, -0.036],
      [0.35, -0.043],
      [0.375, -0.042],
      [0.392, -0.03],
      [R, -0.012],
      [R, 0.012],
      [0.392, 0.03],
      [0.375, 0.042],
      [0.35, 0.043],
      [0.325, 0.036],
      [0.325, -0.036],
    ],
    c.rubber,
    { sides: 30, surface: "leather" },
  );
  b.lathe(
    o,
    ax,
    [
      [0.305, -0.04],
      [0.328, -0.04],
      [0.328, 0.04],
      [0.305, 0.04],
      [0.305, -0.04],
    ],
    c.steel,
    { sides: 30 },
  );
  b.lathe(
    o,
    ax,
    [
      [0.27, -0.032],
      [0.306, -0.032],
      [0.306, 0.032],
      [0.27, 0.032],
      [0.27, -0.032],
    ],
    c.timber,
    { sides: 30, surface: "walnut" },
  );
  // Non-skid tread blocks, so the turning shows.
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    b.box(0, Math.sin(a) * (R + 0.002), Math.cos(a) * (R + 0.002), 0.05, 0.008, 0.028, "#262421", {
      rx: Math.PI / 2 - a,
      tone: 1,
      surface: "leather",
    });
  }
  // Twelve spokes, thicker at the hub.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.13,
      s = Math.sin(a),
      co = Math.cos(a);
    b.box(0, s * 0.13, co * 0.13, 0.042, 0.13, 0.04, c.timber, { rx: Math.PI / 2 - a, surface: "walnut" });
    b.box(0, s * 0.225, co * 0.225, 0.034, 0.1, 0.032, c.timber, { rx: Math.PI / 2 - a, surface: "walnut", tone: 0.97 });
  }
  // Hub: steel flanges with their bolts, a brass cap outboard.
  b.lathe(
    [-0.06, 0, 0],
    ax,
    [
      [0, 0],
      [0.05, 0],
      [0.05, 0.12],
      [0, 0.12],
    ],
    c.black,
    { sides: 12 },
  );
  for (const x of [-0.035, 0.035])
    b.lathe(
      [x - 0.006, 0, 0],
      ax,
      [
        [0, 0],
        [0.085, 0],
        [0.085, 0.012],
        [0, 0.012],
      ],
      c.black,
      { sides: 14 },
    );
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.box(side * 0.043, Math.sin(a) * 0.068, Math.cos(a) * 0.068, 0.012, 0.014, 0.014, c.steel, { tone: 1.1 });
  }
  b.lathe(
    [side * 0.06, 0, 0],
    [side, 0, 0],
    [
      [0, 0],
      [0.045, 0],
      [0.046, 0.02],
      [0.038, 0.045],
      [0.02, 0.058],
      [0, 0.06],
    ],
    c.brass,
    { sides: 12, surface: "metal" },
  );
  return b.data;
}

/** The steering wheel: its axle along +y, rim of 0.19 m, four spokes. */
export function carSteeringWheelGeometry(): TankMeshData {
  const c = carPalette,
    b = new CarMeshBuilder({ mud: c.mud, mudHeight: 0.0001 });
  b.ring([0, 0, 0], [0, 1, 0], 0.19, 0.014, "#5a3c22", { sides: 22, segments: 8, surface: "walnut" });
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    b.box(Math.cos(a) * 0.095, -0.004, Math.sin(a) * 0.095, 0.19, 0.01, 0.022, c.black, { ry: -a });
  }
  b.lathe(
    [0, -0.03, 0],
    [0, 1, 0],
    [
      [0, 0],
      [0.034, 0],
      [0.03, 0.04],
      [0, 0.045],
    ],
    c.black,
    { sides: 10 },
  );
  return b.data;
}
// Where the driver's hands hold the rim, in the wheel's frame (left first).
export const steeringGrips: [P3, P3] = [
  [-0.165, 0, -0.095],
  [0.165, 0, -0.095],
];

/** The pedestal Lewis gun, pivot at the origin, muzzle toward -z. */
export function carGunGeometry(): TankMeshData {
  const c = carPalette,
    b = new CarMeshBuilder({ mud: c.mud, mudHeight: 0.0001 });
  b.box(0, 0, 0.08, 0.075, 0.1, 0.42, c.gunmetal, { surface: "steel" });
  b.box(0, 0.055, 0.12, 0.05, 0.012, 0.3, c.gunmetal, { surface: "steel", tone: 0.9 });
  // The radiator casing round the barrel, banded, narrowing to the muzzle.
  b.lathe(
    [0, 0, -0.12],
    [0, 0, -1],
    [
      [0, 0],
      [0.064, 0],
      [0.064, 0.58],
      [0.05, 0.64],
      [0.026, 0.72],
      [0, 0.72],
    ],
    "#3a3c38",
    { sides: 16, surface: "steel" },
  );
  for (const at of [0.03, 0.3, 0.55])
    b.lathe(
      [0, 0, -0.12 - at],
      [0, 0, -1],
      [
        [0.064, 0],
        [0.069, 0.003],
        [0.069, 0.02],
        [0.064, 0.023],
      ],
      c.gunmetal,
      { sides: 16 },
    );
  b.rod([0, 0, -0.82], [0, 0, -0.9], 0.014, c.dark);
  b.box(0, 0.075, -0.66, 0.008, 0.03, 0.01, c.dark);
  // The pan's post.
  b.box(0, 0.075, 0.02, 0.024, 0.05, 0.024, c.steel);
  b.box(0, 0.075, 0.25, 0.022, 0.045, 0.01, c.dark);
  b.box(0, -0.068, -0.02, 0.06, 0.04, 0.1, c.steel);
  // Spade grips for the mount, where the gunner's hands go.
  b.box(0, -0.03, 0.37, 0.22, 0.025, 0.025, c.steel);
  for (const s of [-1, 1]) {
    b.box(s * 0.05, -0.02, 0.32, 0.016, 0.02, 0.1, c.steel);
    b.rod([s * 0.09, -0.1, 0.42], [s * 0.09, 0.04, 0.42], 0.019, "#5b3f28", { surface: "walnut" });
    b.box(s * 0.09, -0.03, 0.395, 0.02, 0.02, 0.05, c.steel);
  }
  b.box(0, -0.03, 0.41, 0.04, 0.03, 0.012, c.steel);
  return b.data;
}

/** Where the car gun's pan sits, and its cocking handle. */
export const carGunPan = [0, 0.06, 0.02] as const,
  carGunHandle = [0.0375, 0, 0.12] as const;
/** The 47-round pan, ribbed, about its seat: it comes off to reload. */
export function carGunPanGeometry(): TankMeshData {
  const b = new CarMeshBuilder({ mud: carPalette.mud, mudHeight: 0.0001 });
  b.lathe(
    [0, 0, 0],
    [0, 1, 0],
    [
      [0, 0],
      [0.14, 0],
      [0.146, 0.012],
      [0.14, 0.044],
      [0.04, 0.05],
      [0.03, 0.07],
      [0, 0.072],
    ],
    "#30322d",
    { sides: 20, surface: "steel" },
  );
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    b.box(Math.cos(a) * 0.09, 0.046, Math.sin(a) * 0.09, 0.09, 0.008, 0.012, "#3d3f39", { ry: -a, surface: "steel" });
  }
  return b.data;
}
export function carGunHandleGeometry(): TankMeshData {
  const c = carPalette,
    b = new CarMeshBuilder({ mud: c.mud, mudHeight: 0.0001 });
  b.box(0.02, 0, 0, 0.045, 0.016, 0.016, c.steel);
  b.box(0.045, 0, 0, 0.018, 0.026, 0.026, c.steel);
  return b.data;
}
