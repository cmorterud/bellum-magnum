import type { V3 } from "./engine/vec";
import type { TimberSlide } from "./timber-slides";
import { Builder, type CampMesh } from "./painted-builder";

// The timber slides (src/timber-slides.ts) and their sledges, as painted
// meshes: two rails of barked logs over sleepers, trestles where the track
// leaves the ground, cribs of stacked logs where it is chest high. The solid
// parts stand inside the boxes the map keeps for them. Presentation only.

type P3 = [number, number, number];
const bark = ["#5d4a35", "#66523b", "#544330"],
  worn = "#a58a62",
  cut = "#b99a6c",
  plank = ["#8b7350", "#7e6847", "#957c57"];
const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
};
/** Half the distance between the rails. */
const gauge = 0.42;

function log(b: Builder, from: P3, to: P3, radius: number, hex: string, sides = 6) {
  const d: P3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]],
    length = Math.hypot(...d);
  if (length < 0.05) return;
  b.frustum(from, [d[0] / length, d[1] / length, d[2] / length], radius, radius * 0.92, length, sides, hex);
}

/** One slide's track; `ground` gives the height of the turf. */
export function slideTrack(slide: TimberSlide, ground: (x: number, z: number) => number): CampMesh {
  const b = new Builder(),
    pts = slide.points;
  const at = (p: V3, side: number, drop: number, next: V3): P3 => {
    const l = Math.hypot(next.x - p.x, next.z - p.z) || 1;
    return [p.x + (-(next.z - p.z) / l) * side, p.y - drop, p.z + ((next.x - p.x) / l) * side];
  };
  // Each point's own heading: the way from the one before it to the one after.
  const ahead = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)],
      c = pts[Math.min(pts.length - 1, i + 1)];
    return { x: p.x + c.x - a.x, y: p.y, z: p.z + c.z - a.z };
  });
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i],
      next = ahead[i],
      salt = i * 7.3 + slide.id.length;
    if (i + 1 < pts.length)
      for (const s of [-1, 1]) {
        // The rail, its top worn pale by the runners.
        log(b, at(p, s * gauge, 0.09, next), at(pts[i + 1], s * gauge, 0.09, ahead[i + 1]), 0.1, bark[(i >> 1) % 3], 7);
        log(b, at(p, s * gauge, 0.012, next), at(pts[i + 1], s * gauge, 0.012, ahead[i + 1]), 0.035, worn, 4);
      }
    // Sleepers under the rails, a pace apart; the woodcutters braced their heels on them.
    if (i + 1 < pts.length)
      for (const t of [0, 0.5]) {
        const q = pts[i + 1],
          m = { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t },
          way = { x: m.x + next.x - p.x, y: m.y, z: m.z + next.z - p.z },
          reach = 0.68 + 0.14 * hash(salt + t);
        log(b, at(m, -reach, 0.22, way), at(m, reach, 0.22, way), 0.065, plank[(i + (t ? 1 : 0)) % 3], 5);
      }
    const foot = ground(p.x, p.z),
      high = p.y - foot;
    if (high < 0.8 || i + 1 === pts.length) continue;
    if (high < 2.4) {
      // A crib: logs laid crosswise, two and two, up to the track.
      const l = Math.hypot(next.x - p.x, next.z - p.z) || 1,
        f = { x: (next.x - p.x) / l, z: (next.z - p.z) / l };
      for (let y = foot - 0.1, k = 0; y < p.y - 0.3; y += 0.2, k++)
        for (const s of [-1, 1]) {
          const along = k % 2 === 0,
            o = s * 0.48,
            c: P3 = along ? [p.x - f.z * o, y + 0.1, p.z + f.x * o] : [p.x + f.x * o, y + 0.1, p.z + f.z * o],
            d = along ? f : { x: -f.z, z: f.x };
          log(b, [c[0] - d.x * 0.68, c[1], c[2] - d.z * 0.68], [c[0] + d.x * 0.68, c[1], c[2] + d.z * 0.68], 0.1, bark[(k + i) % 3]);
        }
      continue;
    }
    if (i % 3) continue;
    // A trestle: two legs spread at the foot, a cap under the sleepers, cross braces and a mudsill.
    const spread = 0.62 + 0.13 * high,
      top = [-1, 1].map((s) => at(p, s * 0.5, 0.32, next)),
      toe = [-1, 1].map((s) => {
        const q = at(p, s * spread, 0, next);
        return [q[0], ground(q[0], q[2]) - 0.15, q[2]] as P3;
      });
    const between = (k: 0 | 1, t: number): P3 => [
      toe[k][0] + (top[k][0] - toe[k][0]) * t,
      toe[k][1] + (top[k][1] - toe[k][1]) * t,
      toe[k][2] + (top[k][2] - toe[k][2]) * t,
    ];
    for (const k of [0, 1] as const) log(b, toe[k], top[k], 0.13, bark[(i + k) % 3], 7);
    log(b, at(p, -0.85, 0.34, next), at(p, 0.85, 0.34, next), 0.12, bark[2], 7);
    for (let t = 0.12; t < 0.8; t += 2.1 / high) {
      const to = Math.min(0.92, t + 1.9 / high);
      log(b, between(0, t), between(1, to), 0.055, plank[1], 5);
      log(b, between(1, t), between(0, to), 0.055, plank[2], 5);
      log(b, between(0, t), between(1, t), 0.07, plank[0], 5);
    }
  }
  // The head: a staging of planks to step off, and bolts of cut timber beside it.
  const [p, q] = pts,
    l = Math.hypot(q.x - p.x, q.z - p.z) || 1,
    f = { x: (q.x - p.x) / l, z: (q.z - p.z) / l },
    yaw = Math.atan2(-f.x, -f.z);
  for (let k = 0; k < 6; k++)
    b.box(p.x - f.x * (0.3 + k * 0.34), p.y - 0.27, p.z - f.z * (0.3 + k * 0.34), 1.9, 0.09, 0.3, plank[k % 3], yaw);
  for (const [k, [side, up]] of (
    [
      [1.7, 0],
      [2.1, 0],
      [1.9, 0.33],
    ] as const
  ).entries()) {
    const c = { x: p.x - f.z * side - f.x * 0.9, z: p.z + f.x * side - f.z * 0.9 },
      y = ground(c.x, c.z) + 0.17 + up;
    log(b, [c.x - f.x, y, c.z - f.z], [c.x + f.x, y, c.z + f.z], 0.19, bark[k]);
    for (const s of [-1, 1]) b.frustum([c.x + f.x * s, y, c.z + f.z * s], [f.x * s, 0, f.z * s], 0.16, 0.15, 0.02, 8, cut);
  }
  return b.mesh;
}

/**
 * A schlitte, runners on y = 0 and running toward -z: two ash runners that
 * curl up in front into the horns the woodcutter steers by, and a slatted bed.
 */
export function sledge(): CampMesh {
  const b = new Builder();
  for (const s of [-1, 1]) {
    const x = s * 0.36;
    b.box(x, 0, 0.1, 0.06, 0.1, 1.5, plank[0]);
    // The horn: up and forward, then a little out.
    log(b, [x, 0.05, -0.62], [x, 0.3, -0.92], 0.035, plank[1]);
    log(b, [x, 0.3, -0.92], [x * 1.04, 0.86, -1.0], 0.032, plank[2]);
    for (const z of [-0.45, 0.1, 0.65]) b.box(x, 0.1, z, 0.06, 0.14, 0.07, plank[1]);
    b.box(x, 0.22, 0.1, 0.07, 0.05, 1.35, plank[2]);
  }
  for (let k = 0; k < 7; k++) b.box(0, 0.255, -0.5 + k * 0.2, 0.8, 0.025, 0.13, plank[k % 3]);
  b.box(0, 0.24, -0.6, 0.86, 0.06, 0.08, bark[0]);
  // A coil of rope lashed at the tail.
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2,
      c = ((k + 1) / 8) * Math.PI * 2;
    log(b, [Math.cos(a) * 0.13, 0.31, 0.66 + Math.sin(a) * 0.1], [Math.cos(c) * 0.13, 0.31, 0.66 + Math.sin(c) * 0.1], 0.022, "#b8a273", 4);
  }
  return b.mesh;
}
