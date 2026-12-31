// Sculpted soldier forms: the head, the three steel helmets, ankle boots and
// puttees. Each fits the same unit box as the lofted shapes in
// character-geometry.ts (x, y, z in -0.5..0.5, -z is the front), so a part's
// size still scales it, and each may carry a per-vertex shade (0..1, baked
// crease and socket darkening) that the merged torso mesh multiplies into its
// vertex colour, and the share of each point that is hair, not skin.
export type FigureMesh = { positions: number[]; normals: number[]; indices: number[]; uvs: number[]; shade?: number[]; hair?: number[] };
type Point = [number, number, number];

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const bump = (d2: number, width: number) => Math.exp(-d2 / (width * width));

// A grid of (cols + 1) x (rows + 1) points; u runs round the part (x = cos,
// z = sin, the same winding as the lofted rings), v from bottom to top.
// Normals are the area-weighted face normals, shared by points that coincide
// (the seam and the poles), so poles do not pinch.
export function gridMesh(
  cols: number,
  rows: number,
  at: (u: number, v: number) => Point,
  shade?: (u: number, v: number) => number,
): FigureMesh {
  const positions: number[] = [],
    uvs: number[] = [],
    indices: number[] = [],
    shades: number[] = [];
  for (let r = 0; r <= rows; r++)
    for (let c = 0; c <= cols; c++) {
      const u = c / cols,
        v = r / rows,
        p = at(u, v);
      positions.push(...p);
      uvs.push(u, v);
      if (shade) shades.push(Math.min(1, Math.max(0, shade(u, v))));
    }
  for (let r = 1; r <= rows; r++)
    for (let c = 0; c < cols; c++) {
      const a = (r - 1) * (cols + 1) + c,
        b = a + 1,
        d = r * (cols + 1) + c,
        e = d + 1;
      indices.push(a, d, e, a, e, b);
    }
  return { positions, normals: smoothNormals(positions, indices), indices, uvs, ...(shade ? { shade: shades } : {}) };
}

export function smoothNormals(positions: number[], indices: number[]) {
  const sums = new Array<number>(positions.length).fill(0);
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3,
      b = indices[i + 1] * 3,
      c = indices[i + 2] * 3;
    const ux = positions[b] - positions[a],
      uy = positions[b + 1] - positions[a + 1],
      uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a],
      vy = positions[c + 1] - positions[a + 1],
      vz = positions[c + 2] - positions[a + 2];
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    for (const at of [a, b, c]) {
      sums[at] += nx;
      sums[at + 1] += ny;
      sums[at + 2] += nz;
    }
  }
  // Points at the same place share one normal.
  const shared = new Map<string, number[]>();
  for (let i = 0; i < positions.length; i += 3) {
    const key = `${Math.round(positions[i] * 1e4)},${Math.round(positions[i + 1] * 1e4)},${Math.round(positions[i + 2] * 1e4)}`;
    const list = shared.get(key);
    if (list) list.push(i);
    else shared.set(key, [i]);
  }
  const normals = new Array<number>(positions.length).fill(0);
  for (const list of shared.values()) {
    let x = 0,
      y = 0,
      z = 0;
    for (const i of list) {
      x += sums[i];
      y += sums[i + 1];
      z += sums[i + 2];
    }
    const length = Math.hypot(x, y, z) || 1;
    for (const i of list) {
      normals[i] = x / length;
      normals[i + 1] = y / length;
      normals[i + 2] = z / length;
    }
  }
  return normals;
}

// The head: a skull with a forehead and brow ridge, eye sockets, cheekbones,
// a narrower jaw and a chin, the back of the skull fuller than the face.
// The nose, ears, brows and moustache stay separate parts (they vary by face).
export function sculptedHead(detail: "near" | "far"): FigureMesh {
  const cols = detail === "near" ? 22 : 10,
    rows = detail === "near" ? 16 : 8;
  const surface = (u: number, v: number): { p: Point; shade: number; hair: number } => {
    const a = u * Math.PI * 2,
      lat = (v - 0.5) * Math.PI;
    let x = Math.cos(lat) * Math.cos(a),
      y = Math.sin(lat),
      z = Math.cos(lat) * Math.sin(a);
    const front = Math.max(0, -z),
      side = Math.abs(x);
    // Jaw and chin: the lower face narrows and squares; the chin leads a little.
    const low = smooth(0.05, -0.75, y);
    x *= 1 - 0.17 * low * (0.4 + 0.6 * front);
    // The nape tucks in under the back of the skull; the jaw stays forward of it.
    z *= 1 - (z > 0 ? 0.34 * smooth(0.1, -0.7, y) : 0.03 * low);
    // The back of the skull is fuller and the crown a little longer.
    if (z > 0) z *= 1 + 0.08 * smooth(-0.3, 0.5, y);
    // The face is flatter than the skull.
    if (z < 0) z = -Math.pow(-z, 1.25) * 1.04;
    const fz = -z;
    let shade = 1;
    // Brow ridge above the eyes, and the eye sockets under it.
    const brow = bump((y - 0.2) ** 2, 0.08) * bump(x * x, 0.38) * front;
    const sockets = bump((y - 0.07) ** 2 + (side - 0.36) ** 2 * 0.9, 0.13) * front;
    const cheek = bump((y + 0.1) ** 2 + (side - 0.55) ** 2, 0.16) * front;
    const mouth = bump((y + 0.44) ** 2 * 3 + x * x * 0.6, 0.1) * front;
    const chin = bump((y + 0.72) ** 2 + x * x * 0.8, 0.17) * front;
    const temple = bump((y - 0.2) ** 2 + (side - 0.78) ** 2, 0.14);
    // The corner of the jaw, and the hollow under the cheekbone that it leaves.
    const jaw = bump((y + 0.52) ** 2 + (side - 0.62) ** 2 * 0.8, 0.16) * smooth(0.55, -0.1, z);
    const hollow = bump((y + 0.32) ** 2 + (side - 0.56) ** 2, 0.13) * front;
    const lift = 0.085 * brow - 0.115 * sockets + 0.075 * cheek - 0.045 * hollow + 0.05 * jaw - 0.03 * mouth + 0.075 * chin - 0.04 * temple;
    const len = Math.hypot(x, y, z) || 1;
    x += (x / len) * lift;
    y += (y / len) * lift;
    z += (z / len) * lift;
    shade -= 0.55 * sockets + 0.12 * mouth + 0.16 * hollow + 0.1 * smooth(-0.4, -0.95, y) * (1 - front * 0.6);
    // Under the chin and jaw line, out of the light.
    shade -= 0.14 * smooth(-0.55, -1, y) * Math.max(0, -fz + 0.2);
    // Cropped hair: down to the nape behind, short in front of the ears.
    const line = z > 0.12 ? -0.5 - 0.12 * Math.min(1, z) : 0.02 + 0.75 * smooth(-0.1, -0.5, z);
    return { p: [x * 0.5, y * 0.5, z * 0.5], shade, hair: smooth(line - 0.05, line + 0.12, y) * smooth(-0.62, -0.42, z) };
  };
  const mesh = gridMesh(
    cols,
    rows,
    (u, v) => surface(u, v).p,
    (u, v) => surface(u, v).shade,
  );
  mesh.hair = [];
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) mesh.hair.push(surface(c / cols, r / rows).hair);
  return mesh;
}

/** A smooth curve through [at, value] keys. */
function through(keys: readonly (readonly [number, number])[], x: number) {
  if (x <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (x > keys[i][0]) continue;
    const [x1, y1] = keys[i - 1],
      [x2, y2] = keys[i],
      before = keys[i - 2] ?? keys[i - 1],
      after = keys[i + 1] ?? keys[i],
      w = x2 - x1,
      t = (x - x1) / w,
      m1 = ((y2 - before[1]) / Math.max(1e-6, x2 - before[0])) * w,
      m2 = ((after[1] - y1) / Math.max(1e-6, after[0] - x1)) * w;
    return (2 * t ** 3 - 3 * t ** 2 + 1) * y1 + (t ** 3 - 2 * t ** 2 + t) * m1 + (3 * t ** 2 - 2 * t ** 3) * y2 + (t ** 3 - t ** 2) * m2;
  }
  return keys[keys.length - 1][1];
}

// The throat: broad where it leaves the collar, the two cords that run from
// behind the ears to the notch of the collarbones, and the Adam's apple.
export function throatShape(detail: "near" | "far"): FigureMesh {
  const cols = detail === "near" ? 16 : 8,
    rows = detail === "near" ? 6 : 3;
  const cord = (a: number, y: number) => {
    // Round from the front (0) to the nape (pi); the cord starts behind and ends in front.
    const at = 0.32 + (y + 0.5) * 1.5;
    return bump((a - at) ** 2, 0.24);
  };
  return gridMesh(
    cols,
    rows,
    (u, v) => {
      const y = v - 0.5,
        a = u * Math.PI * 2,
        c = Math.cos(a),
        s = Math.sin(a),
        from = Math.acos(Math.max(-1, Math.min(1, -s))),
        flare = 0.12 * smooth(0, -0.5, y) + 0.05 * smooth(0.1, 0.5, y),
        out = 0.42 + flare + 0.045 * cord(from, y) + 0.06 * bump(from * from, 0.3) * bump((y - 0.02) ** 2, 0.16);
      // It leans: the nape is behind the collar, the chin well forward.
      return [out * c, y, out * s * 1.04 - 0.1 * y];
    },
    (u, v) => {
      const from = Math.acos(Math.max(-1, Math.min(1, -Math.sin(u * Math.PI * 2)))),
        y = v - 0.5;
      return (
        1 -
        0.3 * smooth(0.15, 0.5, y) -
        0.2 * bump((from - 0.05 - (y + 0.5) * 0.7) ** 2, 0.2) -
        0.22 * smooth(-0.15, -0.5, y) +
        0.1 * cord(from, y)
      );
    },
  );
}

// The tunic on a man: a squarer chest, fuller in front, a flatter back,
// shoulders sloping from the collar, drawn in at the belt. The cloth pulls
// from the armpits to the buttons, breaks over the small of the back and
// gathers above the belt; the hollows of its folds are baked dark.
const tunicWide = [
  [-0.5, 0.43],
  [-0.42, 0.455],
  [-0.18, 0.39],
  [0.08, 0.45],
  [0.3, 0.5],
  [0.43, 0.39],
  [0.5, 0.24],
] as const;
const tunicDeep = [
  [-0.5, 0.43],
  [-0.42, 0.44],
  [-0.18, 0.385],
  [0.08, 0.44],
  [0.3, 0.44],
  [0.43, 0.34],
  [0.5, 0.25],
] as const;
export function tunicBody(detail: "near" | "far"): FigureMesh {
  const cols = detail === "near" ? 26 : 8,
    rows = detail === "near" ? 13 : 6;
  // 0 in a crease to 1 on the roll of cloth beside it, and how deep it goes.
  const fold = (a: number, y: number) => {
    const c = Math.cos(a),
      front = Math.max(0, -Math.sin(a)),
      back = Math.max(0, Math.sin(a)),
      side = Math.abs(c),
      hand = c < 0 ? 0.35 : 0;
    const roll = (x: number) => Math.abs(Math.sin(x * Math.PI)) ** 0.8;
    const gather = smooth(-0.1, -0.38, y) * smooth(-0.5, -0.44, y),
      pull = front * bump((y - 0.1) ** 2, 0.2) * smooth(0.12, 0.4, side),
      slack = back * bump((y + 0.16) ** 2, 0.14),
      arm = smooth(0.72, 0.95, side) * bump((y - 0.16) ** 2, 0.17);
    const deep = 0.8 * gather + 0.85 * pull + 0.9 * slack + 0.7 * arm,
      high =
        0.8 * gather * roll(a * 2.6 + 0.4 * Math.sin(y * 9 + a)) +
        0.85 * pull * roll(y * 6.5 - side * 1.9 + hand) +
        0.9 * slack * roll(y * 9 + 0.35 * Math.sin(a * 2 + 0.6)) +
        0.7 * arm * roll(y * 8 + a * 0.6);
    return { deep, low: deep - high };
  };
  const mesh = gridMesh(
    cols,
    rows,
    (u, v) => {
      const y = v - 0.5,
        a = u * Math.PI * 2,
        c = Math.cos(a),
        s = Math.sin(a),
        f = fold(a, y),
        out = 0.011 * f.deep - 0.03 * f.low;
      const x = through(tunicWide, y) * Math.sign(c) * Math.abs(c) ** 0.82,
        z = through(tunicDeep, y) * s * (s < 0 ? 1 + 0.1 * bump((y - 0.18) ** 2, 0.2) : 0.93);
      return [x + out * c, y - 0.11 * Math.max(0, (y - 0.28) / 0.22) * c * c, z + out * s];
    },
    (u, v) => 1 - 0.5 * Math.min(1, fold(u * Math.PI * 2, v - 0.5).low),
  );
  return closeEnds(mesh, cols, rows);
}

// A lathe whose profile depends on the heading: profile(θ) lists points
// (radius, y) from the crown out to the rim and back inside, so the shell has
// a thickness and an inside to see from below.
function lathe(
  cols: number,
  profile: (fb: number, side: number) => [number, number][],
  shade?: (i: number, n: number, fb: number) => number,
): FigureMesh {
  const sample = profile(1, 0),
    rows = sample.length - 1;
  const at = (u: number, v: number): Point => {
    const a = u * Math.PI * 2,
      c = Math.cos(a),
      s = Math.sin(a),
      fb = -s,
      side = Math.abs(c);
    const ring = profile(fb, side)[Math.round(v * rows)];
    return [ring[0] * c, ring[1], ring[0] * s];
  };
  return gridMesh(cols, rows, at, shade ? (u, v) => shade(Math.round(v * rows), rows, -Math.sin(u * Math.PI * 2)) : undefined);
}
// Outer surface from crown to rim, then the inside back up, offset by `thick`.
function shell(outer: [number, number][], thick: number): [number, number][] {
  const inner = outer
    .slice()
    .reverse()
    .map(([r, y]) => [Math.max(0, r - thick), y - thick] as [number, number]);
  return [...outer, ...inner];
}
const domeArc = (radius: number, top: number, height: number, steps: number, to = Math.PI / 2) =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = (i / steps) * to;
    return [radius * Math.sin(a), top - height * (1 - Math.cos(a))] as [number, number];
  });

// Stahlhelm M1916: a deep dome, a short visor in front, the skirt dropping
// to a flared neck guard behind and over the ears at the sides.
export function stahlhelmShell(detail: "near" | "far"): FigureMesh {
  const cols = detail === "near" ? 20 : 12;
  const steps = detail === "near" ? 7 : 4;
  const profile = (fb: number, side: number) => {
    const back = Math.max(0, -fb),
      front = Math.max(0, fb);
    const depth = 0.12 + 0.27 * side + 0.31 * back + 0.15 * front;
    const flare = 0.045 + 0.02 * side + 0.055 * back + 0.06 * Math.pow(front, 3);
    const dome = domeArc(0.405, 0.5, 0.5, steps);
    const skirt: [number, number][] = [0.3, 0.6, 0.85, 1].map(
      (s) => [0.405 + flare * s * s + 0.008 * s, 0 - depth * s] as [number, number],
    );
    return shell([...dome, ...skirt], 0.028);
  };
  return lathe(cols, profile, (i, n) => (i > n * 0.75 ? 0.62 : i > n * 0.45 ? 0.9 : 1));
}
// The French Adrian M1915: a rounder dome with a peak in front, a longer
// sloping peak behind and a narrow brim over the ears. The crest is its own part.
export function adrianShell(detail: "near" | "far"): FigureMesh {
  const cols = detail === "near" ? 20 : 12,
    steps = detail === "near" ? 7 : 4;
  const profile = (fb: number, side: number) => {
    const back = Math.max(0, -fb),
      front = Math.max(0, fb);
    const reach = 0.1 + 0.06 * front + 0.12 * back - 0.02 * side;
    const drop = 0.05 + 0.1 * front + 0.2 * back;
    const dome = domeArc(0.36, 0.5, 0.58, steps);
    const base: [number, number] = [0.37, -0.13];
    const brim: [number, number][] = [0.35, 0.7, 1].map((s) => [0.37 + reach * s, -0.13 - drop * s * s - 0.02 * s] as [number, number]);
    return shell([...dome, base, ...brim], 0.03);
  };
  return lathe(cols, profile, (i, n) => (i > n * 0.7 ? 0.64 : 1));
}
// The Adrian's crest: a pressed ridge over the crown from front to back,
// running down into the shell at both ends.
export function adrianCrest(detail: "near" | "far"): FigureMesh {
  return gridMesh(5, detail === "near" ? 10 : 5, (u, v) => {
    const along = (v - 0.5) * 2.1,
      a = -u * Math.PI * 2,
      rise = smooth(1.05, 0.7, Math.abs(along)),
      proud = 0.42 + 0.03 * rise + 0.022 * Math.cos(a);
    return [0.5 * Math.sin(a), proud * Math.cos(along), proud * Math.sin(along)];
  });
}
// The Brodie (Mk I): a shallow bowl on a wide flat brim with a rolled edge.
export function brodieShell(detail: "near" | "far"): FigureMesh {
  const cols = detail === "near" ? 20 : 12,
    steps = detail === "near" ? 6 : 3;
  const profile = () => {
    const bowl = domeArc(0.3, 0.5, 0.62, steps);
    const brim: [number, number][] = [
      [0.31, -0.17],
      [0.36, -0.24],
      [0.43, -0.3],
      [0.485, -0.36],
      [0.5, -0.42],
    ];
    return shell([...bowl, ...brim], 0.045);
  };
  return lathe(cols, profile, (i, n) => (i > n * 0.6 ? 0.66 : i > n * 0.45 ? 0.85 : 1));
}

// A sniper's hood: sacking drawn over the head to a soft peak that falls back,
// open at the face and torn where it lies on the shoulders. Seen from inside
// too, round the face.
export function hoodShell(detail: "near" | "far"): FigureMesh {
  const cols = detail === "near" ? 16 : 10,
    rows = detail === "near" ? 9 : 5;
  const mesh = gridMesh(
    cols,
    rows,
    (u, v) => {
      // Shut over the brow, open below it.
      const open = 0.8 * smooth(0.8, 0.56, v),
        a = -Math.PI / 2 + open + (Math.PI * 2 - 2 * open) * u,
        r = through(hoodWide, v) * (1 + 0.05 * Math.sin(a * 5 + v * 7)),
        torn = 0.05 * Math.sin(u * 41) * smooth(0.15, 0, v);
      return [r * Math.cos(a), v - 0.5 + torn, r * Math.sin(a) + 0.3 * smooth(0.62, 1, v)];
    },
    (u, v) => 0.86 + 0.14 * Math.sin(u * 31 + v * 7),
  );
  const { indices } = mesh;
  for (let i = 0, n = indices.length; i < n; i += 3) indices.push(indices[i], indices[i + 2], indices[i + 1]);
  return mesh;
}
const hoodWide = [
  [0, 0.5],
  [0.22, 0.4],
  [0.5, 0.44],
  [0.72, 0.4],
  [0.9, 0.2],
  [1, 0.03],
] as const;

// A ring facing front: a coil of wire, or laid flat, a fleece collar.
export function ringShape(detail: "near" | "far"): FigureMesh {
  const [cols, rows] = detail === "near" ? [7, 18] : [4, 11];
  return gridMesh(cols, rows, (u, v) => {
    const a = v * Math.PI * 2,
      b = u * Math.PI * 2,
      r = 0.36 + 0.14 * Math.cos(b);
    return [r * Math.cos(a), r * Math.sin(a), -0.5 * Math.sin(b)];
  });
}

// An ankle boot: a thick sole with a heel, a rounded toe and the upper rising
// behind it to the top of the boot.
export function ankleBoot(detail: "near" | "far"): FigureMesh {
  const cols = detail === "near" ? 14 : 8;
  // Rings bottom to top: y, half width, half length, centre z.
  const rings: [number, number, number, number][] = [
    // The sole stands proud of the upper as a welt; the toe is full and the
    // instep climbs to a top that is loose round the ankle.
    [-0.5, 0.46, 0.485, 0],
    [-0.34, 0.5, 0.5, 0],
    [-0.31, 0.42, 0.46, 0.01],
    [-0.12, 0.43, 0.45, 0.03],
    [0.08, 0.36, 0.34, 0.13],
    // The puttee is wound over its top.
    [0.3, 0.33, 0.235, 0.2],
    [0.5, 0.33, 0.185, 0.19],
  ];
  const at = (u: number, v: number): Point => {
    const [y, rx, rz, cz] = rings[Math.round(v * (rings.length - 1))],
      a = u * Math.PI * 2;
    const c = Math.cos(a),
      s = Math.sin(a);
    // A flatter, squarer sole than an ellipse; the toe (front, -z) rounded.
    const k = 2 / (y < -0.3 ? 3 : 2.4),
      sx = Math.sign(c) * Math.abs(c) ** k,
      sz = Math.sign(s) * Math.abs(s) ** k;
    return [rx * sx, y, cz + rz * sz];
  };
  const mesh = gridMesh(cols, rings.length - 1, at, (_, v) => (v < 0.3 ? 0.55 : v < 0.4 ? 0.7 : 1));
  return closeEnds(mesh, cols, rings.length - 1);
}
// Caps the bottom and top rings of a grid mesh with fans.
function closeEnds(mesh: FigureMesh, cols: number, rows: number): FigureMesh {
  const { positions, indices, uvs, shade } = mesh;
  for (const [row, sign] of [
    [0, -1],
    [rows, 1],
  ] as const) {
    let cx = 0,
      cy = 0,
      cz = 0;
    for (let c = 0; c < cols; c++) {
      const i = (row * (cols + 1) + c) * 3;
      cx += positions[i];
      cy += positions[i + 1];
      cz += positions[i + 2];
    }
    const center = positions.length / 3;
    positions.push(cx / cols, cy / cols, cz / cols);
    uvs.push(0.5, 0.5);
    shade?.push(shade[row * (cols + 1)]);
    const ring: number[] = [];
    for (let c = 0; c <= cols; c++) {
      const i = (row * (cols + 1) + c) * 3;
      ring.push(positions.length / 3);
      positions.push(positions[i], positions[i + 1], positions[i + 2]);
      uvs.push(uvs[(row * (cols + 1) + c) * 2], sign > 0 ? 1 : 0);
      shade?.push(shade[row * (cols + 1) + c]);
    }
    for (let c = 0; c < cols; c++) indices.push(...(sign > 0 ? [center, ring[c + 1], ring[c]] : [center, ring[c], ring[c + 1]]));
  }
  // Cap normals point straight out of the ends; the sides keep their own.
  const sideNormals = mesh.normals,
    normals = smoothNormals(positions, indices);
  for (let i = 0; i < sideNormals.length; i++) normals[i] = sideNormals[i];
  const capStart = sideNormals.length / 3;
  for (let v = capStart; v < positions.length / 3; v++) normals.splice(v * 3, 3, 0, positions[v * 3 + 1] > 0 ? 1 : -1, 0);
  return { ...mesh, positions, normals, indices, uvs, shade };
}

// The nose: nostril wings and a rounded tip at the bottom, the bridge
// narrowing up into the brow. +z sits into the face.
export function noseShape(detail: "near" | "far"): FigureMesh {
  const cols = detail === "near" ? 10 : 6;
  // y, half width, half depth, centre z
  const rings: [number, number, number, number][] = [
    [-0.5, 0.3, 0.22, -0.02],
    [-0.42, 0.5, 0.4, 0.02],
    [-0.25, 0.4, 0.46, 0],
    [0, 0.27, 0.36, 0.08],
    [0.3, 0.22, 0.26, 0.18],
    [0.5, 0.2, 0.16, 0.3],
  ];
  const at = (u: number, v: number): Point => {
    const [y, rx, rz, cz] = rings[Math.round(v * (rings.length - 1))],
      a = u * Math.PI * 2;
    return [rx * Math.cos(a), y, cz + rz * Math.sin(a)];
  };
  return closeEnds(
    gridMesh(cols, rings.length - 1, at, (u, v) => (v < 0.2 ? 0.72 : 1)),
    cols,
    rings.length - 1,
  );
}

// Puttees: cloth bands wound spirally up the shin, each band's lower edge
// standing a little proud of the one below.
export function putteeWrap(detail: "near" | "far"): FigureMesh {
  const cols = detail === "near" ? 10 : 8,
    rows = detail === "near" ? 16 : 8,
    bands = 5.5;
  const at = (u: number, v: number): Point => {
    const a = u * Math.PI * 2,
      y = v - 0.5;
    // Narrow at the ankle, the calf's muscle standing out behind, high up, and in again under the knee.
    const calf = Math.exp(-(((y - 0.17) / 0.24) ** 2)),
      taper = 0.37 + 0.06 * smooth(-0.5, 0.1, y) + 0.04 * calf + 0.085 * calf * Math.max(0, Math.sin(a));
    // A smooth helical rise, not a sawtooth: the silhouette stays clean.
    const ridge =
      detail === "near" ? 0.018 * (0.5 + 0.5 * Math.sin((v * bands + u) * Math.PI * 2)) * smooth(0, 0.1, v) * smooth(1, 0.9, v) : 0;
    const r = taper + ridge;
    return [r * Math.cos(a), y, r * Math.sin(a) * 1.08];
  };
  return closeEnds(gridMesh(cols, rows, at), cols, rows);
}

// A webbing or leather strap lying on the chest: flat, its top bent back over
// the shoulder and its lower end drawn in round the ribs or under the belt.
export function strapBand(detail: "near" | "far"): FigureMesh {
  const rows = detail === "near" ? 9 : 4,
    thick = 0.11;
  const at = (u: number, v: number): Point => {
    // Eased towards the top, where the bend is.
    const t = 1 - (1 - v) ** 1.35,
      y = t - 0.5,
      over = Math.max(0, (y - 0.02) / 0.48) ** 2.2,
      under = 0.42 * Math.max(0, (-0.1 - y) / 0.4) ** 1.6,
      corner = Math.round(u * 4) % 4;
    return [corner === 0 || corner === 3 ? 0.5 : -0.5, y, -0.5 + Math.max(over, under) * (1 - thick) + (corner < 2 ? thick : 0)];
  };
  return gridMesh(4, rows, at);
}

// Shapes whose meshes carry a baked shade; only these are merged into the
// torso mesh, where vertex colour is used.
export const shadedFigureShapes = new Set(["sculptHead", "nose", "coat", "throat", "stahlhelm", "adrian", "brodie", "hood"]);

// Baked ambient occlusion for a merged kit mesh. Each part is taken as its
// unit box (shrunk to 80%, as the shapes are round), placed by its matrix
// (column-major 4x4, as pc.Mat4.data). A point is shaded by how close it
// lies to other parts' boxes, most when it faces them, and a little by
// facing down, away from the sky.
export type Occluder = { m: Float32Array | number[]; inv: number[]; cx: number; cy: number; cz: number; reach: number };
export function kitOccluders(matrices: { data: Float32Array | number[] }[]): Occluder[] {
  return matrices.map(({ data: m }) => {
    const inv = invert(Array.from(m));
    const sx = Math.hypot(m[0], m[1], m[2]),
      sy = Math.hypot(m[4], m[5], m[6]),
      sz = Math.hypot(m[8], m[9], m[10]);
    return { m, inv, cx: m[12], cy: m[13], cz: m[14], reach: Math.hypot(sx, sy, sz) * 0.5 + aoReach };
  });
}
const aoReach = 0.07;
/** Those near enough to shade any of the part `self`, whose own shape lies in `box`. */
export function crowdingKit(
  list: Occluder[],
  self: number,
  box: { center: { x: number; y: number; z: number }; halfExtents: { length(): number } },
) {
  const { m, reach } = list[self],
    { x, y, z } = box.center,
    // A unit box's half diagonal is at least half its longest side.
    size = box.halfExtents.length() * 2 * (reach - aoReach) + 1e-4,
    cx = m[0] * x + m[4] * y + m[8] * z + m[12],
    cy = m[1] * x + m[5] * y + m[9] * z + m[13],
    cz = m[2] * x + m[6] * y + m[10] * z + m[14];
  return list.filter((o, i) => i !== self && Math.hypot(cx - o.cx, cy - o.cy, cz - o.cz) <= o.reach + size);
}
export function kitShade(list: Occluder[], self: number, x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  let occlusion = 0;
  for (let j = 0; j < list.length; j++) {
    if (j === self) continue;
    const o = list[j],
      dx = x - o.cx,
      dy = y - o.cy,
      dz = z - o.cz;
    if (dx * dx + dy * dy + dz * dz > o.reach * o.reach) continue;
    const i = o.inv;
    // Into the part's unit space, clamp to the (shrunk) box, and back.
    const lx = Math.max(-0.4, Math.min(0.4, i[0] * x + i[4] * y + i[8] * z + i[12]));
    const ly = Math.max(-0.4, Math.min(0.4, i[1] * x + i[5] * y + i[9] * z + i[13]));
    const lz = Math.max(-0.4, Math.min(0.4, i[2] * x + i[6] * y + i[10] * z + i[14]));
    const m = o.m,
      px = m[0] * lx + m[4] * ly + m[8] * lz + m[12],
      py = m[1] * lx + m[5] * ly + m[9] * lz + m[13],
      pz = m[2] * lx + m[6] * ly + m[10] * lz + m[14];
    const ex = px - x,
      ey = py - y,
      ez = pz - z,
      d = Math.sqrt(ex * ex + ey * ey + ez * ez);
    if (d < 1e-5 || d > aoReach) continue;
    const facing = Math.max(0, (ex * nx + ey * ny + ez * nz) / d);
    occlusion += (1 - d / aoReach) ** 1.5 * (0.25 + 0.75 * facing);
  }
  const sky = 0.86 + 0.14 * (ny * 0.5 + 0.5);
  return sky * (1 - Math.min(0.5, occlusion * 0.45));
}
function invert(m: number[]) {
  const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
  const b00 = a00 * a11 - a01 * a10,
    b01 = a00 * a12 - a02 * a10,
    b02 = a00 * a13 - a03 * a10,
    b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11,
    b05 = a02 * a13 - a03 * a12,
    b06 = a20 * a31 - a21 * a30,
    b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30,
    b09 = a21 * a32 - a22 * a31,
    b10 = a21 * a33 - a23 * a31,
    b11 = a22 * a33 - a23 * a32;
  const det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06,
    k = det ? 1 / det : 0;
  return [
    (a11 * b11 - a12 * b10 + a13 * b09) * k,
    (a02 * b10 - a01 * b11 - a03 * b09) * k,
    (a31 * b05 - a32 * b04 + a33 * b03) * k,
    (a22 * b04 - a21 * b05 - a23 * b03) * k,
    (a12 * b08 - a10 * b11 - a13 * b07) * k,
    (a00 * b11 - a02 * b08 + a03 * b07) * k,
    (a32 * b02 - a30 * b05 - a33 * b01) * k,
    (a20 * b05 - a22 * b02 + a23 * b01) * k,
    (a10 * b10 - a11 * b08 + a13 * b06) * k,
    (a01 * b08 - a00 * b10 - a03 * b06) * k,
    (a30 * b04 - a31 * b02 + a33 * b00) * k,
    (a21 * b02 - a20 * b04 - a23 * b00) * k,
    (a11 * b07 - a10 * b09 - a12 * b06) * k,
    (a00 * b09 - a01 * b07 + a02 * b06) * k,
    (a31 * b01 - a30 * b03 - a32 * b00) * k,
    (a20 * b03 - a21 * b01 + a22 * b00) * k,
  ];
}
