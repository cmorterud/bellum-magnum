// What grows and lies under trees, close to: arching ferns, broad-leaved
// sprigs and drifts of fallen leaf. Each is a small mesh of single sheets
// about its own foot, coloured in its vertices: the scatter ring round the
// player draws them by the hundred (src/ground-scatter.ts), and the ferns
// placed about the woods are the same plant (src/forest-geometry.ts).
export interface PlantMesh {
  positions: number[];
  normals: number[];
  /** Light and dark over the plant, a multiplier for its colour. */
  shades: number[];
  /** Which of the kind's two colours each vertex takes: 0 main, 1 accent. */
  accents: number[];
  indices: number[];
}
type P = [number, number, number];

const random = (seed: number, i: number) => {
  const n = Math.sin(seed * 57.31 + i * 113.7) * 43758.5453;
  return n - Math.floor(n);
};

class Sheets implements PlantMesh {
  positions: number[] = [];
  normals: number[] = [];
  shades: number[] = [];
  accents: number[] = [];
  indices: number[] = [];
  vertex(p: P, n: P, shade: number, accent = 0) {
    const l = Math.hypot(...n) || 1;
    this.positions.push(...p);
    this.normals.push(n[0] / l, n[1] / l, n[2] / l);
    this.shades.push(shade);
    this.accents.push(accent);
    return this.shades.length - 1;
  }
}

/**
 * Bracken: fronds arching out of one crown, each a rib with leaflets down both
 * sides, longest near its foot and none at the tip. Reaches about half a
 * metre out and 0.7 up at scale 1.
 */
export function fernMesh(seed = 1, fronds = 7, leaflets = 7): PlantMesh {
  const m = new Sheets();
  for (let f = 0; f < fronds; f++) {
    const angle = f * 2.39996 + seed,
      reach = 0.5 + random(seed, f) * 0.22,
      height = 0.42 + random(seed, f + 10) * 0.36,
      dry = random(seed, f + 20) < 0.2 ? 1 : 0,
      dx = Math.cos(angle),
      dz = Math.sin(angle);
    // Rises steeply from the crown, then bows over under its own weight.
    const rib = (t: number): P => [dx * reach * t ** 1.3, height * Math.sin(Math.min(1, t * 1.12) * Math.PI * 0.62), dz * reach * t ** 1.3];
    // A bare stalk first.
    const a = rib(0),
      b = rib(0.12),
      foot = m.vertex(a, [dx, 0.6, dz], 0.45, dry),
      foot2 = m.vertex([a[0] - dz * 0.012, 0, a[2] + dx * 0.012], [dx, 0.6, dz], 0.45, dry),
      neck = m.vertex(b, [dx, 0.6, dz], 0.6, dry);
    m.indices.push(foot, foot2, neck);
    for (let i = 0; i < leaflets; i++) {
      const t = 0.1 + (i / leaflets) * 0.9,
        p = rib(t),
        q = rib(Math.min(1, t + 0.9 / leaflets)),
        wide = 0.2 * Math.sin(Math.PI * Math.min(1, 0.32 + (1 - t) * 0.62)) * (1 - t) ** 0.55 + 0.008,
        shade = 0.72 + t * 0.4;
      for (const side of [-1, 1]) {
        // Swept forward and drooping, so the frond has a zigzag edge and a keel.
        const tip: P = [q[0] - dz * side * wide + dx * wide * 0.35, q[1] - wide * 0.32, q[2] + dx * side * wide + dz * wide * 0.35];
        const up: P = [-dz * side * 0.35 + dx * 0.25, 1, dx * side * 0.35 + dz * 0.25],
          i0 = m.vertex(p, up, shade * 0.86, dry),
          i1 = m.vertex(q, up, shade, dry),
          i2 = m.vertex(tip, up, shade * 1.18, dry);
        m.indices.push(i0, i1, i2);
      }
    }
  }
  return m;
}

/** Nettle, dog's mercury and young beech: stems with pairs of pointed leaves. */
export function sprigMesh(seed = 2, stems = 4): PlantMesh {
  const m = new Sheets();
  for (let s = 0; s < stems; s++) {
    const around = s * 2.39996 + seed,
      out = 0.05 + random(seed, s) * 0.17,
      x = Math.cos(around) * out,
      z = Math.sin(around) * out,
      height = 0.24 + random(seed, s + 5) * 0.26,
      lean: P = [Math.cos(around) * 0.09, 0, Math.sin(around) * 0.09];
    const at = (t: number): P => [x + lean[0] * t, height * t, z + lean[2] * t];
    const root = m.vertex([x - 0.006, 0, z], [0, 1, 0], 0.5),
      root2 = m.vertex([x + 0.006, 0, z], [0, 1, 0], 0.5),
      top = m.vertex(at(1), [0, 1, 0], 0.7);
    m.indices.push(root, root2, top);
    for (let k = 0; k < 4; k++) {
      const t = 0.38 + k * 0.2,
        p = at(Math.min(1, t)),
        length = 0.13 * (1 - k * 0.17),
        turn = k * (Math.PI / 2) + around;
      for (const half of [0, Math.PI]) {
        const a = turn + half,
          dx = Math.cos(a),
          dz = Math.sin(a),
          mid: P = [p[0] + dx * length * 0.45, p[1] + 0.018, p[2] + dz * length * 0.45],
          tip: P = [p[0] + dx * length, p[1] - 0.03, p[2] + dz * length],
          wide = length * 0.3,
          shade = 0.78 + k * 0.12,
          accent = random(seed, s * 9 + k) < 0.12 ? 1 : 0;
        const i0 = m.vertex(p, [dx * 0.2, 1, dz * 0.2], shade * 0.8, accent),
          i1 = m.vertex([mid[0] - dz * wide, mid[1], mid[2] + dx * wide], [-dz * 0.4, 1, dx * 0.4], shade * 1.1, accent),
          i2 = m.vertex(tip, [dx * 0.5, 1, dz * 0.5], shade, accent),
          i3 = m.vertex([mid[0] + dz * wide, mid[1], mid[2] - dx * wide], [dz * 0.4, 1, -dx * 0.4], shade * 0.9, accent);
        m.indices.push(i0, i1, i2, i0, i2, i3);
      }
    }
  }
  return m;
}

/** A drift of dead leaves, each curled its own way, and a twig or two among them. */
export function leafLitterMesh(seed = 3, leaves = 18): PlantMesh {
  const m = new Sheets();
  for (let i = 0; i < leaves; i++) {
    const around = i * 2.39996,
      out = 0.46 * Math.sqrt((i + 0.4) / leaves),
      x = Math.cos(around) * out,
      z = Math.sin(around) * out,
      a = random(seed, i) * Math.PI * 2,
      length = 0.032 + random(seed, i + 20) * 0.026,
      wide = length * (0.5 + random(seed, i + 40) * 0.2),
      dx = Math.cos(a),
      dz = Math.sin(a),
      curl = 0.008 + random(seed, i + 60) * 0.022,
      y = 0.008 + random(seed, i + 80) * 0.012,
      shade = 0.6 + random(seed, i + 100) * 0.65,
      accent = random(seed, i + 120) < 0.4 ? 1 : 0;
    const i0 = m.vertex([x - dx * length, y + curl, z - dz * length], [-dx * 0.5, 1, -dz * 0.5], shade, accent),
      i1 = m.vertex([x - dz * wide, y, z + dx * wide], [0, 1, 0], shade * 0.9, accent),
      i2 = m.vertex([x + dx * length, y + curl * 0.8, z + dz * length], [dx * 0.5, 1, dz * 0.5], shade * 1.1, accent),
      i3 = m.vertex([x + dz * wide, y + curl * 0.5, z - dx * wide], [0, 1, 0], shade, accent);
    m.indices.push(i0, i1, i2, i0, i2, i3);
  }
  for (let i = 0; i < 2; i++) {
    const a = random(seed, i + 140) * Math.PI * 2,
      x = (random(seed, i + 150) - 0.5) * 0.5,
      z = (random(seed, i + 160) - 0.5) * 0.5,
      dx = Math.cos(a) * 0.13,
      dz = Math.sin(a) * 0.13;
    const i0 = m.vertex([x - dx, 0.012, z - dz], [0, 1, 0], 0.4),
      i1 = m.vertex([x + dx, 0.03, z + dz], [0, 1, 0], 0.5),
      i2 = m.vertex([x + dz * 0.05, 0.02, z - dx * 0.05], [0, 1, 0], 0.4);
    m.indices.push(i0, i1, i2);
  }
  return m;
}

/** A boulder split along its own planes and half sunk in the slope, about 0.3 m across at scale 1, a smaller one beside it. */
export function boulderMesh(seed = 5): PlantMesh {
  const m = new Sheets();
  for (const [cx, cz, size, key] of [
    [0, 0, 0.15, 0],
    [0.17, 0.09, 0.065, 40],
  ]) {
    // Each plane cuts the ball at its own depth; the flat faces between are the rock's.
    const planes = Array.from({ length: 9 }, (_, i) => {
      const h = i === 0 ? 0.96 : random(seed, key + i) * 1.1 - 0.25,
        a = i * 2.39996 + random(seed, key + i + 20),
        r = Math.sqrt(Math.max(0, 1 - h * h));
      return { n: [Math.cos(a) * r, h, Math.sin(a) * r] as P, depth: i === 0 ? 0.6 : 0.72 + random(seed, key + i + 30) * 0.25 };
    });
    const at = (row: number, col: number): P => {
      const down = (row / 5) * 2,
        a = (col / 11) * Math.PI * 2,
        d: P = [Math.sin(down) * Math.cos(a), Math.cos(down), Math.sin(down) * Math.sin(a)];
      let r = 1;
      for (const { n, depth } of planes) {
        const facing = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
        if (facing > 0.1) r = Math.min(r, depth / facing);
      }
      return [cx + d[0] * r * size * 1.15, d[1] * r * size, cz + d[2] * r * size * 0.9];
    };
    const face = (a: P, b: P, c: P, id: number) => {
      const u: P = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        v: P = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
        n: P = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      if (Math.hypot(...n) < 1e-9) return;
      const shade = 0.66 + (random(seed, id) - 0.5) * 0.06,
        // Paler where it sits in the weather, earthy at the foot.
        tone = (p: P) => shade * (0.72 + 0.4 * Math.max(0, Math.min(1, p[1] / size + 0.3)));
      m.indices.push(m.vertex(a, n, tone(a), key ? 1 : 0), m.vertex(b, n, tone(b), key ? 1 : 0), m.vertex(c, n, tone(c), key ? 1 : 0));
    };
    for (let row = 0; row < 5; row++)
      for (let col = 0; col < 11; col++) {
        const [a, b, c, d] = [at(row, col), at(row, col + 1), at(row + 1, col), at(row + 1, col + 1)];
        if (row) face(a, b, c, row * 11 + col);
        face(b, d, c, row * 11 + col);
      }
  }
  return m;
}
