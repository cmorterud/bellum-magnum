import { coastDistance, type MapDefinition } from "./map";
import { lookNoise } from "./battlefield-look";

export const coastalRules = { seaLevel: 0.35 };
type Point = [number, number, number];
export type CoastMesh = { positions: number[]; normals: number[]; uvs: number[]; colors: number[]; indices: number[] };
const empty = (): CoastMesh => ({ positions: [], normals: [], uvs: [], colors: [], indices: [] });
const sample = (i: number) => {
  const n = Math.sin(i * 127.1 + 43.7) * 43758.5453;
  return n - Math.floor(n);
};
function stations(map: MapDefinition) {
  const coast = map.coast ?? [],
    points: { x: number; z: number; nx: number; nz: number; end?: boolean }[] = [];
  const area = coast.reduce((n, p, i) => n + p.x * coast[(i + 1) % coast.length].z - coast[(i + 1) % coast.length].x * p.z, 0);
  const normals = coast.map((p, i) => {
    const next = coast[(i + 1) % coast.length],
      dx = next.x - p.x,
      dz = next.z - p.z,
      n = Math.hypot(dx, dz) || 1,
      sign = area > 0 ? 1 : -1;
    return { x: (-dz / n) * sign, z: (dx / n) * sign };
  });
  const corners = coast.map((_, i) => {
    const a = normals[i],
      b = normals[(i + coast.length - 1) % coast.length],
      n = Math.hypot(a.x + b.x, a.z + b.z) || 1;
    return { x: (a.x + b.x) / n, z: (a.z + b.z) / n };
  });
  const outside = (p: { x: number; z: number }) => Math.abs(p.x) > map.width / 2 || Math.abs(p.z) > map.depth / 2;
  for (let i = 0; i < coast.length; i++) {
    const a = coast[i],
      b = coast[(i + 1) % coast.length];
    // A coastline may close beyond the terrain; nothing is drawn out there.
    if (outside(a) && outside(b)) continue;
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 3.5));
    for (let j = 0; j < n; j++) {
      const t = j / n,
        nx = corners[i].x * (1 - t) + corners[(i + 1) % coast.length].x * t,
        nz = corners[i].z * (1 - t) + corners[(i + 1) % coast.length].z * t,
        length = Math.hypot(nx, nz) || 1;
      points.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, nx: nx / length, nz: nz / length });
    }
    // Where the next stretch is skipped, finish this one at its end point and break the chain.
    const c = coast[(i + 2) % coast.length];
    if (outside(b) && outside(c)) {
      const k = (i + 1) % coast.length;
      points.push({ x: b.x, z: b.z, nx: corners[k].x, nz: corners[k].z, end: true });
    }
  }
  return points;
}
function triangle(mesh: CoastMesh, a: Point, b: Point, c: Point, tint: number[], alpha = [1, 1, 1]) {
  const u = b.map((v, i) => v - a[i]),
    v = c.map((v, i) => v - a[i]);
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
    length = Math.hypot(...n);
  if (length < 1e-8) return;
  const index = mesh.positions.length / 3,
    vertical = Math.abs(n[1]) / length < 0.5;
  for (const [i, p] of [a, b, c].entries()) {
    mesh.positions.push(...p);
    mesh.normals.push(...n.map((v) => v / length));
    mesh.uvs.push((vertical ? (Math.abs(n[0]) > Math.abs(n[2]) ? p[2] : p[0]) : p[0]) * 0.625, (vertical ? p[1] : p[2]) * 0.625);
    mesh.colors.push(...tint, alpha[i]);
  }
  mesh.indices.push(index, index + 1, index + 2);
}
// Broken, feathered patches of wash along the waterline rather than a solid
// white outline, merged into one mesh.
export function coastalFoam(map: MapDefinition): CoastMesh {
  const foam = empty(),
    points = stations(map),
    sea = coastalRules.seaLevel;
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length];
    if (a.end || i % 3 === 1) continue;
    const x = (a.x + b.x) / 2 - a.nx * (3.4 + sample(i) * 0.8),
      z = (a.z + b.z) / 2 - a.nz * (3.4 + sample(i) * 0.8);
    if (coastDistance(x, z, map) >= -0.35) continue;
    const dx = b.x - a.x,
      dz = b.z - a.z,
      len = Math.hypot(dx, dz) || 1,
      along = 0.7 + sample(i + 2) * 0.75,
      across = 0.25 + sample(i + 3) * 0.32;
    const center: Point = [x, sea + 0.018, z];
    const corners: Point[] = [
      [-1, -1],
      [-1, 1],
      [1, 1],
      [1, -1],
    ].map(([u, v]) => [x + (dx / len) * u * along + a.nx * v * across, sea + 0.018, z + (dz / len) * u * along + a.nz * v * across]);
    for (let j = 0; j < 4; j++) triangle(foam, center, corners[j], corners[(j + 1) % 4], [0.83, 0.87, 0.78], [0.75, 0, 0]);
  }
  return foam;
}
export function coastalWaterNormals(size = 256) {
  const pixels = new Uint8Array(size * size * 4),
    heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size;
      heights[y * size + x] =
        Math.sin((u * 7 + v * 3) * Math.PI * 2) * 0.45 +
        Math.sin((u * 3 - v * 5) * Math.PI * 2) * 0.18 +
        lookNoise(u * 16, v * 16, 16) * 0.08;
    }
  const at = (x: number, y: number) => heights[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * 0.6,
        dy = (at(x, y - 1) - at(x, y + 1)) * 0.6,
        len = Math.hypot(dx, dy, 1);
      pixels.set([((dx / len) * 0.5 + 0.5) * 255, ((dy / len) * 0.5 + 0.5) * 255, ((1 / len) * 0.5 + 0.5) * 255, 255], (y * size + x) * 4);
    }
  return pixels;
}
