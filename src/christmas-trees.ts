import { foliageGeometry, type FoliageGeometry } from "./foliage";
import { groundHeight, type Box, type MapDefinition } from "./map";
import type { SnowMesh } from "./snow";

// Two Christmas trees at the mill, one by each half's road, each standing on a
// stack of sawn timber: its boughs start above a man's head, so it hides
// nobody, and it goes when the stack does. Their lights are gold and warm
// white, since blue and red say whose side a man is on.

/** The stacks that carry one: the same place turned half round, so neither side has the better tree. */
const stacks = /^sawmill-[we]-timber-0$/;
export const treeStacks = (map: Pick<MapDefinition, "boxes">) => map.boxes.filter((b) => stacks.test(b.id ?? ""));
export const treeTall = 6.2;
/** Bare trunk under the boughs, so that even their drooping tips hide nobody who stands by it. */
const bare = 0.95;

export interface ChristmasTree {
  /** Coloured at each corner. */
  boughs: FoliageGeometry;
  /** Trunk and tub. */
  wood: SnowMesh;
  /** Candles and the star by colour; unlit, they glow. */
  lights: { color: string; mesh: SnowMesh }[];
  /** Where each light is, from its foot, the star first: they have a glow round them. */
  candles: number[][];
  x: number;
  y: number;
  z: number;
}

const empty = (): SnowMesh => ({ positions: [], normals: [], colors: [], indices: [] });
/** An eight-sided ball, or a spindle when it is taller than wide. */
function bead(out: SnowMesh, x: number, y: number, z: number, r: number, tall = r) {
  const corners = [
    [r, 0, 0],
    [0, 0, r],
    [-r, 0, 0],
    [0, 0, -r],
  ];
  for (const up of [1, -1])
    for (let i = 0; i < 4; i++) {
      const a = corners[i],
        b = corners[(i + 1) % 4],
        first = out.positions.length / 3,
        n = Math.SQRT1_2;
      out.positions.push(x + a[0], y, z + a[2], x + b[0], y, z + b[2], x, y + tall * up, z);
      for (let k = 0; k < 3; k++) {
        out.normals.push(((a[0] + b[0]) / r) * 0.5, up * n, ((a[2] + b[2]) / r) * 0.5);
        out.colors.push(1, 1, 1, 1);
      }
      if (up > 0) out.indices.push(first, first + 2, first + 1);
      else out.indices.push(first, first + 1, first + 2);
    }
}
function post(out: SnowMesh, x0: number, y0: number, y1: number, half: number, rgb: readonly number[]) {
  const ring = [
    [half, half],
    [-half, half],
    [-half, -half],
    [half, -half],
  ];
  for (let i = 0; i < 4; i++) {
    const a = ring[i],
      b = ring[(i + 1) % 4],
      first = out.positions.length / 3;
    out.positions.push(x0 + a[0], y0, a[1], x0 + b[0], y0, b[1], x0 + b[0], y1, b[1], x0 + a[0], y1, a[1]);
    for (let k = 0; k < 4; k++) {
      out.normals.push((a[0] + b[0]) / (2 * half), 0, (a[1] + b[1]) / (2 * half));
      out.colors.push(rgb[0], rgb[1], rgb[2], 1);
    }
    out.indices.push(first, first + 2, first + 1, first, first + 3, first + 2);
  }
}

export const candleColors = ["#ffd27a", "#fff3d2", "#ffc25c"] as const;

export function christmasTree(map: MapDefinition, stack: Box, variant: number): ChristmasTree {
  const boughs = foliageGeometry("pine", variant, "#3f6238"),
    wood = empty(),
    lights = candleColors.map((color) => ({ color: color as string, mesh: empty() })),
    star = empty(),
    h = treeTall;
  // Twice the boughs of a wild pine, the second lot turned between the first.
  const more = foliageGeometry("pine", variant + 1, "#47683f"),
    corners = boughs.positions.length / 3;
  for (const key of ["positions", "normals", "uvs", "colors"] as const) for (const v of more[key]!) boughs[key]!.push(v);
  for (const v of more.indices) boughs.indices.push(v + corners);
  for (let i = 0; i < boughs.positions.length; i++)
    boughs.positions[i] = i % 3 === 1 ? boughs.positions[i] * h + bare : boughs.positions[i] * h * 1.12;
  post(wood, 0, -0.1, bare + h * 0.9, 0.09, [0.1, 0.065, 0.04]);
  post(wood, 0, -0.05, 0.42, 0.34, [0.2, 0.12, 0.06]);
  // A garland of candles winding up it, just outside the boughs.
  const turns = 5.5,
    count = 84,
    candles: number[][] = [[0, bare + h, 0]];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1),
      a = t * turns * Math.PI * 2 + variant,
      r = h * (0.255 * (1 - t) + 0.02),
      y = bare + h * (0.17 + t * 0.73);
    bead(lights[i % 3].mesh, Math.cos(a) * r, y, Math.sin(a) * r, 0.05, 0.085);
    candles.push([Math.cos(a) * r, y, Math.sin(a) * r]);
  }
  // The star: two crossed spindles, a long one up and a short one each way.
  bead(star, 0, bare + h, 0, 0.09, 0.36);
  for (const [dx, dz] of [
    [0.2, 0],
    [-0.2, 0],
    [0, 0.2],
    [0, -0.2],
  ])
    bead(star, dx * 0.5, bare + h, dz * 0.5, 0.13, 0.07);
  lights.push({ color: "#ffdf80", mesh: star });
  const y = stack.baseY !== undefined ? stack.baseY + stack.h : groundHeight(stack.x, stack.z, map);
  return { boughs, wood, lights, candles, x: stack.x, y, z: stack.z };
}
