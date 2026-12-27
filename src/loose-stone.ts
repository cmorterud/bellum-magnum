// Broken stone in the round, added a lump at a time to a painted mesh: the
// rubble of Fort Vaux, the rocks of the Vosges, a railway's ballast.
import type { ArchitectureMesh } from "./architecture-geometry";
import { lookNoise } from "./battlefield-look";
import { boulderMesh } from "./undergrowth";

export type Painted = { positions: number[]; normals: number[]; colors: number[]; indices: number[] };
const shapes = Array.from({ length: 5 }, (_, i) => i * 3 + 5);
const cuts = new Map<number, ReturnType<typeof boulderMesh>>();
/** Adds one broken lump, `w` by `h` by `d`, sitting in the ground at a point. */
export function addStone(
  out: Painted,
  at: { x: number; y: number; z: number },
  [w, h, d]: [number, number, number],
  yaw: number,
  colour: number[],
  seed: number,
  lone = true,
) {
  const key = shapes[Math.abs(Math.floor(seed)) % shapes.length];
  let rock = cuts.get(key);
  if (!rock) cuts.set(key, (rock = boulderMesh(key)));
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    first = out.positions.length / 3,
    // The mesh holds a stone 0.3 m across and then a smaller one beside it.
    end = lone ? rock.accents.indexOf(1) : rock.shades.length;
  for (let i = 0; i < end; i++) {
    const [x, y, z] = rock.positions.slice(i * 3, i * 3 + 3),
      [nx, ny, nz] = rock.normals.slice(i * 3, i * 3 + 3),
      px = (x / 0.3) * w,
      pz = (z / 0.3) * d,
      qx = nx / w,
      qy = ny / (2 * h),
      qz = nz / d,
      l = Math.hypot(qx, qy, qz) || 1,
      tone = rock.shades[i] * 1.45;
    out.positions.push(at.x + px * c + pz * s, at.y + (y / 0.15) * h, at.z - px * s + pz * c);
    out.normals.push((qx * c + qz * s) / l, qy / l, (-qx * s + qz * c) / l);
    out.colors.push(...colour.map((v) => v * tone), 1);
  }
  for (const i of rock.indices) if (i < end) out.indices.push(first + i);
}

const chance = (seed: number, n: number) => {
  const s = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453;
  return s - Math.floor(s);
};
/** Granite breaking through the turf, filling the box that stops a bullet: a split block with moss on its back, and what has come off it round its foot. */
export function outcropMesh(w: number, h: number, d: number, name: string): ArchitectureMesh {
  const mesh: ArchitectureMesh = { surface: "plaster", positions: [], normals: [], uvs: [], colors: [], indices: [] },
    seed = [...name].reduce((n, c) => (Math.imul(n, 37) + c.charCodeAt(0)) | 0, 5) % 997;
  const block = (cx: number, cz: number, rx: number, rz: number, top: number, key: number, rows: number, cols: number) => {
    // Flat splits: one laid almost level that a man can stand on, steep ones all round, and corners off between them.
    const planes = Array.from({ length: 15 }, (_, i) => {
      const r = chance(seed + key, i),
        rise = i === 0 ? 0.995 : i < 9 ? r * 0.38 - 0.08 : 0.55 + r * 0.25,
        a = i * 2.39996 + chance(seed + key, i + 40) * 0.9,
        flat = Math.sqrt(1 - rise * rise);
      return [Math.cos(a) * flat, rise, Math.sin(a) * flat, i === 0 ? 1 : i < 9 ? 0.76 + r * 0.3 : 1 + chance(seed + key, i + 70) * 0.12];
    });
    const at = (down: number, a: number) => {
      const x = Math.sin(down) * Math.cos(a),
        y = Math.cos(down),
        z = Math.sin(down) * Math.sin(a);
      let r = 9;
      for (const [nx, ny, nz, depth] of planes) {
        const facing = x * nx + y * ny + z * nz;
        if (facing > 0.08) r = Math.min(r, depth / facing);
      }
      r = Math.min(r, 1.4);
      // Weathered: pitted all over, with a couple of beds running through.
      const px = x * r * rx,
        py = y * r * top,
        pz = z * r * rz,
        rough = lookNoise(px * 2.3 + pz * 1.1 + seed + 50, py * 3.1 + pz * 1.7 + 50, 256) - 0.5,
        bed = Math.max(0, 1 - Math.abs(((py * 1.9 + px * 0.25 + 9 + chance(seed, 3)) % 1) - 0.5) * 9),
        k = 1 + rough * 0.075 - bed * 0.045 * Math.sin(down);
      return [cx + px * k, py * (1 + rough * 0.03), cz + pz * k];
    };
    const deepest = Math.PI * 0.56,
      points = Array.from({ length: rows + 1 }, (_, row) =>
        Array.from({ length: cols }, (_, col) => at((row / rows) * deepest, ((col + (row % 2) * 0.5) / cols) * Math.PI * 2)),
      );
    // Broken faces, not a skin: every facet has its own light, and its own side of the grain.
    const facet = (...corners: number[][]) => {
      const [p, q, r] = corners,
        u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
        v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(...n);
      if (l < 1e-9) return;
      n = n.map((c) => c / l);
      const [ax, ay, az] = n.map(Math.abs),
        own = 0.94 + chance(seed + key, p[0] * 31 + p[1] * 17) * 0.12;
      for (const c of corners) {
        const patch =
            lookNoise(c[0] * 1.7 + seed, c[2] * 1.7 + seed, 256) + lookNoise(c[0] * 7 + seed, c[2] * 7 + c[1] * 5 + seed, 256) * 0.5,
          moss = Math.max(0, Math.min(1, (n[1] - 0.5) * 3)) * Math.max(0, Math.min(1, (patch - 0.6) * 5)) * 0.85,
          lichen = Math.max(0, Math.min(1, (lookNoise(c[0] * 5 + 90, c[1] * 5 + c[2] * 5 + 90, 256) - 0.66) * 7)),
          foot = 0.45 + 0.55 * Math.max(0, Math.min(1, c[1] / (h * 0.4))),
          tone = foot * (0.75 + patch * 0.3) * own,
          stone = [0.235 + lichen * 0.12, 0.225 + lichen * 0.125, 0.2 + lichen * 0.08],
          green = [0.1, 0.13, 0.045];
        mesh.indices.push(mesh.positions.length / 3);
        mesh.positions.push(c[0], c[1], c[2]);
        mesh.normals.push(...n);
        mesh.colors.push(...stone.map((k, i) => (k + (green[i] - k) * moss) * tone), 1);
        if (ay > ax && ay > az) mesh.uvs.push(c[0] / 1.7, c[2] / 1.7);
        else if (ax > az) mesh.uvs.push(c[2] / 1.7, c[1] / 1.7);
        else mesh.uvs.push(c[0] / 1.7, c[1] / 1.7);
      }
    };
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++) {
        const on = (col + 1) % cols,
          [i, i1, j, j1] = [points[row][col], points[row][on], points[row + 1][col], points[row + 1][on]];
        if (row % 2) {
          facet(i, i1, j1);
          facet(i, j1, j);
        } else {
          if (row) facet(i, i1, j);
          facet(i1, j1, j);
        }
      }
  };
  // The block has parted along a joint: the greater piece, and a lower one leaning off its end.
  const end = chance(seed, 31) < 0.5 ? -1 : 1;
  block(-end * w * 0.1, 0, w * 0.44, d * 0.54, h, 1, 14, 34);
  block(end * w * 0.36, d * (chance(seed, 32) - 0.5) * 0.3, w * 0.24, d * 0.42, h * (0.45 + chance(seed, 33) * 0.25), 2, 10, 22);
  for (let i = 0; i < 3; i++) {
    const a = chance(seed, i + 11) * 6.28,
      size = 0.045 + chance(seed, i + 21) * 0.06;
    block(Math.cos(a) * w * 0.66, Math.sin(a) * d * 0.78, w * size, w * size * 0.8, h * size * 1.7, i + 3, 5, 11);
  }
  return mesh;
}
