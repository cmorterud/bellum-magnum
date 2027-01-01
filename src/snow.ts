import { mapScenes } from "./maps/scenes";
import { lookNoise } from "./battlefield-look";
import type { Box, MapDefinition } from "./map";

// Snow lying on a battlefield (MapScene.snow): what it does to the colours of
// things already built, the caps it lays on walls and roofs, and the flakes in
// the air. Presentation only: nothing here reaches the simulation.

export const snowy = (map: Pick<MapDefinition, "id">) => !!mapScenes[map.id]?.snow;

/** Linear light: snow in the open, a little blue. */
export const snowWhite = [0.66, 0.69, 0.74] as const;

/** Whitens what faces the sky, in colours of `stride` numbers a corner. */
export function snowOn(colors: number[] | Float32Array, normals: ArrayLike<number>, most = 1, stride = 4) {
  for (let i = 0, k = 0; i < normals.length; i += 3, k += stride) {
    const lies = most * Math.max(0, Math.min(1, (normals[i + 1] - 0.25) / 0.4));
    for (let c = 0; c < 3; c++) colors[k + c] += (snowWhite[c] - colors[k + c]) * lies;
  }
  return colors;
}

/**
 * Snow on a fir: every bough is one spray of four corners, its foot at the
 * trunk and then its tip (src/foliage.ts), and the snow weighs on the tips.
 */
export function snowOnBoughs(colors: number[] | Float32Array, lit = 1.5, tips = 0.72) {
  for (let v = 0; v < colors.length / 4; v++) {
    const heavy = (v % 4 >= 2 ? tips : tips * 0.06) * (0.75 + 0.25 * lookNoise((v >> 2) * 0.73, 3));
    for (let c = 0; c < 3; c++) colors[v * 4 + c] += (snowWhite[c] * lit - colors[v * 4 + c]) * heavy;
  }
  return colors;
}

/** A twig or a bush under snow: its colour, mostly covered. */
export const snowTint = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `#${[n >> 16, (n >> 8) & 255, n & 255]
    .map((v, i) =>
      Math.round(v * 0.35 + [206, 214, 224][i] * 0.65)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
};

// --- caps --------------------------------------------------------------------

const capped = new Set<Box["kind"]>(["concrete", "wood", "log", "sandbag"]);
/** What snow settles on: the top of something a man can see, with nothing over it. */
export function snowTops(map: Pick<MapDefinition, "boxes">): Box[] {
  const top = (b: Box) => (b.baseY ?? 0) + b.h;
  return map.boxes.filter(
    (b) =>
      capped.has(b.kind) &&
      // Carts, crates and stacks of sawn timber have no flat top.
      !b.farmProp &&
      b.baseY !== undefined &&
      Math.min(b.w, b.d) >= 0.35 &&
      // Steps are trodden clear, and so are the floor under the flag and the bridge.
      !/step|plinth|deck|slide|landing/.test(b.id ?? "") &&
      !map.boxes.some(
        (o) =>
          o !== b &&
          top(o) > top(b) + 0.02 &&
          (o.baseY ?? 0) > top(b) - 0.1 &&
          Math.abs(o.x - b.x) < o.w / 2 + 0.05 &&
          Math.abs(o.z - b.z) < o.d / 2 + 0.05,
      ),
  );
}

export interface SnowMesh {
  positions: number[];
  normals: number[];
  colors: number[];
  indices: number[];
}
/** A pillow of snow on each of these, all in one mesh. */
export function snowCaps(boxes: readonly Box[]): SnowMesh {
  const out: SnowMesh = { positions: [], normals: [], colors: [], indices: [] };
  for (const b of boxes) {
    // Logs are stacked to a ridge: only the top row carries snow.
    const round = b.kind === "log",
      y = (b.baseY ?? 0) + b.h - (round ? 0.07 : 0),
      deep = Math.min(0.13, Math.min(b.w, b.d) * 0.16),
      across = Math.max(2, Math.min(10, Math.round(b.w / 0.6))),
      along = Math.max(2, Math.min(10, Math.round(b.d / 0.6))),
      first = out.positions.length / 3,
      // It hangs a finger's width over the edge.
      hw = (b.w / 2) * (round ? (b.w < b.d ? 0.3 : 0.94) : 1) + 0.03,
      hd = (b.d / 2) * (round ? (b.d < b.w ? 0.3 : 0.94) : 1) + 0.03;
    const at = (i: number, j: number) => {
      const edge = i === 0 || j === 0 || i === across || j === along;
      // The corners next to the edge stand close in to it, so the side is steep and the top broad.
      const near = (k: number, n: number, half: number) =>
        k === 0 ? -half : k === n ? half : n === 2 ? 0 : -half * 0.86 + ((k - 1) / (n - 2)) * half * 1.72;
      const x = b.x + near(i, across, hw),
        z = b.z + near(j, along, hd);
      return [x, edge ? y - 0.03 : y + deep * (0.65 + 0.6 * lookNoise(x * 1.7, z * 1.7)), z];
    };
    for (let j = 0; j <= along; j++)
      for (let i = 0; i <= across; i++) {
        const [x, h, z] = at(i, j),
          l = at(Math.max(0, i - 1), j),
          r = at(Math.min(across, i + 1), j),
          n = at(i, Math.max(0, j - 1)),
          f = at(i, Math.min(along, j + 1)),
          sx = (l[1] - r[1]) / Math.max(0.05, r[0] - l[0]),
          sz = (n[1] - f[1]) / Math.max(0.05, f[2] - n[2]),
          long = Math.hypot(sx, 1, sz);
        out.positions.push(x, h, z);
        out.normals.push(sx / long, 1 / long, sz / long);
        out.colors.push(snowWhite[0], snowWhite[1], snowWhite[2], 1);
      }
    for (let j = 0; j < along; j++)
      for (let i = 0; i < across; i++) {
        const a = first + j * (across + 1) + i,
          c = a + across + 1;
        out.indices.push(a, c, c + 1, a, c + 1, a + 1);
      }
  }
  return out;
}

// --- flakes ------------------------------------------------------------------

export const flakeCount = { low: 260, medium: 620, high: 950 } as const;
/** Flakes fall in a box this wide and tall that goes with the eye. */
export const flakeBox = { span: 26, height: 13 } as const;
const wrap = (v: number, n: number) => ((v % n) + n) % n;
const own = (i: number, k: number) => {
  const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Six fixed numbers a flake: where it starts across, along and down, its speed, its sway and its size. */
export const flakeSeeds = Float32Array.from({ length: flakeCount.high * 6 }, (_, k) => own(Math.floor(k / 6), k % 6));
/** Where flake `i` is at a time, written into `out`. */
export function flakeAt(
  i: number,
  eye: { x: number; y: number; z: number },
  seconds: number,
  wind: { x: number; z: number },
  out: number[],
) {
  const s = flakeSeeds,
    k = i * 6,
    { span, height } = flakeBox,
    turn = seconds * (0.7 + s[k + 4]) + s[k + 4] * 40;
  out[0] = eye.x - span / 2 + wrap(s[k] * span + wind.x * seconds + Math.sin(turn) * 0.35 - eye.x + span / 2, span);
  out[1] = eye.y - height / 2 + wrap(s[k + 2] * height - seconds * (0.8 + s[k + 3] * 0.6) - eye.y + height / 2, height);
  out[2] = eye.z - span / 2 + wrap(s[k + 1] * span + wind.z * seconds + Math.cos(turn * 0.8) * 0.35 - eye.z + span / 2, span);
  return out;
}
