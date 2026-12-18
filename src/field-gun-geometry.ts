// Meshes for the field guns (src/field-guns.ts), built from the guns' real
// proportions: wooden artillery wheels with iron tyres, the carriage and box
// or pole trail, the shield with its sighting port, the cradle and recoil
// gear, and the barrel turned on a lathe. Each part is returned as one mesh
// per material and joint, so a gun costs a handful of draw calls.
//
// Frame: metres, origin on the ground under the middle of the axle, forward
// along -z, right along +x. The barrel's meshes are drawn about the trunnion
// (the elevation joint), so they turn with it.
import { fieldGunRules, type FieldGunModel } from "./field-gun-stats";

export interface MeshData {
  positions: number[];
  normals: number[];
  indices: number[];
  uvs: number[];
}
type V = [number, number, number];

const empty = (): MeshData => ({ positions: [], normals: [], indices: [], uvs: [] });
export function mergeMeshes(meshes: MeshData[]): MeshData {
  const out = empty();
  for (const m of meshes) {
    const base = out.positions.length / 3;
    for (const i of m.indices) out.indices.push(i + base);
    out.positions.push(...m.positions);
    out.normals.push(...m.normals);
    out.uvs.push(...m.uvs);
  }
  return out;
}

// Rotations about the axes, applied to points and normals alike.
type Turn = { x?: number; y?: number; z?: number };
function turn(v: V, r: Turn): V {
  let [x, y, z] = v;
  if (r.z) {
    const c = Math.cos(r.z),
      s = Math.sin(r.z);
    [x, y] = [x * c - y * s, x * s + y * c];
  }
  if (r.x) {
    const c = Math.cos(r.x),
      s = Math.sin(r.x);
    [y, z] = [y * c - z * s, y * s + z * c];
  }
  if (r.y) {
    const c = Math.cos(r.y),
      s = Math.sin(r.y);
    [x, z] = [x * c + z * s, -x * s + z * c];
  }
  return [x, y, z];
}
export function place(m: MeshData, at: V, r: Turn = {}): MeshData {
  const out = { ...m, positions: [] as number[], normals: [] as number[] };
  for (let i = 0; i < m.positions.length; i += 3) {
    const p = turn([m.positions[i], m.positions[i + 1], m.positions[i + 2]], r);
    out.positions.push(p[0] + at[0], p[1] + at[1], p[2] + at[2]);
    const n = turn([m.normals[i], m.normals[i + 1], m.normals[i + 2]], r);
    out.normals.push(...n);
  }
  return out;
}

// An axis-aligned box about its centre.
export function box(w: number, h: number, d: number): MeshData {
  const m = empty();
  const faces: [V, V, V][] = [
    [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, -1],
    ],
    [
      [-1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    [
      [0, 1, 0],
      [0, 0, -1],
      [1, 0, 0],
    ],
    [
      [0, -1, 0],
      [0, 0, 1],
      [1, 0, 0],
    ],
    [
      [0, 0, 1],
      [0, 1, 0],
      [1, 0, 0],
    ],
    [
      [0, 0, -1],
      [0, 1, 0],
      [-1, 0, 0],
    ],
  ];
  const half: V = [w / 2, h / 2, d / 2];
  for (const [n, u, v] of faces) {
    const base = m.positions.length / 3;
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      for (let k = 0; k < 3; k++) m.positions.push((n[k] + u[k] * b + v[k] * a) * half[k]);
      m.normals.push(...n);
      m.uvs.push(((a + 1) / 2) * Math.max(w, d), ((b + 1) / 2) * h);
    }
    m.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return m;
}
const at = (m: MeshData, x: number, y: number, z: number, r?: Turn) => place(m, [x, y, z], r);
// A beam from a to b, `w` wide and `h` deep.
export function beam(a: V, b: V, w: number, h: number): MeshData {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2];
  const length = Math.hypot(dx, dy, dz);
  const m = box(w, h, length);
  // Point the box's z along a→b: pitch about x, then yaw about y.
  const pitch = Math.atan2(dy, Math.hypot(dx, dz)),
    yaw = Math.atan2(-dx, -dz);
  return place(m, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], { x: pitch, y: yaw });
}

// A solid of revolution about z: rings of [z, radius], capped at both ends.
export function lathe(profile: [number, number][], sides = 18, caps = true): MeshData {
  const m = empty();
  for (let r = 0; r < profile.length; r++) {
    const [z, radius] = profile[r];
    const prev = profile[Math.max(0, r - 1)],
      next = profile[Math.min(profile.length - 1, r + 1)];
    const dz = next[0] - prev[0],
      dr = next[1] - prev[1];
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2,
        c = Math.cos(a),
        si = Math.sin(a);
      m.positions.push(radius * c, radius * si, z);
      // Normal of the surface of revolution: perpendicular to the profile.
      const nr = dz,
        nz = -dr,
        len = Math.hypot(nr, nz) || 1;
      m.normals.push((nr / len) * c * Math.sign(dz || 1), (nr / len) * si * Math.sign(dz || 1), (nz / len) * Math.sign(dz || 1));
      m.uvs.push(s / sides, z);
      if (r && s < sides) {
        const a0 = (r - 1) * (sides + 1) + s,
          b0 = r * (sides + 1) + s;
        m.indices.push(a0, a0 + 1, b0 + 1, a0, b0 + 1, b0);
      }
    }
  }
  if (caps)
    for (const end of [0, profile.length - 1]) {
      const [z, radius] = profile[end];
      if (radius <= 0) continue;
      const sign = Math.sign(profile[profile.length - 1][0] - profile[0][0]) * (end ? 1 : -1);
      const base = m.positions.length / 3;
      m.positions.push(0, 0, z);
      m.normals.push(0, 0, sign);
      m.uvs.push(0.5, 0.5);
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * Math.PI * 2;
        m.positions.push(radius * Math.cos(a), radius * Math.sin(a), z);
        m.normals.push(0, 0, sign);
        m.uvs.push(0.5 + Math.cos(a) / 2, 0.5 + Math.sin(a) / 2);
        if (s < sides) m.indices.push(base, base + 1 + s, base + 2 + s);
      }
    }
  return m;
}
// A cylinder along x (an axle, a hub) or any axis by turning.
export const cylinder = (radius: number, length: number, sides = 14) =>
  lathe(
    [
      [-length / 2, radius],
      [length / 2, radius],
    ],
    sides,
  );

// A ring in the y-z plane (a wheel's felloe or tyre): radii r0..r1, width w along x.
export function ring(r0: number, r1: number, w: number, segments = 28): MeshData {
  const m = empty();
  // Outer and inner faces, then the two sides.
  for (const [radius, sign] of [
    [r1, 1],
    [r0, -1],
  ] as const) {
    const base = m.positions.length / 3;
    for (let s = 0; s <= segments; s++) {
      const a = (s / segments) * Math.PI * 2,
        c = Math.cos(a),
        si = Math.sin(a);
      for (const x of [-w / 2, w / 2]) {
        m.positions.push(x, radius * c, radius * si);
        m.normals.push(0, c * sign, si * sign);
        m.uvs.push(s / segments, x + 0.5);
      }
      if (s < segments) {
        const i = base + s * 2;
        m.indices.push(i, i + 2, i + 3, i, i + 3, i + 1);
      }
    }
  }
  for (const x of [-w / 2, w / 2]) {
    const base = m.positions.length / 3;
    for (let s = 0; s <= segments; s++) {
      const a = (s / segments) * Math.PI * 2,
        c = Math.cos(a),
        si = Math.sin(a);
      for (const radius of [r0, r1]) {
        m.positions.push(x, radius * c, radius * si);
        m.normals.push(Math.sign(x), 0, 0);
        m.uvs.push(s / segments, radius);
      }
      if (s < segments) {
        const i = base + s * 2;
        m.indices.push(i, i + 2, i + 3, i, i + 3, i + 1);
      }
    }
  }
  return m;
}

// ---- The guns ------------------------------------------------------------

export interface GunShape {
  wheelRadius: number;
  track: number;
  spokes: number;
  trail: "pole" | "box";
  trailLength: number;
  // Barrel: lathe profile [z, r] about the trunnion, muzzle at the most
  // negative z, and the recoil gear's place.
  barrel: [number, number][];
  breech: { length: number; size: number };
  recuperator: "above" | "below";
  shieldTop: number;
  // The 75's shield had a hinged lower apron and brake shoes under the wheels.
  apron: boolean;
  shoes: boolean;
}

const muzzle = -fieldGunRules.barrelLength;
export const gunShapes: Record<FieldGunModel, GunShape> = {
  // QF 18-pounder Mk II: 84 mm, 2.35 m barrel, wheels 4 ft 8 in, pole trail,
  // the long recoil spring case riding above the barrel.
  qf18: {
    wheelRadius: 0.71,
    track: 1.57,
    spokes: 12,
    trail: "pole",
    trailLength: 3.1,
    barrel: [
      [muzzle, 0.062],
      [muzzle + 0.06, 0.066],
      [muzzle + 0.12, 0.06],
      [-1.2, 0.068],
      [-0.3, 0.085],
      [-0.05, 0.1],
      [0.22, 0.1],
    ],
    breech: { length: 0.36, size: 0.2 },
    recuperator: "above",
    shieldTop: 1.52,
    apron: false,
    shoes: false,
  },
  // 7.7 cm FK 96 neuer Art: 77 mm, a slimmer barrel on a cradle with its
  // spring recuperator beneath, box trail, the shield's top edge stepped.
  fk96: {
    wheelRadius: 0.68,
    track: 1.53,
    spokes: 12,
    trail: "box",
    trailLength: 2.95,
    barrel: [
      [muzzle, 0.055],
      [muzzle + 0.05, 0.06],
      [muzzle + 0.1, 0.054],
      [-1.0, 0.062],
      [-0.25, 0.08],
      [0.0, 0.09],
      [0.25, 0.09],
    ],
    breech: { length: 0.32, size: 0.18 },
    recuperator: "below",
    shieldTop: 1.5,
    apron: false,
    shoes: false,
  },
  // Canon de 75 mle 1897: the long slim 2.7 m barrel over the great
  // hydro-pneumatic recoil cylinder, shield and apron, brake shoes.
  m1897: {
    wheelRadius: 0.7,
    track: 1.5,
    spokes: 14,
    trail: "box",
    trailLength: 3.0,
    barrel: [
      [muzzle - 0.3, 0.05],
      [muzzle - 0.26, 0.055],
      [-1.4, 0.058],
      [-0.4, 0.074],
      [-0.05, 0.088],
      [0.2, 0.088],
    ],
    breech: { length: 0.3, size: 0.17 },
    recuperator: "below",
    shieldTop: 1.5,
    apron: true,
    shoes: true,
  },
};

export interface GunMeshes {
  // On the carriage (turns with the trail).
  paint: MeshData;
  wood: MeshData;
  iron: MeshData;
  dark: MeshData;
  // On the cradle (elevates, doesn't recoil).
  cradle: MeshData;
  sight: MeshData;
  // On the recoiling barrel.
  barrel: MeshData;
  breech: MeshData;
  bore: MeshData;
}

function wheel(r: number, spokes: number): { wood: MeshData; iron: MeshData; paint: MeshData } {
  const wood: MeshData[] = [ring(r - 0.085, r - 0.015, 0.075, 36)];
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    // Dished spokes, slightly staggered in and out at the hub.
    const hubX = i % 2 ? 0.035 : -0.035;
    wood.push(beam([hubX, Math.cos(a) * 0.11, Math.sin(a) * 0.11], [0, Math.cos(a) * (r - 0.06), Math.sin(a) * (r - 0.06)], 0.042, 0.03));
  }
  const iron = mergeMeshes([ring(r - 0.018, r, 0.085, 36)]);
  const paint = mergeMeshes([
    place(cylinder(0.12, 0.17, 16), [0, 0, 0], { y: Math.PI / 2 }),
    place(cylinder(0.075, 0.26, 12), [0, 0, 0], { y: Math.PI / 2 }),
  ]);
  return { wood: mergeMeshes(wood), iron, paint };
}

export function fieldGunMeshes(model: FieldGunModel): GunMeshes {
  const s = gunShapes[model];
  const r = s.wheelRadius,
    half = s.track / 2,
    bore = fieldGunRules.boreHeight;
  const sh = fieldGunRules.shield,
    sw = sh.halfWidth;
  const paint: MeshData[] = [],
    wood: MeshData[] = [],
    iron: MeshData[] = [],
    dark: MeshData[] = [];
  // Wheels and axle.
  for (const side of [-1, 1]) {
    const w = wheel(r, s.spokes);
    wood.push(at(w.wood, side * half, r, 0));
    iron.push(at(w.iron, side * half, r, 0));
    paint.push(at(w.paint, side * half, r, 0));
    if (s.shoes) iron.push(at(box(0.1, 0.12, 0.34), side * half, 0.08, -0.32, { x: 0.35 }));
  }
  paint.push(place(cylinder(0.05, s.track + 0.1, 12), [0, r, 0], { y: Math.PI / 2 }));
  // Axle-tree and the carriage cheeks up to the trunnions.
  paint.push(at(box(s.track - 0.2, 0.1, 0.14), 0, r - 0.02, 0.02));
  for (const side of [-1, 1]) paint.push(beam([side * 0.2, r - 0.05, 0.25], [side * 0.17, bore - 0.06, 0.05], 0.05, 0.22));
  // The trail down to its spade, with the handspike across its end.
  const end: V = [0, 0.12, s.trailLength];
  if (s.trail === "pole") {
    paint.push(beam([0, r - 0.02, 0.1], end, 0.16, 0.18));
  } else {
    for (const side of [-1, 1]) paint.push(beam([side * 0.17, r - 0.02, 0.1], [side * 0.11, 0.14, s.trailLength - 0.1], 0.05, 0.2));
    for (const f of [0.35, 0.6])
      paint.push(at(box(0.32 - f * 0.12, 0.04, 0.1), 0, r - f * (r - 0.14) - 0.04, 0.1 + f * (s.trailLength - 0.2)));
  }
  iron.push(at(box(0.36, 0.3, 0.04), 0, 0.05, s.trailLength + 0.02, { x: -0.25 }));
  iron.push(place(cylinder(0.022, 0.62, 8), [0, 0.3, s.trailLength - 0.05], { y: Math.PI / 2 }));
  dark.push(place(cylinder(0.05, 0.08, 10), [0, 0.26, s.trailLength - 0.14], { x: Math.PI / 2 }));
  // Seats for the layer and loader on the axle-tree, facing the breech.
  for (const side of [-1, 1]) {
    paint.push(beam([side * 0.42, r, 0.1], [side * 0.48, r - 0.08, 0.42], 0.03, 0.03));
    dark.push(at(box(0.24, 0.025, 0.2), side * 0.48, r - 0.04, 0.46));
  }
  // The shield: two halves around the barrel's slot, the layer's sighting
  // port cut in the left half, its top folded back; plates over the wheels.
  const z = -sh.forward,
    t = 0.012;
  const slot = 0.13,
    low = sh.bottom,
    top = s.shieldTop;
  const port = { x0: -0.66, x1: -0.15, y0: bore - 0.14, y1: bore + 0.3 };
  // Right half solid; the left half framed round the port.
  paint.push(at(box(sw - slot, top - low, t), (sw + slot) / 2, (top + low) / 2, z));
  paint.push(at(box(sw + port.x0, top - low, t), (-sw + port.x0) / 2, (top + low) / 2, z));
  paint.push(at(box(port.x1 - port.x0, port.y0 - low, t), (port.x0 + port.x1) / 2, (port.y0 + low) / 2, z));
  paint.push(at(box(port.x1 - port.x0, top - port.y1, t), (port.x0 + port.x1) / 2, (top + port.y1) / 2, z));
  paint.push(at(box(-slot - port.x1, top - low, t), (port.x1 - slot) / 2, (top + low) / 2, z));
  // Over and under the barrel's slot.
  paint.push(at(box(slot * 2, top - (bore + 0.32), t), 0, (top + bore + 0.32) / 2, z));
  paint.push(at(box(slot * 2, bore - 0.22 - low, t), 0, (bore - 0.22 + low) / 2, z));
  // Folded top edge, and the stepped top of the German shield.
  paint.push(at(box(sw * 2, t, 0.08), 0, top, z + 0.035));
  if (model === "fk96") paint.push(at(box(0.46, 0.12, t), sw - 0.23, top + 0.06, z));
  // Stiffening angles behind it, and the bolts.
  for (const x of [-sw + 0.03, sw - 0.03]) paint.push(at(box(0.04, top - low, 0.04), x, (top + low) / 2, z + 0.03));
  for (let i = 0; i < 6; i++)
    dark.push(at(box(0.022, 0.022, 0.02), -sw + 0.06 + (i % 3) * 0.08 + (i > 2 ? sw * 2 - 0.28 : 0), low + 0.06, z - 0.012));
  // The 75's hinged apron below the axle, and narrow plates over the wheels.
  if (s.apron) paint.push(at(box(sw * 2 - 0.1, 0.3, t), 0, low - 0.13, z - 0.03, { x: -0.18 }));
  else paint.push(at(box(sw * 2 - 0.3, 0.16, t), 0, low - 0.06, z));
  // Stays from the shield's foot back to the axle-tree, below the layer's view.
  for (const side of [-1, 1]) paint.push(beam([side * (sw - 0.05), low + 0.08, z + 0.02], [side * 0.3, r - 0.02, 0.08], 0.03, 0.03));
  // Ready rounds: a wicker basket of shells and an ammunition box by the trail.
  for (const [x, zz, turnY] of [
    [0.85, 1.35, 0.3],
    [-0.95, 1.6, -0.2],
  ] as const) {
    paint.push(at(box(0.34, 0.26, 0.52), x, 0.13, zz, { y: turnY }));
    dark.push(at(box(0.36, 0.03, 0.06), x, 0.27, zz, { y: turnY }));
  }

  // Cradle: the trough the barrel slides in, its recoil cylinder, the
  // elevating arc and handwheel on the left, the sight bracket.
  const cradle: MeshData[] = [],
    sight: MeshData[] = [];
  const back = 0.4,
    front = s.recuperator === "above" ? -1.15 : -1.35;
  cradle.push(at(box(0.16, 0.08, back - front), 0, -0.1, (back + front) / 2));
  for (const side of [-1, 1]) cradle.push(at(box(0.02, 0.12, back - front - 0.1), side * 0.085, -0.06, (back + front) / 2));
  if (s.recuperator === "above") {
    // The 18-pdr's spring case: a long box on top with a rounded nose.
    cradle.push(at(box(0.15, 0.13, back - front + 0.1), 0, 0.17, (back + front) / 2 - 0.05));
    cradle.push(place(cylinder(0.075, 0.08, 14), [0, 0.17, front - 0.07]));
  } else {
    const size = model === "m1897" ? 0.11 : 0.085;
    cradle.push(
      place(
        lathe(
          [
            [front - 0.05, size * 0.8],
            [front, size],
            [back - 0.05, size],
            [back, size * 0.85],
          ],
          18,
        ),
        [0, -0.1 - size - 0.03, 0],
      ),
    );
  }
  // Trunnion caps, elevating arc and handwheel.
  for (const side of [-1, 1]) cradle.push(place(cylinder(0.05, 0.05, 12), [side * 0.13, 0, 0], { y: Math.PI / 2 }));
  cradle.push(at(box(0.03, 0.26, 0.04), -0.12, -0.22, 0.22));
  sight.push(at(ring(0.075, 0.09, 0.02, 20), -0.24, -0.16, 0.36));
  for (let i = 0; i < 4; i++) sight.push(at(box(0.012, 0.15, 0.012), -0.24, -0.16, 0.36, { x: (i * Math.PI) / 4 }));
  // The layer's sight: bracket and rear sight low on the left, ahead of his eye.
  const eyeX = fieldGunRules.sight.side;
  // Rear notch half a metre ahead of the eye, foresight post on an arm out
  // from the cradle, both just under the line of sight.
  sight.push(beam([-0.14, -0.05, 0.02], [eyeX, -0.05, 0.02], 0.018, 0.018));
  sight.push(at(box(0.008, 0.07, 0.01), eyeX - 0.014, -0.01, 0.02));
  sight.push(at(box(0.008, 0.07, 0.01), eyeX + 0.014, -0.01, 0.02));
  sight.push(beam([-0.14, -0.07, -0.36], [eyeX, -0.07, -0.36], 0.018, 0.018));
  sight.push(at(box(0.006, 0.1, 0.006), eyeX, -0.02, -0.36));

  // Barrel, breech ring and block, the bore.
  const barrel = lathe(s.barrel, 22);
  const br = s.breech;
  const breech = mergeMeshes([
    at(box(br.size, br.size, br.length), 0, 0, s.barrel[s.barrel.length - 1][0] + br.length / 2 - 0.02),
    at(box(0.03, 0.1, 0.03), 0.07, 0, s.barrel[s.barrel.length - 1][0] + br.length - 0.03),
    place(cylinder(0.02, 0.18, 8), [0.11, 0.02, s.barrel[s.barrel.length - 1][0] + br.length * 0.5], { y: Math.PI / 2 }),
  ]);
  const boreMesh = place(cylinder(s.barrel[0][1] * 0.6, 0.01, 14), [0, 0, s.barrel[0][0] - 0.004]);

  return {
    paint: mergeMeshes(paint),
    wood: mergeMeshes(wood),
    iron: mergeMeshes(iron),
    dark: mergeMeshes(dark),
    cradle: mergeMeshes(cradle),
    sight: mergeMeshes(sight),
    barrel,
    breech,
    bore: boreMesh,
  };
}

export const fieldGunPaint: Record<FieldGunModel, string> = {
  qf18: "#3b3f31",
  fk96: "#47493f",
  m1897: "#454f51",
};
