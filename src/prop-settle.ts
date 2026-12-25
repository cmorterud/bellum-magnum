import type { BackdropBox } from "./backdrop";

// Loose props on shelled ground (ladders, periscopes, crate stacks, rifle
// racks, parados bags, sleepers): when a crater changes the ground under one
// it settles onto what is left, tilts with it, or is gone (thrown off by the
// blast or fallen into the hole) when the ground is torn out from beneath it.
// Presentation only: these props never collide. Every client sees the same
// craters (co-op replays the server's cuts), so every client settles the same.

export type Ground = (x: number, z: number) => number;
type Point = { x: number; y: number; z: number };

// One prop: the boxes it is made of, drawn and moved together.
export type PropItem = {
  boxes: BackdropBox[];
  // Built into a bank (a dugout frame, a pillbox face): never moves, only goes
  // when the ground round its foot is blown out.
  fixed?: boolean;
};

export const settleRules = {
  // Smaller changes than this leave a prop where it is.
  still: 0.03,
  // Ground that fell further than this under a prop took the prop with it.
  sink: 1.1,
  // Raised (a slumped bank) further than this, the prop is buried.
  rise: 0.5,
  // Ground under one side this much lower than under the other: torn out.
  tear: 0.7,
  // Left standing on its edge with this much air under its middle, it has toppled into the hole.
  hang: 0.3,
  // Steeper than this (radians) a prop does not stay standing.
  tilt: 0.6,
  // A prop leaning on a wall falls when the wall it leans on drops this much.
  restDrop: 0.3,
  // A built-in piece goes when the ground at its foot falls this much.
  fixedGone: 0.4,
  // Footprints are sampled at least this far out, so a thin pole still tilts with the ground.
  minHalf: 0.25,
};

// Where a prop stands: the box of its foot (the parts within `footBand` of its
// lowest point), the points it leans on (the top of every leaning part), and
// the ground under each sample when the prop was placed.
export type Footing = {
  cx: number;
  cz: number;
  by: number;
  hx: number;
  hz: number;
  rests: { x: number; z: number }[];
  fixed: boolean;
  // Ground height at each sample (footSamples, then rests) when placed.
  ref: number[];
};
const footBand = 0.2;

export function boxCorners(b: BackdropBox): Point[] {
  const cy = Math.cos(b.yaw ?? 0),
    sy = Math.sin(b.yaw ?? 0),
    cl = Math.cos(b.lean ?? 0),
    sl = Math.sin(b.lean ?? 0);
  const out: Point[] = [];
  for (const px of [-0.5, 0.5])
    for (const py of [0, 1])
      for (const pz of [-0.5, 0.5]) {
        const x = px * b.w,
          y = py * b.h,
          z = pz * b.d;
        const lx = x * cl - y * sl,
          ly = x * sl + y * cl;
        out.push({ x: b.x + lx * cy + z * sy, y: b.y + ly, z: b.z - lx * sy + z * cy });
      }
  return out;
}
// The top centre of a leaning box: where it rests against something.
function restPoint(b: BackdropBox) {
  const l = b.lean ?? 0,
    cy = Math.cos(b.yaw ?? 0),
    sy = Math.sin(b.yaw ?? 0),
    lx = -Math.sin(l) * b.h;
  return { x: b.x + lx * cy, z: b.z - lx * sy };
}

export function footSamples(f: Pick<Footing, "cx" | "cz" | "hx" | "hz">) {
  return [
    { x: f.cx, z: f.cz },
    { x: f.cx - f.hx, z: f.cz - f.hz },
    { x: f.cx + f.hx, z: f.cz - f.hz },
    { x: f.cx - f.hx, z: f.cz + f.hz },
    { x: f.cx + f.hx, z: f.cz + f.hz },
  ];
}

export function propFooting(item: PropItem, ground: Ground): Footing {
  const corners = item.boxes.flatMap(boxCorners),
    by = Math.min(...corners.map((c) => c.y));
  const foot = corners.filter((c) => c.y < by + footBand);
  const x0 = Math.min(...foot.map((c) => c.x)),
    x1 = Math.max(...foot.map((c) => c.x));
  const z0 = Math.min(...foot.map((c) => c.z)),
    z1 = Math.max(...foot.map((c) => c.z));
  const shape = {
    cx: (x0 + x1) / 2,
    cz: (z0 + z1) / 2,
    by,
    hx: Math.max(settleRules.minHalf, (x1 - x0) / 2),
    hz: Math.max(settleRules.minHalf, (z1 - z0) / 2),
  };
  const rests = item.fixed ? [] : item.boxes.filter((b) => Math.abs(b.lean ?? 0) > 0.1).map(restPoint);
  const ref = [...footSamples(shape), ...rests].map((p) => ground(p.x, p.z));
  return { ...shape, rests, fixed: !!item.fixed, ref };
}

// The 8 m terrain patches a prop's samples fall in (src/map.ts terrainPatchSize).
export function footingPatches(f: Footing, patchSize: number) {
  const keys = new Set<string>();
  for (const p of [...footSamples(f), ...f.rests]) keys.add(`${Math.floor(p.x / patchSize)},${Math.floor(p.z / patchSize)}`);
  return [...keys];
}

export type Settle =
  | { kind: "still" }
  | { kind: "gone" }
  // Lowered by dy and turned so its up axis follows the ground's slope
  // (gx, gz: rise per metre along x and z), about its foot.
  | { kind: "moved"; dy: number; gx: number; gz: number; pivot: Point };

export function settleProp(f: Footing, ground: Ground): Settle {
  const samples = footSamples(f),
    r = settleRules;
  const d = samples.map((p, i) => ground(p.x, p.z) - f.ref[i]);
  const rest = f.rests.map((p, i) => ground(p.x, p.z) - f.ref[samples.length + i]);
  const lo = Math.min(...d),
    hi = Math.max(...d);
  if (f.fixed) return d.filter((v) => v < -r.fixedGone).length >= 3 ? { kind: "gone" } : { kind: "still" };
  if (lo > -r.still && hi < r.still && rest.every((v) => v > -r.still)) return { kind: "still" };
  if (rest.some((v) => v < -r.restDrop) || hi - lo > r.tear) return { kind: "gone" };
  // [centre, (-x,-z), (+x,-z), (-x,+z), (+x,+z)]
  const gx = (d[2] + d[4] - d[1] - d[3]) / (4 * f.hx),
    gz = (d[3] + d[4] - d[1] - d[2]) / (4 * f.hz);
  if (Math.atan(Math.hypot(gx, gz)) > r.tilt) return { kind: "gone" };
  // The tilted foot rests on the highest ground left under it.
  const dy = Math.max(...samples.map((p, i) => d[i] - gx * (p.x - f.cx) - gz * (p.z - f.cz)));
  if (dy < -r.sink || dy > r.rise || dy - d[0] > r.hang) return { kind: "gone" };
  return { kind: "moved", dy, gx, gz, pivot: { x: f.cx, y: f.by, z: f.cz } };
}

// Writes the prop's vertices from `from` into `to` (positions and normals,
// xyz triples) settled as `s` says; a prop that is gone collapses to a point.
export function placeSettled(
  s: Settle,
  from: { positions: ArrayLike<number>; normals: ArrayLike<number> },
  to: { positions: Float32Array; normals: Float32Array },
  start: number,
  count: number,
) {
  const end = (start + count) * 3;
  if (s.kind === "still") {
    for (let i = start * 3; i < end; i++) {
      to.positions[i] = from.positions[i];
      to.normals[i] = from.normals[i];
    }
    return;
  }
  if (s.kind === "gone") {
    const x = from.positions[start * 3],
      y = from.positions[start * 3 + 1],
      z = from.positions[start * 3 + 2];
    for (let i = start * 3; i < end; i += 3) {
      to.positions[i] = x;
      to.positions[i + 1] = y;
      to.positions[i + 2] = z;
    }
    return;
  }
  // Rotation taking straight up to the ground's normal (Rodrigues, axis up x n).
  const length = Math.hypot(s.gx, 1, s.gz),
    nx = -s.gx / length,
    ny = 1 / length,
    nz = -s.gz / length;
  const axisLength = Math.hypot(nx, nz),
    c = ny,
    k = 1 - c;
  const ax = axisLength > 1e-9 ? nz / axisLength : 0,
    az = axisLength > 1e-9 ? -nx / axisLength : 0,
    sn = axisLength;
  // Axis (ax, 0, az), so the matrix below has the y-component terms dropped.
  const m00 = c + ax * ax * k,
    m01 = -az * sn,
    m02 = ax * az * k;
  const m10 = az * sn,
    m11 = c,
    m12 = -ax * sn;
  const m20 = az * ax * k,
    m21 = ax * sn,
    m22 = c + az * az * k;
  const { x: px, y: py, z: pz } = s.pivot;
  for (let i = start * 3; i < end; i += 3) {
    const x = from.positions[i] - px,
      y = from.positions[i + 1] - py,
      z = from.positions[i + 2] - pz;
    to.positions[i] = px + m00 * x + m01 * y + m02 * z;
    to.positions[i + 1] = py + s.dy + m10 * x + m11 * y + m12 * z;
    to.positions[i + 2] = pz + m20 * x + m21 * y + m22 * z;
    const a = from.normals[i],
      b = from.normals[i + 1],
      e = from.normals[i + 2];
    to.normals[i] = m00 * a + m01 * b + m02 * e;
    to.normals[i + 1] = m10 * a + m11 * b + m12 * e;
    to.normals[i + 2] = m20 * a + m21 * b + m22 * e;
  }
}

/** These boxes as one prop: a dugout's door frame goes whole, never leaving its door in the air. */
export const asOneProp = (boxes: BackdropBox[], number: number): BackdropBox[] => boxes.map((b) => ({ ...b, prop: number }));

// Boxes in build order into props: consecutive boxes sharing a `prop` number
// are one prop; any other box is a prop of its own.
export function groupProps(boxes: (BackdropBox & { prop?: number })[], fixed = false): PropItem[] {
  const items: PropItem[] = [];
  let last: number | undefined;
  for (const b of boxes) {
    if (b.prop !== undefined && b.prop === last) items[items.length - 1].boxes.push(b);
    else items.push({ boxes: [b], fixed });
    last = b.prop;
  }
  return items;
}
