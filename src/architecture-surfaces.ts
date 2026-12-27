import { lookNoise } from "./battlefield-look";
/** Texels on a side of the shared 1.6 m tile: about 320 a metre. */
export const architectureSize = 512;
export type ArchitecturalTexture =
  "stone" | "brick" | "slate" | "tiles" | "fabric" | "iron" | "limewash" | "glass" | "fort-stone" | "fort-concrete";
export const architecturalTextures: ArchitecturalTexture[] = [
  "stone",
  "brick",
  "slate",
  "tiles",
  "fabric",
  "iron",
  "limewash",
  "glass",
  "fort-stone",
  "fort-concrete",
];

const fract = (n: number) => n - Math.floor(n);
const cellHash = (x: number, y: number) => fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
type RGB = [number, number, number];
const mix3 = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// Fired brick runs from salmon to dull clinker; each brick draws one. Kept close,
// so a wall reads as one colour with life in it rather than a patchwork.
const brickClays: RGB[] = [
  [0.96, 0.82, 0.73],
  [0.9, 0.75, 0.67],
  [1.0, 0.87, 0.77],
  [0.84, 0.71, 0.66],
  [0.77, 0.65, 0.6],
  [0.94, 0.79, 0.69],
];

// A running-bond course pattern: which unit, where in it, and how near its edge.
function bond(u: number, v: number, rows: number, cols: number, wobble: number) {
  const row = Math.floor(v * rows),
    shift = row % 2 ? 0.5 : 0,
    unit = Math.floor(u * cols + shift),
    bx = fract(u * cols + shift),
    by = fract(v * rows),
    // Aspect so the edge distance is in the same units both ways.
    edge = Math.min(Math.min(bx, 1 - bx) * (rows / cols) * 1.0, Math.min(by, 1 - by)) + (wobble - 0.5) * 0.04;
  return { row, unit, bx, by, edge };
}

/**
 * One texel: relief, linear-ish colour (0..1, the material tint multiplies
 * it) and shine. u, v run 0..1 over the shared 1.6 m tile.
 */
function architectureTexel(kind: ArchitecturalTexture, x: number, y: number, u: number, v: number): { h: number; rgb: RGB; shine: number } {
  const grain = lookNoise(u * 128, v * 128, 128),
    fine = cellHash(x * 0.37, y * 0.71),
    weather = lookNoise(u * 8, v * 8, 8),
    wobble = lookNoise(u * 64, v * 64, 64);
  if (kind === "brick" || kind === "limewash") {
    const b = bond(u, v, 20, 7, wobble);
    const clay = brickClays[Math.floor(cellHash(b.unit + 3, b.row) * brickClays.length) % brickClays.length];
    // Chipped arrises: the mortar line wanders into worn corners.
    const chip = smooth(0.6, 0.85, lookNoise(u * 40, v * 40, 40)) * 0.05,
      mortar = smooth(0.075 + chip, 0.03 + chip, b.edge),
      fire = 0.9 + cellHash(b.unit, b.row + 7) * 0.2 + (grain - 0.5) * 0.16 + (fine - 0.5) * 0.06,
      // White salts bloom out of damp brickwork; soot settles in patches. Both
      // are faint: a strong stain shows the 1.6 m tile, and the broad ones are in
      // the walls' vertex colours (wallWeather, src/broken-masonry.ts).
      salts = smooth(0.64, 0.84, lookNoise(u * 5, v * 5, 5)) * (0.6 + grain * 0.4),
      soot = smooth(0.62, 0.9, lookNoise(u * 3 + 7, v * 3, 3)) * 0.07;
    let rgb = mix3(clay.map((c) => c * 0.72 * fire) as RGB, [0.62, 0.6, 0.55], mortar * 0.9);
    rgb = mix3(rgb, [0.85, 0.84, 0.8], salts * 0.2);
    rgb = rgb.map((c) => c * (1 - soot)) as RGB;
    let h = 0.6 - mortar * 0.5 + (grain - 0.5) * 0.1 + fine * 0.04;
    let shine = 10 + salts * 6;
    if (kind === "limewash") {
      // Lime over rough render: trowel swirls, fine crazing, pits, and the
      // brick showing only where the odd flake has gone at a joint. Nothing
      // large, so a long wall shows no repeat of the 1.6 m tile.
      const trowel = lookNoise(u * 22, v * 22, 22),
        swirl = lookNoise(u * 9 + 4, v * 9, 9),
        craze = Math.max(0, 1 - Math.abs(Math.sin(u * Math.PI * 22 + swirl * 9 + Math.sin(v * Math.PI * 14) * 1.3)) / 0.04),
        crack = Math.max(0, 1 - Math.abs(Math.sin(u * Math.PI * 6 + weather * 7 + Math.sin(v * Math.PI * 4) * 1.6)) / 0.02),
        pit = fine > 0.985 ? 1 : 0,
        flake = smooth(0.9, 0.97, lookNoise(u * 18 + 3, v * 18 + 9, 18)) * mortar,
        dirt = lookNoise(u * 3, v * 3, 3);
      const wash: RGB = [0.86 - dirt * 0.08, 0.85 - dirt * 0.09, 0.8 - dirt * 0.1];
      const lime = 1 - flake * 0.4;
      rgb = mix3(
        rgb.map((c) => c * 0.9) as RGB,
        wash.map(
          (c) => c + (trowel - 0.5) * 0.06 + (swirl - 0.5) * 0.05 + (fine - 0.5) * 0.025 - craze * 0.05 - crack * 0.12 - pit * 0.15,
        ) as RGB,
        lime,
      );
      h = h * flake + lime * (0.85 + trowel * 0.05 + swirl * 0.03) - crack * 0.06 - craze * 0.02 - pit * 0.05;
      shine = 9;
    }
    return { h, rgb, shine };
  }
  if (kind === "stone") {
    // Coursed rubble: courses of varying height, stones of varying length,
    // rounded corners, deep pointing, lichen on the faces.
    const courses = v * 5 + (lookNoise(u * 6, v * 6, 6) - 0.5) * 0.18,
      course = Math.floor(courses),
      cv = fract(courses),
      lengthScale = 3 + Math.floor(cellHash(course, 3) * 3),
      stones = u * lengthScale + cellHash(course, 9) + (lookNoise(u * 6, v * 6, 6) - 0.5) * 0.12,
      stone = Math.floor(stones),
      cu = fract(stones),
      edge = Math.min(Math.min(cu, 1 - cu) * (5 / lengthScale), Math.min(cv, 1 - cv)),
      round = smooth(0.0, 0.12, edge),
      shade = cellHash(stone + 17, course),
      pits = smooth(0.7, 0.9, lookNoise(u * 90, v * 90, 90)),
      lichen = smooth(0.74, 0.86, lookNoise(u * 12 + 5, v * 12, 12)) * smooth(0.5, 0.7, weather) * (0.7 + fine * 0.3);
    const tone = 0.62 + shade * 0.22 + (grain - 0.5) * 0.14 - pits * 0.08 - weather * 0.06;
    let rgb: RGB = [tone * 1.0, tone * 0.97, tone * 0.92];
    rgb = mix3([0.42, 0.4, 0.36], rgb, round);
    rgb = mix3(rgb, [0.66, 0.66, 0.48], lichen * 0.45);
    return { h: round * (0.65 + (grain - 0.5) * 0.15) - pits * 0.05, rgb, shine: 14 };
  }
  if (kind === "slate" || kind === "tiles") {
    const rows = 10,
      cols = 8,
      b = bond(u, v, rows, cols, wobble),
      piece = cellHash(b.unit + 1, b.row + 5),
      joint = smooth(0.03, 0.012, b.edge),
      // Each course laps the one below: thick at its lower edge.
      lap = b.by,
      moss = smooth(0.66, 0.84, lookNoise(u * 6, v * 6, 6)) * (1 - lap) * smooth(0.4, 0.6, weather) * 0.8,
      broken = cellHash(b.unit + 9, b.row + 2) > 0.96 ? 1 : 0;
    if (kind === "slate") {
      const tone = 0.55 + piece * 0.18 + (grain - 0.5) * 0.08 + (fine - 0.5) * 0.04;
      let rgb: RGB = [tone * 0.9, tone * 0.95, tone * 1.0];
      rgb = mix3(rgb, [0.2, 0.2, 0.22], joint);
      if (broken) rgb = rgb.map((c) => c * 0.72) as RGB;
      rgb = mix3(rgb, [0.5, 0.58, 0.32], moss * 0.7);
      return { h: 0.4 + lap * 0.3 - joint * 0.3 - broken * 0.12 + grain * 0.04, rgb, shine: 34 - moss * 20 };
    }
    // Pantiles: a curved barrel per tile, terracotta of varied firing.
    const barrel = Math.sin(b.bx * Math.PI),
      tone = 0.66 + piece * 0.2 + (grain - 0.5) * 0.1;
    let rgb: RGB = [tone * 1.02, tone * 0.82, tone * 0.66];
    rgb = rgb.map((c) => c * (0.72 + barrel * 0.32)) as RGB;
    rgb = mix3(rgb, [0.2, 0.16, 0.13], joint);
    if (broken) rgb = rgb.map((c) => c * 0.72) as RGB;
    rgb = mix3(rgb, [0.55, 0.6, 0.35], moss * 0.65);
    return { h: 0.35 + barrel * 0.3 + lap * 0.18 - joint * 0.3 - broken * 0.12, rgb, shine: 24 - moss * 14 };
  }
  if (kind === "iron") {
    // Corrugated sheet: thirteen ribs across the tile, galvanising gone dull
    // and blotchy, rust running down from laps and nail holes.
    const rib = 0.5 + 0.5 * Math.cos(u * Math.PI * 2 * 13),
      lap = smooth(0.02, 0, Math.min(fract(v * 2), 1 - fract(v * 2))),
      nail = Math.hypot((fract(u * 13 + 0.5) - 0.5) / 4, fract(v * 2 + 0.03) - 0.04) < 0.012,
      run = smooth(0.55, 0.85, lookNoise(u * 26, 0, 26)) * smooth(0.0, 0.5, 1 - fract(v * 2)) * 0.45,
      blotch = smooth(0.6, 0.9, lookNoise(u * 5, v * 5, 5)) * 0.6,
      rust = Math.min(1, run + blotch * 0.8),
      galv = 0.62 + rib * 0.16 + (grain - 0.5) * 0.12 + (lookNoise(u * 20, v * 20, 20) - 0.5) * 0.1;
    let rgb = mix3([galv, galv * 0.99, galv * 0.96], [0.46, 0.3, 0.2], rust);
    if (nail || lap > 0.5) rgb = rgb.map((c) => c * 0.5) as RGB;
    return { h: rib * 0.9 - lap * 0.2, rgb, shine: 70 - rust * 50 + rib * 20 };
  }
  if (kind === "glass") {
    // Drawn glass: pale, with a slow ripple, a film of dust and a few seeds.
    const ripple = lookNoise(u * 5, v * 3, 5),
      film = lookNoise(u * 24, v * 24, 24),
      tone = 0.84 + (ripple - 0.5) * 0.16 - smooth(0.6, 0.95, film) * 0.04;
    return { h: ripple * 0.5, rgb: [tone * 0.97, tone, tone], shine: 230 - film * 12 };
  }
  if (kind === "fabric") {
    // Canvas: tight weave, water marks and mildew.
    const weave = (x % 4 < 2 ? 0.5 : 0) + (y % 4 < 2 ? 0.5 : 0),
      water = smooth(0.55, 0.62, lookNoise(u * 4, v * 4, 4)) - smooth(0.62, 0.7, lookNoise(u * 4, v * 4, 4)),
      mildew = smooth(0.75, 0.88, lookNoise(u * 24, v * 24, 24)) * smooth(0.5, 0.7, weather),
      tone = 0.78 + weave * 0.06 + (grain - 0.5) * 0.12 - weather * 0.06 - Math.max(0, water) * 0.12;
    let rgb: RGB = [tone, tone * 0.98, tone * 0.92];
    rgb = mix3(rgb, [0.35, 0.36, 0.3], mildew * 0.5);
    return { h: 0.3 + weave * 0.1 + grain * 0.1, rgb, shine: 5 };
  }
  if (kind === "fort-stone") {
    const courses = v * 5 + (lookNoise(u * 6, v * 6, 6) - 0.5) * 0.12;
    const course = Math.floor(courses);
    const phase = lookNoise(course, 4, 5);
    const stones = u * 5 + phase + (lookNoise(u * 6, v * 6, 6) - 0.5) * 0.1;
    const edge = (n: number) => Math.abs(n - Math.round(n));
    const mortar = Math.min(1, Math.min(edge(courses), edge(stones)) / 0.065);
    const shade = lookNoise(Math.floor(stones), course, 5);
    const pits = smooth(0.72, 0.9, lookNoise(u * 90, v * 90, 90));
    const tone = 0.38 + mortar * (0.17 + shade * 0.15 + grain * 0.15 - weather * 0.12 - pits * 0.06);
    return { h: 0.24 + mortar * (0.25 + grain * 0.11 + weather * 0.14) - pits * 0.04, rgb: [tone, tone * 0.976, tone * 0.94], shine: 12 };
  }
  // fort-concrete: poured in lifts, streaked by seepage, pocked with pores.
  const streak = lookNoise(u * 24, v * 6, 24),
    seepage = lookNoise(u * 4, v * 4, 4),
    pores = Math.max(0, lookNoise(u * 92, v * 92, 92) - 0.74) * 3,
    lift = smooth(0.015, 0, Math.min(fract(v * 3), 1 - fract(v * 3)));
  const tone = 0.81 + grain * 0.12 - streak * 0.12 - seepage * 0.23 - pores * 0.15 - lift * 0.12 + (fine - 0.5) * 0.04;
  return { h: 0.51 + grain * 0.08 + weather * 0.09 - pores * 0.2 - lift * 0.1, rgb: [tone, tone * 0.976, tone * 0.94], shine: 12 };
}

// Shared 1.6 m material tiles, sampled in meters by architectural meshes.
export function architecturePixels(kind: ArchitecturalTexture, size = architectureSize) {
  const diffuse = new Uint8Array(size * size * 4),
    normal = new Uint8Array(diffuse.length),
    gloss = new Uint8Array(diffuse.length);
  const heights = new Float32Array(size * size),
    // Texel coordinates at the full size, so small bakes (tests) are the same picture.
    scale = architectureSize / size;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const t = architectureTexel(kind, x * scale, y * scale, x / size, y / size),
        i = (y * size + x) * 4;
      diffuse[i] = Math.max(0, Math.min(255, Math.round(t.rgb[0] * 255)));
      diffuse[i + 1] = Math.max(0, Math.min(255, Math.round(t.rgb[1] * 255)));
      diffuse[i + 2] = Math.max(0, Math.min(255, Math.round(t.rgb[2] * 255)));
      diffuse[i + 3] = 255;
      heights[y * size + x] = t.h;
      const shine = Math.max(0, Math.min(255, Math.round(t.shine)));
      gloss[i] = gloss[i + 1] = gloss[i + 2] = shine;
      gloss[i + 3] = 255;
    }
  // Relief strength in texels: the same slope at any bake size.
  const strength = 0.8 * (size / 256);
  const at = (x: number, y: number) => heights[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * strength,
        dy = (at(x, y - 1) - at(x, y + 1)) * strength,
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
