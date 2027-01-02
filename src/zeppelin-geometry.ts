import { hullRadius, type Rect, type ZeppelinLayout } from "./zeppelin-map";

// Presentation geometry for the Zeppelin map: the airship's skin and the
// bands of its main rings. Pure data, so it can be checked without a GPU.
export type MeshData = { positions: number[]; normals: number[]; uvs: number[]; indices: number[] };
type Point = [number, number, number];

// Where something passes through the skin, so that patch of skin is left out:
// the top of each stair tower, each gangway out to an engine car, each bomb
// door and each stair to a car slung below.
export function skinOpening(layout: ZeppelinLayout): (p: Point) => boolean {
  const inside = (r: Rect, x: number, z: number, margin = 0) =>
    x > r.x0 - margin && x < r.x1 + margin && z > r.z0 - margin && z < r.z1 + margin;
  const towers = layout.towers.map((t) => t.interior);
  return ([x, y, z]) =>
    towers.some((r) => inside(r, x, z, 0.4)) ||
    layout.engineCars.some((c) => Math.abs(x - (c.x0 + c.x1) / 2) < 1.3 && Math.sign(z) === Math.sign(c.z0) && y < 2.9 && y > -1) ||
    [...layout.bombDoors, ...layout.hatches, ...layout.carHatches].some((d) => inside(d, x, z, 0.3) && y < 0.5);
}

// A band of the hull between two stations along its length, `inflate`
// metres proud of the skin, in `sides` facets round the axis.
export function hullBand(
  layout: ZeppelinLayout,
  x0: number,
  x1: number,
  step: number,
  sides: number,
  inflate = 0,
  open: (p: Point) => boolean = () => false,
): MeshData {
  const { axis } = layout.hull;
  const stations: number[] = [];
  for (let x = x0; x < x1 - 1e-6; x += step) stations.push(x);
  stations.push(x1);
  const positions: number[] = [],
    normals: number[] = [],
    uvs: number[] = [],
    indices: number[] = [];
  const radius = (x: number) => hullRadius(x) + (hullRadius(x) > 0 ? inflate : 0);
  for (const x of stations) {
    const r = radius(x),
      slope = (radius(x + 0.05) - radius(x - 0.05)) / 0.1;
    for (let j = 0; j <= sides; j++) {
      // Angle from the top of the hull, positive toward +z.
      const a = (j / sides) * Math.PI * 2,
        c = Math.cos(a),
        s = Math.sin(a);
      positions.push(x, axis + r * c, r * s);
      const n = Math.hypot(slope, 1);
      normals.push(-slope / n, c / n, s / n);
      uvs.push(x / 2.6, (a * Math.max(r, 0.5)) / 2.6);
    }
  }
  const row = sides + 1;
  for (let i = 0; i + 1 < stations.length; i++)
    for (let j = 0; j < sides; j++) {
      const a = i * row + j,
        b = a + 1,
        c = a + row,
        d = c + 1;
      const centre: Point = [0, 0, 0];
      for (const k of [a, b, c, d]) for (let m = 0; m < 3; m++) centre[m] += positions[k * 3 + m] / 4;
      if (open(centre)) continue;
      // Wound so the outside faces outward.
      indices.push(a, b, c, b, d, c);
    }
  return { positions, normals, uvs, indices };
}

export const hullSkin = (layout: ZeppelinLayout) => hullBand(layout, -layout.hull.half, layout.hull.half, 1.5, 48, 0, skinOpening(layout));

// A narrow band over each main ring every 10 m, a little proud of the skin.
export function ringBands(layout: ZeppelinLayout): MeshData {
  const out: MeshData = { positions: [], normals: [], uvs: [], indices: [] },
    open = skinOpening(layout);
  for (let x = -70; x <= 70; x += 10) {
    const band = hullBand(layout, x - 0.14, x + 0.14, 0.28, 48, 0.035, open),
      base = out.positions.length / 3;
    out.positions.push(...band.positions);
    out.normals.push(...band.normals);
    out.uvs.push(...band.uvs);
    out.indices.push(...band.indices.map((i) => i + base));
  }
  return out;
}

// --- The 1917 paint scheme and the shapes outside the skin -------------------

// Angle round the hull from the top, positive toward +z (radians, -pi..pi).
const bearing = (layout: ZeppelinLayout, [, y, z]: Point) => Math.atan2(z, y - layout.hull.axis);
// Height climbers of 1917 went out with their undersides and sides doped
// black against the searchlights; only the top of the hull stayed clear-doped
// linen, which read silver-grey in daylight.
export const paintRules = { clear: 1.05 };
export const upperSkin = (layout: ZeppelinLayout) => {
  const open = skinOpening(layout);
  return hullBand(
    layout,
    -layout.hull.half,
    layout.hull.half,
    1.5,
    48,
    0,
    (p) => open(p) || Math.abs(bearing(layout, p)) > paintRules.clear,
  );
};
export const lowerSkin = (layout: ZeppelinLayout) => {
  const open = skinOpening(layout);
  return hullBand(
    layout,
    -layout.hull.half,
    layout.hull.half,
    1.5,
    48,
    0,
    (p) => open(p) || Math.abs(bearing(layout, p)) <= paintRules.clear,
  );
};

/** The skin over the hatches the bombs go through, which goes with them (src/zeppelin-hatch.ts): just what `lowerSkin` leaves out for them. */
export const hatchSkin = (layout: ZeppelinLayout) => {
  const open = skinOpening(layout),
    before = skinOpening({ ...layout, hatches: [] }),
    xs = layout.hatches.flatMap((h) => [h.x0, h.x1]),
    reach = Math.ceil((Math.max(...xs.map(Math.abs)) + 1) / 1.5) * 1.5;
  return hullBand(layout, -reach, reach, 1.5, 48, 0, (p) => before(p) || !open(p));
};

function merge(parts: MeshData[]): MeshData {
  const out: MeshData = { positions: [], normals: [], uvs: [], indices: [] };
  for (const m of parts) {
    const base = out.positions.length / 3;
    out.positions.push(...m.positions);
    out.normals.push(...m.normals);
    out.uvs.push(...m.uvs);
    for (const i of m.indices) out.indices.push(i + base);
  }
  return out;
}

// The longitudinal girders show through the doped linen as faint ridges:
// thin strips a little proud of the skin at each of `count` bearings.
export function longitudinals(layout: ZeppelinLayout, count = 17): MeshData {
  const { axis, half } = layout.hull,
    open = skinOpening(layout);
  const out: MeshData = { positions: [], normals: [], uvs: [], indices: [] };
  for (let k = 0; k < count; k++) {
    const a = (k / count) * Math.PI * 2,
      width = 0.06;
    for (let x = -half + 1.5; x < half - 1.5; x += 1.5) {
      const x1 = Math.min(half - 1.5, x + 1.5),
        r0 = hullRadius(x) + 0.03,
        r1 = hullRadius(x1) + 0.03;
      const mid: Point = [(x + x1) / 2, axis + (Math.cos(a) * (r0 + r1)) / 2, (Math.sin(a) * (r0 + r1)) / 2];
      if (open(mid)) continue;
      const base = out.positions.length / 3;
      for (const [xx, r] of [
        [x, r0],
        [x1, r1],
      ] as const)
        for (const s of [-1, 1]) {
          const b = a + (s * width) / Math.max(r, 0.5);
          out.positions.push(xx, axis + Math.cos(b) * r, Math.sin(b) * r);
          out.normals.push(0, Math.cos(a), Math.sin(a));
          out.uvs.push(xx / 2.6, s * 0.02);
        }
      out.indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
  }
  return out;
}

// A flat plate: a polygon in (along x, out from the hull) extruded `thickness`
// across, turned to stand out from the hull at `bearing` radians from the top.
export function plate(outline: [number, number][], thickness: number, at: number, axis: number): MeshData {
  const c = Math.cos(at),
    s = Math.sin(at);
  // Out-from-hull direction (0, c, s); across direction (0, -s, c).
  const place = (x: number, out: number, across: number): Point => [x, axis + out * c - across * s, out * s + across * c];
  const out: MeshData = { positions: [], normals: [], uvs: [], indices: [] };
  const push = (p: Point, n: Point, u: number, v: number) => {
    out.positions.push(...p);
    out.normals.push(...n);
    out.uvs.push(u, v);
  };
  for (const side of [-1, 1]) {
    const base = out.positions.length / 3,
      n: Point = [0, -s * side, c * side];
    for (const [x, o] of outline) push(place(x, o, (side * thickness) / 2), n, x / 2.6, o / 2.6);
    // A convex outline fans from its first corner.
    for (let i = 1; i + 1 < outline.length; i++)
      out.indices.push(...(side > 0 ? [base, base + i, base + i + 1] : [base, base + i + 1, base + i]));
  }
  // Edges.
  for (let i = 0; i < outline.length; i++) {
    const [x0, o0] = outline[i],
      [x1, o1] = outline[(i + 1) % outline.length];
    const ex = x1 - x0,
      eo = o1 - o0,
      l = Math.hypot(ex, eo) || 1,
      nx = eo / l,
      no = -ex / l;
    const n: Point = [nx, no * c, no * s],
      base = out.positions.length / 3;
    push(place(x0, o0, -thickness / 2), n, 0, 0);
    push(place(x1, o1, -thickness / 2), n, 1, 0);
    push(place(x0, o0, thickness / 2), n, 0, 1);
    push(place(x1, o1, thickness / 2), n, 1, 1);
    out.indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  }
  return out;
}

// The cruciform tail of a late-war airship: four fixed fins, broad at the
// root along the tapering stern and swept at the tip, each with its rudder or
// elevator hinged behind it. `fins` and `controls` are separate so they can
// take different tints.
export function tailSurfaces(layout: ZeppelinLayout) {
  const { axis, half } = layout.hull,
    root0 = -half + 3,
    root1 = -half + 19;
  const fins: MeshData[] = [],
    controls: MeshData[] = [];
  for (const at of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const r0 = hullRadius(root0),
      r1 = hullRadius(root1),
      span = 4.6;
    fins.push(
      plate(
        [
          [root0, r0 - 0.2],
          [root1, r1 - 0.2],
          [root0 + 6, r0 + span],
          [root0 + 1.2, r0 + span],
        ],
        0.32,
        at,
        axis,
      ),
    );
    controls.push(
      plate(
        [
          [root0 - 0.1, r0 - 0.2],
          [root0 + 1.1, r0 + span + 0.4],
          [root0 - 2.6, r0 + span + 0.4],
          [root0 - 2.6, Math.max(0.4, r0 - 0.6)],
        ],
        0.22,
        at,
        axis,
      ),
    );
  }
  return { fins: merge(fins), controls: merge(controls) };
}

// A sister ship of the raid as one vertex-coloured mesh, centred like ours:
// black underside, clear-doped top, ring bands, tail, and the gondolas.
export type ColouredMesh = MeshData & { colors: number[] };
export function airshipModel(layout: ZeppelinLayout): ColouredMesh {
  const linear = (hex: string) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
  const out: ColouredMesh = { positions: [], normals: [], uvs: [], indices: [], colors: [] };
  const add = (m: MeshData, hex: string) => {
    const base = out.positions.length / 3,
      c = linear(hex);
    out.positions.push(...m.positions);
    out.normals.push(...m.normals);
    out.uvs.push(...m.uvs);
    for (let i = 0; i < m.positions.length / 3; i++) out.colors.push(c[0], c[1], c[2], 1);
    for (const i of m.indices) out.indices.push(i + base);
  };
  const solid: ZeppelinLayout = { ...layout, towers: [], engineCars: [], bombDoors: [], hatches: [] };
  const coarse = (keep: (p: Point) => boolean) => hullBand(solid, -layout.hull.half, layout.hull.half, 3, 24, 0, (p) => !keep(p));
  add(
    coarse((p) => Math.abs(bearing(solid, p)) <= paintRules.clear),
    "#b6b4aa",
  );
  add(
    coarse((p) => Math.abs(bearing(solid, p)) > paintRules.clear),
    "#1b1c1d",
  );
  const tail = tailSurfaces(solid);
  add(tail.fins, "#a9a79d");
  add(tail.controls, "#26282a");
  // Gondolas: the control car forward, engine cars along the keel and two
  // wing cars amidships.
  const { axis } = layout.hull,
    bottom = (x: number) => axis - hullRadius(x);
  const box = (x: number, y: number, z: number, w: number, h: number, d: number): MeshData => {
    const positions: number[] = [],
      normals: number[] = [],
      uvs: number[] = [],
      indices: number[] = [];
    const faces: [Point, Point, Point][] = [
      [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      [
        [-1, 0, 0],
        [0, 0, 1],
        [0, 1, 0],
      ],
      [
        [0, 1, 0],
        [0, 0, 1],
        [1, 0, 0],
      ],
      [
        [0, -1, 0],
        [1, 0, 0],
        [0, 0, 1],
      ],
      [
        [0, 0, 1],
        [1, 0, 0],
        [0, 1, 0],
      ],
      [
        [0, 0, -1],
        [0, 1, 0],
        [1, 0, 0],
      ],
    ];
    for (const [n, u, v] of faces) {
      const base = positions.length / 3;
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        positions.push(
          x + ((n[0] + u[0] * a + v[0] * b) * w) / 2,
          y + ((n[1] + u[1] * a + v[1] * b) * h) / 2,
          z + ((n[2] + u[2] * a + v[2] * b) * d) / 2,
        );
        normals.push(...n);
        uvs.push(a, b);
      }
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    return { positions, normals, uvs, indices };
  };
  add(box(48, bottom(48) - 1.7, 0, 10, 2.2, 2.8), "#4a4d48");
  add(box(48, bottom(48) - 1.4, 0, 9.4, 0.5, 2.86), "#e0b070");
  for (const [x, z] of [
    [-48, 0],
    [-12, 6.6],
    [-12, -6.6],
    [18, 0],
  ] as const)
    add(box(x, bottom(x) - 1.4 + (z ? 2.2 : 0), z, 6, 2, 2.4), "#3e413d");
  return out;
}
