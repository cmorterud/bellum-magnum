import { lookNoise } from "./battlefield-look";
export type ArchitecturalTexture = "stone" | "brick" | "slate" | "tiles" | "fabric" | "iron" | "limewash" | "fort-stone" | "fort-concrete";
export const architecturalTextures: ArchitecturalTexture[] = [
  "stone",
  "brick",
  "slate",
  "tiles",
  "fabric",
  "iron",
  "limewash",
  "fort-stone",
  "fort-concrete",
];

// Shared 1.6 m material tiles, sampled in meters by architectural meshes.
export function architecturePixels(kind: ArchitecturalTexture, size = 256) {
  const diffuse = new Uint8Array(size * size * 4),
    normal = new Uint8Array(diffuse.length),
    gloss = new Uint8Array(diffuse.length);
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size,
        grain = lookNoise(u * 128, v * 128, 128),
        weather = lookNoise(u * 8, v * 8, 8);
      const roof = kind === "slate" || kind === "tiles",
        brick = kind === "brick";
      const rows = roof ? 10 : brick ? 12 : 5,
        cols = roof ? 8 : brick ? 5 : 4,
        row = Math.floor(v * rows);
      const bx = (u * cols + (row % 2) * 0.5) % 1,
        by = (v * rows) % 1;
      const joint = bx < 0.025 || by < 0.045;
      const block = lookNoise(Math.floor(u * cols + (row % 2) * 0.5) * 2, Math.floor(v * rows) * 2, 40);
      let h = joint ? 0.05 : 0.58 + grain * 0.08 + weather * 0.1;
      let tone = joint ? 0.37 : 0.67 + block * 0.15 + grain * 0.09 - weather * 0.08;
      if (roof) {
        h = joint ? 0.06 : 0.55 + by * 0.2 + grain * 0.04;
        tone = joint ? 0.28 : 0.66 + block * 0.13 + grain * 0.08;
      }
      if (kind === "tiles") h += Math.sin(bx * Math.PI) * 0.16;
      if (kind === "fabric") {
        h = 0.3 + (x % 4 < 2 ? 0.07 : 0) + (y % 4 < 2 ? 0.07 : 0) + grain * 0.12;
        tone = 0.76 + grain * 0.12 - weather * 0.04;
      }
      if (kind === "iron") {
        h = grain * 0.12;
        tone = 0.56 + grain * 0.15 - weather * 0.1;
      }
      if (kind === "limewash") {
        const trowel = lookNoise(u * 22, v * 22, 22),
          stain = lookNoise(u * 3, v * 3, 3);
        const crack = Math.max(0, 1 - Math.abs(Math.sin(u * Math.PI * 14 + weather * 7 + Math.sin(v * Math.PI * 8))) / 0.035);
        h = 0.5 + grain * 0.025 + trowel * 0.035 - crack * 0.045;
        tone = 0.83 + grain * 0.04 + trowel * 0.03 - stain * 0.035 - crack * 0.045;
      }
      if (kind === "fort-stone") {
        const courses = v * 5 + (lookNoise(u * 12, v * 12, 12) - 0.5) * 0.25;
        const course = Math.floor(courses);
        const phase = lookNoise(course, 4, 5);
        const stones = u * 5 + phase + (lookNoise(u * 18, v * 18, 18) - 0.5) * 0.22;
        const edge = (n: number) => Math.abs(n - Math.round(n));
        const mortar = Math.min(1, Math.min(edge(courses), edge(stones)) / 0.065);
        const shade = lookNoise(Math.floor(stones), course, 5);
        h = 0.24 + mortar * (0.25 + grain * 0.11 + weather * 0.14);
        tone = 0.38 + mortar * (0.17 + shade * 0.15 + grain * 0.15 - weather * 0.12);
      }
      if (kind === "fort-concrete") {
        const streak = lookNoise(u * 24, v * 6, 24),
          seepage = lookNoise(u * 4, v * 4, 4);
        const pores = Math.max(0, lookNoise(u * 92, v * 92, 92) - 0.74) * 3;
        h = 0.51 + grain * 0.08 + weather * 0.09 - pores * 0.2;
        tone = 0.81 + grain * 0.12 - streak * 0.12 - seepage * 0.23 - pores * 0.15;
      }
      const i = (y * size + x) * 4;
      diffuse.set(
        [tone * 255, tone * (brick ? 208 : kind === "tiles" ? 224 : 249), tone * (brick ? 175 : kind === "tiles" ? 199 : 240), 255],
        i,
      );
      heights[y * size + x] = h;
      const shine = kind === "iron" ? 85 : roof ? 26 : kind === "fabric" ? 5 : 12;
      gloss.set([shine, shine, shine, 255], i);
    }
  const at = (x: number, y: number) => heights[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * 0.8,
        dy = (at(x, y - 1) - at(x, y + 1)) * 0.8,
        length = Math.hypot(dx, dy, 1);
      normal.set(
        [((dx / length) * 0.5 + 0.5) * 255, ((dy / length) * 0.5 + 0.5) * 255, ((1 / length) * 0.5 + 0.5) * 255, 255],
        (y * size + x) * 4,
      );
    }
  return { diffuse, normal, gloss };
}

export function cisternWaterNormals(size = 128) {
  const height = (x: number, y: number) =>
    lookNoise((x * 12) / size, (y * 12) / size, 12) * 0.65 + lookNoise(((x + y) * 6) / size, ((y - x) * 6) / size, 6) * 0.35;
  const normals = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const nx = height(x - 1, y) - height(x + 1, y),
        ny = height(x, y - 1) - height(x, y + 1);
      const length = Math.hypot(nx, ny, 1);
      normals.set([128 + (127 * nx) / length, 128 + (127 * ny) / length, 128 + 127 / length, 255], (y * size + x) * 4);
    }
  return normals;
}
