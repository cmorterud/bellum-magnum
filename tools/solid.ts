// A thing made of triangles as a solid: how far any point near it is from its
// surface, below nothing inside it. Worked out once on a grid of small cells
// (tools/gun-holds.ts).
export type V = readonly [number, number, number];

const cell = 0.002,
  half: V = [0.1, 0.12, 0.14];

/** The square of the distance to the nearest marked cell, along one line of cells (Felzenszwalb and Huttenlocher). */
function pass(f: Float64Array, n: number, out: Float64Array, v: Int32Array, z: Float64Array) {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    v[++k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    out[q] = (q - v[k]) ** 2 + f[v[k]];
  }
}

export class Solid {
  private readonly n: [number, number, number];
  private readonly from: V;
  private readonly far: Float32Array;
  constructor(triangles: readonly (readonly V[])[], middle: V) {
    this.n = half.map((h) => Math.round((2 * h) / cell) + 1) as [number, number, number];
    this.from = [middle[0] - half[0], middle[1] - half[1], middle[2] - half[2]];
    const inside = this.fill(triangles);
    const outer = this.distances(inside, 1),
      inner = this.distances(inside, 0);
    this.far = outer.map((d, i) => (inside[i] ? 0.5 - inner[i] : d - 0.5) * cell);
  }
  private index(i: number, j: number, k: number) {
    return i + this.n[0] * (j + this.n[1] * k);
  }
  /** A cell is inside when lines through it, along two of the three ways at least, have gone in more often than out. */
  private fill(triangles: readonly (readonly V[])[]) {
    const { n, from } = this,
      votes = new Uint8Array(n[0] * n[1] * n[2]);
    for (let axis = 0; axis < 3; axis++) {
      const u = (axis + 1) % 3,
        v = (axis + 2) % 3,
        lines = new Map<number, [number, number][]>();
      for (const [a, b, c] of triangles) {
        const area = (b[u] - a[u]) * (c[v] - a[v]) - (b[v] - a[v]) * (c[u] - a[u]);
        if (Math.abs(area) < 1e-12) continue;
        // A hair off the middle of the cells, so that no line runs along an edge.
        const low = (k: number) => Math.max(0, Math.ceil((Math.min(a[k], b[k], c[k]) - from[k] - 1.7e-5) / cell)),
          high = (k: number) => Math.min(n[k] - 1, Math.floor((Math.max(a[k], b[k], c[k]) - from[k] - 1.7e-5) / cell));
        for (let i = low(u); i <= high(u); i++)
          for (let j = low(v); j <= high(v); j++) {
            const pu = from[u] + i * cell + 1.7e-5,
              pv = from[v] + j * cell + 1.7e-5;
            const wb = ((pu - a[u]) * (c[v] - a[v]) - (pv - a[v]) * (c[u] - a[u])) / area,
              wc = ((b[u] - a[u]) * (pv - a[v]) - (b[v] - a[v]) * (pu - a[u])) / area;
            if (wb < 0 || wc < 0 || wb + wc > 1) continue;
            const key = i * 4096 + j,
              line = lines.get(key) ?? [];
            line.push([a[axis] + wb * (b[axis] - a[axis]) + wc * (c[axis] - a[axis]), area > 0 ? -1 : 1]);
            lines.set(key, line);
          }
      }
      for (const [key, line] of lines) {
        line.sort((p, q) => p[0] - q[0]);
        const at = [0, 0, 0];
        at[u] = key >> 12;
        at[v] = key & 4095;
        let depth = 0,
          next = 0;
        for (let k = 0; k < n[axis]; k++) {
          const p = from[axis] + k * cell;
          while (next < line.length && line[next][0] < p) depth += line[next++][1];
          if (depth <= 0) continue;
          at[axis] = k;
          votes[this.index(at[0], at[1], at[2])]++;
        }
      }
    }
    return votes.map((v) => (v > 1 ? 1 : 0));
  }
  /** Cells to the nearest one that is (1) or is not (0) inside. */
  private distances(inside: Uint8Array, wanted: 0 | 1) {
    const { n } = this,
      d = new Float64Array(inside.length);
    for (let i = 0; i < d.length; i++) d[i] = inside[i] === wanted ? 0 : 1e9;
    const longest = Math.max(...n),
      f = new Float64Array(longest),
      out = new Float64Array(longest),
      v = new Int32Array(longest),
      z = new Float64Array(longest + 1);
    const step = [1, n[0], n[0] * n[1]];
    for (let axis = 0; axis < 3; axis++) {
      const u = (axis + 1) % 3,
        w = (axis + 2) % 3;
      for (let i = 0; i < n[u]; i++)
        for (let j = 0; j < n[w]; j++) {
          const base = i * step[u] + j * step[w];
          for (let k = 0; k < n[axis]; k++) f[k] = d[base + k * step[axis]];
          pass(f, n[axis], out, v, z);
          for (let k = 0; k < n[axis]; k++) d[base + k * step[axis]] = out[k];
        }
    }
    return Float32Array.from(d, Math.sqrt);
  }
  /** Metres from the surface, below nothing inside. */
  at(p: V): number {
    const { n, from, far } = this,
      g = [0, 1, 2].map((k) => Math.max(0, Math.min(n[k] - 1.001, (p[k] - from[k]) / cell))),
      [i, j, k] = g.map(Math.floor),
      [a, b, c] = [g[0] - i, g[1] - j, g[2] - k];
    let sum = 0;
    for (let s = 0; s < 8; s++)
      sum +=
        far[this.index(i + (s & 1), j + ((s >> 1) & 1), k + (s >> 2))] * (s & 1 ? a : 1 - a) * (s & 2 ? b : 1 - b) * (s & 4 ? c : 1 - c);
    return sum;
  }
  /** The way out of it from here. */
  out(p: V): V {
    const e = 0.004,
      d = [0, 1, 2].map((k) => {
        const step = [0, 0, 0];
        step[k] = e;
        return this.at([p[0] + step[0], p[1] + step[1], p[2] + step[2]]) - this.at([p[0] - step[0], p[1] - step[1], p[2] - step[2]]);
      }),
      l = Math.hypot(...d) || 1;
    return [d[0] / l, d[1] / l, d[2] / l];
  }
  /** Adds a rounded bar: a bone of the other hand. */
  round(a: V, b: V, ra: number, rb: number) {
    const { n, from, far } = this,
      d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1;
    for (let k = 0; k < n[2]; k++)
      for (let j = 0; j < n[1]; j++)
        for (let i = 0; i < n[0]; i++) {
          const p = [from[0] + i * cell - a[0], from[1] + j * cell - a[1], from[2] + k * cell - a[2]],
            t = Math.max(0, Math.min(1, (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / l)),
            away = Math.hypot(p[0] - d[0] * t, p[1] - d[1] * t, p[2] - d[2] * t) - (ra + (rb - ra) * t),
            at = this.index(i, j, k);
          if (away < far[at]) far[at] = away;
        }
  }
}
