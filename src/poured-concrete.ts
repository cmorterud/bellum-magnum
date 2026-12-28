// Concrete as the pioneers poured it: board by board against a plank mould,
// lift upon lift, then a winter of rain and a summer of shelling. Every plank
// has left its own tone, the arrises are knocked off, damp climbs from the foot
// and runs down from the roof. All of it stays inside the piece's own box.
import type { ArchitectureMesh } from "./architecture-geometry";
import { scatterHash } from "./ground-scatter";
import { flat01, rgb, tile, type P3, type RGB } from "./wall-faces";

export interface Pour {
  tint: string;
  /** Open underneath: a roof or a lintel. */
  raised?: boolean;
  /** Earth and grass left on the roof from when it was hidden, and its colour. */
  turf?: string;
}
const board = 0.3;

export function concreteMesh(w: number, h: number, d: number, seed: number, pour: Pour): ArchitectureMesh {
  const m: ArchitectureMesh = { surface: "fort-concrete", positions: [], normals: [], uvs: [], colors: [], indices: [] },
    base = rgb(pour.tint).map((c) => c ** 2.2) as RGB,
    moss = rgb("#5d6440").map((c) => c ** 2.2) as RGB,
    turf = pour.turf ? (rgb(pour.turf).map((c) => c ** 2.2) as RGB) : base;
  const mixed = (a: RGB, b: RGB, t: number, k: number) => a.map((v, i) => flat01((v + (b[i] - v) * t) * k)) as RGB;
  const face = (p: P3[], n: P3, c: RGB[], uv: (q: P3) => [number, number]) => {
    const k = m.positions.length / 3,
      a = p[1].map((v, i) => v - p[0][i]),
      b = p[2].map((v, i) => v - p[0][i]),
      front = (a[1] * b[2] - a[2] * b[1]) * n[0] + (a[2] * b[0] - a[0] * b[2]) * n[1] + (a[0] * b[1] - a[1] * b[0]) * n[2] > 0;
    p.forEach((q, i) => {
      m.positions.push(...q);
      m.normals.push(...n);
      m.uvs.push(...uv(q));
      m.colors.push(...c[i], 1);
    });
    for (let i = 1; i + 1 < p.length; i++) m.indices.push(k, front ? k + i : k + i + 1, front ? k + i + 1 : k + i);
  };
  const rim: P3[] = [];
  // Round the piece side by side, so that its broken rim closes on itself.
  for (const [s, [length, half, turn]] of (
    [
      [w, d / 2, 0],
      [d, w / 2, 1],
      [w, d / 2, 2],
      [d, w / 2, 3],
    ] as const
  ).entries()) {
    const at = (u: number, y: number, o: number): P3 =>
        turn === 0 ? [u, y, half + o] : turn === 1 ? [half + o, y, -u] : turn === 2 ? [-u, y, -half - o] : [-half - o, y, u],
      n: P3 = turn === 0 ? [0, 0, 1] : turn === 1 ? [1, 0, 0] : turn === 2 ? [0, 0, -1] : [-1, 0, 0],
      columns = Math.max(1, Math.round(length / 0.55)),
      rows = Math.max(1, Math.round(h / board)),
      uv = (q: P3): [number, number] => [(turn % 2 ? q[2] : q[0]) / tile, q[1] / tile];
    // How far the top edge is knocked back at each step along it.
    const chip = (i: number) => {
      const c = scatterHash(seed, s, i, 71);
      return i === 0 || i === columns
        ? 0.05 + scatterHash(seed, i ? (s + 1) % 4 : s, 0, 72) * 0.05
        : c < 0.3
          ? 0.05 + c * 0.25
          : 0.015 + c * 0.02;
    };
    const u = (i: number) => -length / 2 + (i * length) / columns,
      reach = Math.min(0.4, h / 3),
      shade = (i: number, y: number, plank: number): RGB => {
        const streak = scatterHash(seed, s, i, 73),
          under = flat01(1 - (h - y) / (0.5 + streak * 1.6)) * (streak < 0.45 ? 0.32 : 0.12),
          damp = pour.raised ? 0 : flat01(1 - y / (0.45 + streak * 0.3));
        return mixed(base, moss, damp * 0.5 + under * 0.5, (0.9 + plank * 0.24) * (1 - under) * (1 - damp * 0.42));
      };
    for (let r = 0; r < rows; r++) {
      const y0 = (r * h) / rows,
        last = r === rows - 1;
      for (let i = 0; i < columns; i++) {
        // Planks run three or four steps before the next one butts against them.
        const plank = scatterHash(seed + s, r, Math.floor((i + (r % 3)) / 4), 74),
          y1 = ((r + 1) * h) / rows,
          left = last ? h - Math.min(reach, chip(i)) : y1,
          right = last ? h - Math.min(reach, chip(i + 1)) : y1;
        face(
          [at(u(i), y0, 0), at(u(i + 1), y0, 0), at(u(i + 1), right, 0), at(u(i), left, 0)],
          n,
          [shade(i, y0, plank), shade(i + 1, y0, plank), shade(i + 1, y1, plank), shade(i, y1, plank)],
          uv,
        );
        // The dark line where two planks met and the grout ran out.
        if (r)
          face(
            [at(u(i), y0 - 0.005, 0.003), at(u(i + 1), y0 - 0.005, 0.003), at(u(i + 1), y0 + 0.005, 0.003), at(u(i), y0 + 0.005, 0.003)],
            n,
            Array(4).fill(mixed(base, moss, 0.2, 0.5 + scatterHash(seed + s, r, i, 75) * 0.35)),
            uv,
          );
      }
    }
    for (let i = 0; i < columns; i++) {
      const a = Math.min(reach, chip(i)),
        b = Math.min(reach, chip(i + 1)),
        // A corner is knocked back from both of its sides.
        ua = i ? u(i) : u(0) + a,
        ub = i + 1 < columns ? u(i + 1) : u(columns) - b,
        raw = mixed(base, base, 0, 1.25 - (a + b) * 1.5);
      const inner = [at(ua, h, -a), at(ub, h, -b)];
      face([at(u(i), h - a, 0), at(u(i + 1), h - b, 0), inner[1], inner[0]], [n[0] * 0.7, 0.71, n[2] * 0.7], [raw, raw, raw, raw], (q) => [
        (turn % 2 ? q[2] : q[0]) / tile,
        (q[1] + (turn % 2 ? q[0] : q[2])) / tile,
      ]);
      rim.push(inner[0]);
      if (pour.turf)
        // Roots and grass hanging over the edge.
        for (let g = 0; g < 9; g++) {
          const t = u(i) + scatterHash(seed + s, i, g, 76) * (length / columns),
            long = 0.06 + scatterHash(seed + s, i, g, 77) * 0.2,
            wide = 0.005 + scatterHash(seed + s, i, g, 78) * 0.012,
            c = mixed(turf, moss, scatterHash(seed + s, i, g, 79), 1.3);
          if (scatterHash(seed, s * 40 + i, 0, 80) < 0.35) continue;
          face([at(t - wide, h - 0.005, 0.008), at(t + wide, h - 0.005, 0.008), at(t + wide * 0.4, h - long, 0.014)], n, [c, c, c], uv);
        }
    }
  }
  // The top, from its middle out to the broken rim.
  const tone = (i: number, k: number) =>
      mixed(base, turf, pour.turf ? 0.55 + scatterHash(seed, i, k, 81) * 0.45 : 0, 0.92 + scatterHash(seed, i, k, 82) * 0.2),
    over = (q: P3): [number, number] => [q[0] / tile, q[2] / tile],
    ring = rim.map((q): P3 => [q[0] * 0.6, h, q[2] * 0.6]);
  rim.forEach((q, i) => {
    const j = (i + 1) % rim.length;
    face([q, rim[j], ring[j], ring[i]], [0, 1, 0], [tone(i, 0), tone(j, 0), tone(j, 1), tone(i, 1)], over);
    face([ring[i], ring[j], [0, h, 0]], [0, 1, 0], [tone(i, 1), tone(j, 1), tone(0, 2)], over);
  });
  if (pour.raised) {
    const dim = mixed(base, base, 0, 0.55);
    face(
      [
        [-w / 2, 0, -d / 2],
        [w / 2, 0, -d / 2],
        [w / 2, 0, d / 2],
        [-w / 2, 0, d / 2],
      ],
      [0, -1, 0],
      [dim, dim, dim, dim],
      over,
    );
  }
  return m;
}
