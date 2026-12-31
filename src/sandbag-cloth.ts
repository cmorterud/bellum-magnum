// The sacking of the sandbags in trench walls and on parapets: four filled bags,
// two over two, of coarse jute. Each has its own cloth, folds gathered into the
// sewn mouth and pulled from the corners, sagging creases, wet and caked mud,
// and one is torn and one mended. The bags' shape is their models' own
// (art/sandbags.py); all that is finer than a finger is found here.
import { finish, type Work } from "./engine/sliced-work";

/** Metres the picture shows: two bags of half a metre side by side, one row over the other. */
const wide = 1,
  tall = 0.45;
export const sandbagSize = (fine: boolean) => ({ width: fine ? 1024 : 512, height: fine ? 512 : 256 });

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lattice = (x: number, y: number, seed: number) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function noise(x: number, y: number, seed: number) {
  const i = Math.floor(x),
    j = Math.floor(y),
    a = x - i,
    b = y - j,
    fx = a * a * (3 - 2 * a),
    fy = b * b * (3 - 2 * b);
  return (
    (lattice(i, j, seed) * (1 - fx) + lattice(i + 1, j, seed) * fx) * (1 - fy) +
    (lattice(i, j + 1, seed) * (1 - fx) + lattice(i + 1, j + 1, seed) * fx) * fy
  );
}

/** A crease in a bag's own metres, from its middle: where it starts, where it runs out, and how deep and wide. */
interface Crease {
  x: number;
  y: number;
  dx: number;
  dy: number;
  long: number;
  wide: number;
  deep: number;
  bow: number;
}
interface Bag {
  /** Its middle in the picture. */
  x: number;
  y: number;
  /** Which end is sewn shut: 1 to the right. */
  mouth: 1 | -1;
  cloth: readonly [number, number, number];
  creases: Crease[];
  torn?: boolean;
  mended?: boolean;
}

/** Jute as it weathers: straw, grey, brown, and gone green with damp. */
const cloths = [
  [206, 178, 128],
  [190, 172, 136],
  [190, 156, 106],
  [178, 162, 122],
] as const;

function bags(): Bag[] {
  return [0, 1, 2, 3].map((n) => {
    const row = n >> 1,
      mouth = n % 3 ? 1 : (-1 as const),
      roll = (k: number) => lattice(k, n, 71),
      creases: Crease[] = [],
      add = (x: number, y: number, tx: number, ty: number, w: number, deep: number, bow = 0) => {
        const long = Math.hypot(tx - x, ty - y);
        creases.push({ x, y, dx: (tx - x) / long, dy: (ty - y) / long, long, wide: w, deep, bow });
      };
    // Gathered into the sewn mouth: many, fanning out over the belly.
    for (let i = 0; i < 9; i++) {
      const y = -0.085 + (i / 8) * 0.17 + (roll(i) - 0.5) * 0.012,
        reach = 0.07 + roll(i + 20) * 0.13;
      add(
        mouth * 0.235,
        y,
        mouth * (0.235 - reach),
        y * (1.05 + roll(i + 40) * 0.25),
        0.006 + roll(i + 60) * 0.005,
        0.0055,
        (roll(i + 80) - 0.5) * 0.8,
      );
    }
    // Pulled from the two sewn corners of the other end.
    for (let i = 0; i < 6; i++) {
      const up = i % 2 ? 1 : -1,
        reach = 0.09 + roll(i + 100) * 0.1,
        fall = 0.12 + roll(i + 110) * 0.75;
      add(
        -mouth * 0.232,
        up * 0.088,
        -mouth * (0.232 - reach),
        up * (0.088 - reach * fall),
        0.007 + roll(i + 120) * 0.005,
        0.005,
        up * roll(i + 130) * 0.7,
      );
    }
    // Where the bag above presses, and where the filling has slumped.
    for (let i = 0; i < 9; i++) {
      const x = (roll(i + 140) - 0.5) * 0.32,
        y = i < 4 ? -0.03 - roll(i + 150) * 0.06 : 0.035 + roll(i + 150) * 0.05,
        long = 0.09 + roll(i + 160) * 0.13;
      add(
        x - long / 2,
        y,
        x + long / 2,
        y + (roll(i + 170) - 0.5) * 0.045,
        0.007 + roll(i + 180) * 0.009,
        0.0055,
        (roll(i + 190) - 0.4) * 1.1,
      );
    }
    return {
      // The upper row stands half a bag along from the lower.
      x: ((n % 2) * 0.5 + (row ? 0.5 : 0.25)) % 1,
      y: 0.1125 + row * 0.225,
      mouth,
      cloth: cloths[n],
      creases,
      torn: n === 1,
      mended: n === 2,
    };
  });
}

export const sandbagPixels = (width: number) => finish(sandbagWork(width));
export function* sandbagWork(width: number): Work<{ diffuse: Uint8Array; normal: Uint8Array; gloss: Uint8Array }> {
  const height = width / 2,
    diffuse = new Uint8Array(width * height * 4),
    normal = new Uint8Array(diffuse.length),
    gloss = new Uint8Array(diffuse.length),
    heights = new Float32Array(width * height),
    all = bags();
  for (let j = 0; j < height; j++) {
    if (j % 16 === 0) yield;
    // Rows run from the top down; a bag's own height counts up.
    const y = (1 - (j + 0.5) / height) * tall,
      row = y >= tall / 2 ? 2 : 0;
    for (let i = 0; i < width; i++) {
      const x = ((i + 0.5) / width) * wide,
        first = all[row],
        near = Math.abs(((x - first.x + 1.5) % 1) - 0.5) < 0.25 ? first : all[row + 1],
        bx = ((x - near.x + 1.5) % 1) - 0.5,
        by = y - near.y,
        seed = all.indexOf(near) * 10;
      // The outline of a filled bag, 1 at its edge.
      const rim = (Math.abs(bx) / 0.248) ** 5 + (Math.abs(by) / 0.111) ** 4,
        belly = Math.sqrt(Math.max(0, 1 - Math.min(1, rim)));
      let h = belly * 0.012,
        shade = 0;
      // Creases wander, as nothing in cloth runs straight.
      const wx = bx + (noise(bx * 22 + 9, by * 22, seed + 1) - 0.5) * 0.016,
        wy = by + (noise(bx * 22, by * 22 + 9, seed + 2) - 0.5) * 0.013;
      for (const c of near.creases) {
        const px = wx - c.x,
          py = wy - c.y,
          along = (px * c.dx + py * c.dy) / c.long;
        if (along < -0.05 || along > 1) continue;
        const across = (py * c.dx - px * c.dy - c.bow * c.long * along * (1 - along) * 0.4) / (c.wide * (0.6 + along * 0.9));
        if (across > 3 || across < -3) continue;
        const fade = Math.min(1, (along + 0.05) * 12) * (1 - along) ** 0.7,
          // A sharp valley with the cloth rolled up beside it.
          dip = Math.exp(-across * across * 2.6) - 0.55 * Math.exp(-((across - 1.15) ** 2) * 1.8);
        h -= c.deep * 1.5 * fade * dip;
        shade += fade * (dip > 0 ? dip * 0.4 : dip * 0.24);
      }
      // Lumps of the filling.
      h += (noise(bx * 16, by * 18, seed + 3) - 0.5) * 0.006 + (noise(bx * 42, by * 42, seed + 4) - 0.5) * 0.0017;

      // Sacking: thick threads over and under each other, of uneven thickness.
      const pull = (noise(bx * 9, by * 9, seed + 5) - 0.5) * 2.4,
        warp = bx * 280 + pull + noise(by * 60, Math.floor(bx * 280), 6) * 0.35,
        weft = by * 280 + pull * 0.7 + noise(bx * 60, Math.floor(by * 280), 7) * 0.35,
        wi = Math.floor(warp),
        fi = Math.floor(weft),
        fw = Math.abs(warp - wi - 0.5) * 2,
        ff = Math.abs(weft - fi - 0.5) * 2,
        over = (wi + fi) & 1,
        // No thread keeps its thickness for more than a hand's breadth.
        thick = over ? noise(wi * 7.3, by * 40, seed + 8) : noise(fi * 7.3, bx * 40, seed + 9),
        thread = over ? 1 - fw * fw * (0.75 + 0.2 * ff) : 1 - ff * ff * (0.75 + 0.2 * fw),
        hole = fw > 0.72 && ff > 0.72 ? 1 : 0;
      let weave = thread * (0.78 + thick * 0.24) - hole * 0.5;

      let tone = 0.78 + (thick - 0.5) * 0.09 + (weave - 0.6) * 0.38 + (noise(bx * 7, by * 9, seed + 9) - 0.5) * 0.22 - shade * 0.62;
      let [r, g, b] = near.cloth as readonly number[];
      // The mouth folded over and sewn with twine; the other end's plain seam.
      const end = bx * near.mouth,
        lip = 0.196 + (noise(by * 26, 4, seed + 10) - 0.5) * 0.01;
      if (end > lip - 0.004) {
        h += 0.0035 * smooth(lip - 0.002, lip + 0.002, end);
        tone -= 0.34 * Math.exp(-(((end - lip + 0.002) / 0.003) ** 2));
        const step = by / 0.017 + 50,
          slant = (step % 1) - 0.5 + (end - lip - 0.012) * 26;
        if (Math.abs(slant) < 0.15 && Math.abs(end - lip - 0.012) < 0.0125) {
          h += 0.003;
          tone = 0.98;
          weave = 0.6;
          [r, g, b] = [214, 198, 160];
        } else if (Math.abs(slant) < 0.27 && Math.abs(end - lip - 0.012) < 0.015) tone -= 0.26;
      }
      const seam = end + 0.214;
      if (Math.abs(seam) < 0.004) tone -= 0.2 * (1 - Math.abs(seam) / 0.004);
      if (Math.abs(by - 0.074 - (noise(bx * 12, 2, seed + 11) - 0.5) * 0.012) < 0.0022 && end < lip) {
        // The long seam near its top.
        const stitch = ((bx + 1) / 0.011) % 1 < 0.6;
        tone += stitch ? 0.12 : -0.3;
        h += stitch ? 0.001 : -0.002;
      }
      if (near.mended) {
        const px = Math.abs(bx - 0.03 - by * 0.12),
          py = Math.abs(by + 0.012 + bx * 0.1),
          edge = Math.max(px / 0.048, py / 0.036);
        if (edge < 1.1) {
          h += 0.002 * smooth(1.03, 0.96, edge);
          if (edge < 1) [r, g, b] = [158, 140, 108];
          tone -= 0.3 * Math.exp(-(((edge - 1.02) / 0.03) ** 2));
          if (edge > 0.86 && edge < 0.95 && ((px / 0.048 > py / 0.036 ? by : bx) / 0.011 + 40) % 1 < 0.5) tone += 0.26;
        }
      }
      let earth = 0;
      if (near.torn) {
        // A splinter's rip, frayed, with the soil showing.
        const t = (bx + 0.045) / 0.052,
          gash = Math.abs(by - 0.012 - bx * 0.35 + (noise(bx * 90, 3, 12) - 0.5) * 0.01),
          open = t * t < 1 ? 0.013 * (1 - t * t) * (0.7 + noise(bx * 160, 5, 13) * 0.6) : 0;
        if (gash < open) {
          earth = 1;
          h -= 0.005 * smooth(open, open * 0.5, gash);
          tone = 0.4 + noise(bx * 190, by * 190, 14) * 0.34;
        } else if (open && gash < open + 0.005) tone += lattice(Math.floor(bx * 420), 1, 15) > 0.5 ? 0.24 : -0.14;
      }
      // Rain has soaked it from below and left a tide mark; mud is caked on where men brushed by.
      const line = 0.4 + (noise(bx * 8 + 3, seed, 16) - 0.5) * 0.9,
        level = by / 0.1125,
        soaked = smooth(line - 0.62, line - 1.15, level),
        tide = Math.exp(-(((level - line + 0.66) / 0.05) ** 2)) * 0.12,
        clot =
          noise(bx * 24, by * 28, seed + 17) * 0.55 + noise(bx * 75, by * 75, seed + 18) * 0.3 + noise(bx * 5, by * 6, seed + 19) * 0.45,
        mud = earth ? 0 : smooth(0.86, 0.98, clot - level * 0.16);
      tone = (tone - tide) * (1 - soaked * 0.34);
      r += (128 - r) * 0.4 * soaked;
      g += (112 - g) * 0.4 * soaked;
      b += (80 - b) * 0.4 * soaked;
      if (mud > 0) {
        const cake = 0.62 + (noise(bx * 130, by * 130, 20) - 0.5) * 0.3;
        tone += (cake - tone) * mud * 0.88;
        weave *= 1 - mud * 0.8;
        h += mud * 0.0016;
      }
      const soil = Math.max(earth, mud * 0.8);
      r += (150 - r) * soil;
      g += (122 - g) * soil;
      b += (84 - b) * soil;
      h += earth ? noise(bx * 190, by * 190, 14) * 0.003 : weave * 0.00125;
      // Little light where it turns away to the bags beside it.
      tone *= 0.5 + 0.5 * smooth(1.05, 0.45, rim);
      const o = j * width + i,
        k = o * 4;
      heights[o] = h;
      diffuse[k] = clamp((tone * r) / 255) * 255;
      diffuse[k + 1] = clamp((tone * g) / 255) * 255;
      diffuse[k + 2] = clamp((tone * b) / 255) * 255;
      gloss[k] = gloss[k + 1] = gloss[k + 2] = 12 + soaked * 34 + mud * 16;
      diffuse[k + 3] = gloss[k + 3] = 255;
    }
  }
  const steep = (width / (2 * wide)) * 1.15;
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const o = j * width,
        dx = (heights[o + ((i + width - 1) % width)] - heights[o + ((i + 1) % width)]) * steep,
        dy = (heights[Math.max(0, j - 1) * width + i] - heights[Math.min(height - 1, j + 1) * width + i]) * steep,
        long = Math.sqrt(dx * dx + dy * dy + 1),
        k = (o + i) * 4;
      normal[k] = 128 + (dx / long) * 127;
      normal[k + 1] = 128 + (dy / long) * 127;
      normal[k + 2] = 128 + 127 / long;
      normal[k + 3] = 255;
    }
  return { diffuse, normal, gloss };
}
