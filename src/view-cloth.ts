// The cloth of the player's own sleeve, seen from half a metre: heavy serge
// with a twill to be seen, folds that end and fork as real ones do, the two
// seams of a tunic sleeve, and stitching round the cuff. One field of heights
// serves the shape (its broad folds) and the picture (every one of them), so
// light and outline agree. Drawn here: nothing to download.
import { reliefNormals } from "./engine/render/relief-normals";

const turn = Math.PI * 2;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const bell = (x: number) => Math.exp(-x * x);
/** A die that falls the same way every time. */
const dice = (seed: number) => () => {
  seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0;
  const t = Math.imul(seed ^ (seed >>> 12), 0x297a2d39);
  return ((t ^ (t >>> 15)) >>> 0) / 4294967296;
};

/** Metres round the sleeve, near enough, and from the cuff's mouth to the elbow. */
const round = 0.3;
interface Fold {
  u: number;
  up: number;
  lean: number;
  long: number;
  wide: number;
  high: number;
  bow: number;
}
/** Where the cloth is gathered: above the cuff, and in the crook of the elbow; between, a few long pulls. */
function folds(edge: number, top: number): Fold[] {
  const roll = dice(1917),
    out: Fold[] = [];
  const lay = (n: number, from: number, to: number, high: number, wide: number, long: number, lean: number) => {
    for (let i = 0; i < n; i++)
      out.push({
        u: (i * 0.382 + roll() * 0.2) % 1,
        up: from + ((i + roll() * 0.8) / n) * (to - from),
        lean: (roll() < 0.5 ? -1 : 1) * lean * (0.5 + roll()),
        long: long * (0.7 + roll() * 0.6),
        wide: wide * (0.75 + roll() * 0.5),
        high: high * (0.6 + roll() * 0.6),
        bow: (roll() - 0.5) * 9,
      });
  };
  lay(11, edge + 0.006, edge + 0.075, 0.0062, 0.0088, 0.095, 0.24);
  lay(9, edge + 0.05, top - 0.07, 0.0052, 0.0125, 0.12, 0.62);
  lay(9, top - 0.11, top, 0.0066, 0.011, 0.11, 0.32);
  // The small creases between, that no two sleeves have alike.
  lay(34, edge + 0.004, top, 0.0015, 0.0045, 0.05, 0.7);
  return out;
}

export interface ClothField {
  /** Metres the cloth stands off its plain tube, at (u round, `up` metres from the wrist). */
  height: (u: number, up: number) => number;
}
const grid = 256;
/** The folds above `edge` (the cuff's top) as far as `top`. */
export function sleeveFolds(from: number, edge: number, top: number): ClothField {
  const cells = new Float32Array(grid * grid),
    all = folds(edge, top);
  for (let y = 0; y < grid; y++)
    for (let x = 0; x < grid; x++) {
      const u = x / grid,
        up = from + ((top - from) * y) / (grid - 1);
      let h = 0;
      for (const f of all) {
        let du = u - f.u;
        du -= Math.round(du);
        const a = du * round,
          b = up - f.up,
          c = Math.cos(f.lean),
          s = Math.sin(f.lean),
          along = (a * c + b * s) / (f.long / 2);
        if (Math.abs(along) >= 1) continue;
        const l = along * (f.long / 2),
          across = b * c - a * s - f.bow * l * l;
        // Too far off to be felt.
        if (Math.abs(across) > f.wide * 5) continue;
        const rest = 1 - along * along,
          end = rest * Math.sqrt(rest),
          t = across / (f.wide * (0.6 + 0.4 * end));
        // A roll of cloth, and the sharp crease where it turns under.
        h += f.high * end * (bell(t * 1.05) - 0.75 * bell((t + 1.15) * 2.6));
      }
      // The turned cuff holds its cloth flat; folds die against it.
      cells[y * grid + x] = h * (0.1 + 0.9 * smooth(edge - 0.002, edge + 0.012, up));
    }
  return {
    height: (u, up) => {
      const x = (((u % 1) + 1) % 1) * grid,
        y = clamp((up - from) / (top - from)) * (grid - 1),
        x0 = Math.floor(x) % grid,
        y0 = Math.min(grid - 2, Math.floor(y)),
        fx = x - Math.floor(x),
        fy = y - y0,
        x1 = (x0 + 1) % grid,
        a = cells[y0 * grid + x0],
        b = cells[y0 * grid + x1],
        c = cells[(y0 + 1) * grid + x0],
        d = cells[(y0 + 1) * grid + x1];
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    },
  };
}

const hash = (x: number, y: number) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const noise = (u: number, v: number, n: number, seed: number) => {
  const x = u * n,
    y = v * n,
    ix = Math.floor(x),
    iy = Math.floor(y),
    fx = x - ix,
    fy = y - iy,
    sx = fx * fx * (3 - 2 * fx),
    sy = fy * fy * (3 - 2 * fy),
    left = ((ix % n) + n) % n,
    right = left + 1 === n ? 0 : left + 1,
    row = iy + seed * 977;
  const a = hash(left, row),
    b = hash(right, row),
    c = hash(left, row + 1),
    d = hash(right, row + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
};

/** Where the two seams of a tunic's sleeve run. */
const seams = [0.13, 0.63];
/**
 * The sleeve's picture. Diffuse: shade, with soil in its alpha as the soldiers' atlas has it.
 * Normal: relief, with the shine in its alpha. v runs from `from` to `top`.
 */
export function sleevePixels(field: ClothField, from: number, edge: number, top: number, size = 1024) {
  const heights = new Float32Array(size * size),
    diffuse = new Uint8Array(size * size * 4),
    shine = new Uint8Array(size * size),
    metres = (top - from) / size,
    // Slant ribs of the twill round the sleeve: each about 1.9 mm.
    ribs = Math.round(round / 0.0019),
    threads = Math.round((top - from) / 0.0019);
  // How open each place is to the light: its height against that of what lies round it.
  const coarse = 128,
    open = new Float32Array(coarse * coarse),
    at = (i: number, j: number) => field.height(i / coarse, from + (top - from) * clamp(j / (coarse - 1)));
  for (let j = 0; j < coarse; j++)
    for (let i = 0; i < coarse; i++) {
      let near = 0;
      for (let k = 0; k < 12; k++) near += at(i + Math.cos((k / 12) * turn) * 4, j + Math.sin((k / 12) * turn) * 4);
      open[j * coarse + i] = at(i, j) - near / 12;
    }
  const lit = (u: number, v: number) => {
    const x = u * coarse,
      y = Math.min(coarse - 1.001, v * (coarse - 1)),
      i = Math.floor(x) % coarse,
      j = Math.floor(y),
      fx = x - Math.floor(x),
      fy = y - j,
      n = (i + 1) % coarse;
    return (
      (open[j * coarse + i] * (1 - fx) + open[j * coarse + n] * fx) * (1 - fy) +
      (open[(j + 1) * coarse + i] * (1 - fx) + open[(j + 1) * coarse + n] * fx) * fy
    );
  };
  for (let y = 0; y < size; y++) {
    const v = y / size,
      up = from + (top - from) * v,
      onCuff = up < edge;
    for (let x = 0; x < size; x++) {
      const u = x / size,
        o = y * size + x,
        // The twill, a slant rib with threads across it, uneven as spun wool is.
        slub = noise(u, v, 60, 5) - 0.5,
        rib = Math.sin((u * ribs + v * threads + slub * 0.5) * turn) * 0.5 + 0.5,
        thread = Math.sin((u * ribs * 2 - v * threads + slub) * turn) * 0.5 + 0.5,
        fuzz = hash(x, y),
        felt = noise(u, v, 40, 7) * 0.6 + noise(u, v, 90, 8) * 0.4;
      const h = field.height(u, up);
      let shade = 0.66 + rib * 0.2 + thread * 0.045 + fuzz * 0.05 + (felt - 0.5) * 0.12 + (noise(u, v, 5, 9) - 0.5) * 0.16;
      let relief = rib * 0.00034 + thread * 0.00006 + fuzz * 0.00005 + felt * 0.0001;
      const cavity = lit(u, v);
      const deep = cavity * 380;
      shade *= 1 + (deep < 0 ? (0.72 * deep) / (1 - deep) : (0.16 * deep) / (1 + deep));
      for (const seam of seams) {
        const d = (u - seam) * round,
          pucker = Math.sin(up * 900 + noise(u, v, 20, 11) * 5) * bell(d / 0.006);
        // Two layers folded under on one side, the cut edge a fine dark line, pulled in by its thread.
        relief += (d > 0 ? 0.0009 : 0) * smooth(0.012, 0.007, d) - 0.0011 * bell(d / 0.0009) + pucker * 0.00016;
        shade *= 1 - 0.55 * bell(d / 0.0011) - 0.05 * pucker;
        if (d > 0.0032 && d < 0.0044) {
          const stitch = (up / 0.0034) % 1;
          shade *= stitch < 0.68 ? 1.16 : 0.62;
          relief += stitch < 0.68 ? 0.0001 : -0.0003;
        }
      }
      if (onCuff) {
        // Two rows of stitching near each edge of the turned cuff.
        for (const row of [from + 0.0065, from + 0.0095, edge - 0.0065]) {
          const d = Math.abs(up - row);
          if (d < 0.0019) {
            const stitch = (u * (round / 0.0036)) % 1;
            relief -= 0.00035 * bell(d / 0.0011);
            shade *= d < 0.0006 && stitch < 0.7 ? 1.25 : 1 - 0.3 * bell(d / 0.0012);
          }
        }
      }
      // Rubbed on the rolls, damp and dark in places.
      const rubbed = smooth(0.0004, 0.0016, cavity) * (0.4 + 0.6 * noise(u, v, 26, 13));
      shade *= 1 + rubbed * 0.08;
      const splash = smooth(0.62, 0.78, noise(u, v, 24, 15) * 0.6 + noise(u, v, 60, 16) * 0.4) * (1 - smooth(from, from + 0.16, up)),
        hem = (1 - smooth(from, from + 0.016 + noise(u, v, 14, 17) * 0.02, up)) * 0.75,
        soil = clamp(splash * 0.7 + hem + smooth(0.0002, -0.0016, cavity) * 0.22);
      // The shape has the broad of the folds already.
      heights[o] = h * 0.65 + relief;
      const c = Math.round(clamp(shade) * 255);
      diffuse[o * 4] = diffuse[o * 4 + 1] = diffuse[o * 4 + 2] = c;
      diffuse[o * 4 + 3] = Math.round((1 - soil) * 255);
      shine[o] = Math.round(clamp(0.05 + rib * 0.03 + rubbed * 0.05 - soil * 0.1) * 255);
    }
  }
  return { diffuse, normal: reliefNormals(heights, size, 1 / (2 * metres), shine, true) };
}
