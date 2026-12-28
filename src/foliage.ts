// Leaves. Trees and bushes are built from leaf cards: small quads that each
// show a whole spray of leaves cut out of one shared texture, standing at
// every angle through the crown. A crown takes 80-200 triangles where the
// solid blobs it replaces took over 500, and light and sky show through it.
//
// The texture holds four sprays, a quarter each (`spray`), painted here in
// grey: the tree's own colour rides in its vertices, so every tree on a map
// shares one material and batches together.
import type { BackdropBox } from "./backdrop";
import type { ForestGeometry } from "./forest-geometry";

export const foliageSize = 1024;
export const spray = { broadleaf: 0, needles: 1, fine: 2, torn: 3 } as const;
/** Leaf texels average about this tone; vertex colours make up for it. */
export const foliageTone = 0.72;
/** Texels thinner than this are cut away. Low, so far sprays keep their body as mips blur them. */
export const foliageCut = 0.36;

const hash = (a: number, b: number) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

export function foliagePixels(size = foliageSize): Uint8Array {
  const cell = size / 2,
    out = new Uint8Array(size * size * 4);
  // Clear texels carry the mean leaf tone, so filtering never fringes a leaf dark.
  for (let i = 0; i < out.length; i += 4) out[i] = out[i + 1] = out[i + 2] = foliageTone * 255;
  const painter = (index: number) => {
    const x0 = (index % 2) * cell,
      y0 = Math.floor(index / 2) * cell;
    // A blade from (x, y), 0..1 across the cell, `length` long, widest partway up.
    const blade = (x: number, y: number, angle: number, length: number, width: number, tone: number, warm = 0, fold = 0.09) => {
      const ux = Math.cos(angle),
        uy = Math.sin(angle),
        // The most it is ever across, and the box it lies in.
        reach = width / 2 + 0.6 / cell,
        tipX = x + ux * length,
        tipY = y + uy * length;
      const minX = Math.max(2, Math.floor((Math.min(x, tipX) - reach) * cell)),
        maxX = Math.min(cell - 3, Math.ceil((Math.max(x, tipX) + reach) * cell)),
        minY = Math.max(2, Math.floor((Math.min(y, tipY) - reach) * cell)),
        maxY = Math.min(cell - 3, Math.ceil((Math.max(y, tipY) + reach) * cell));
      for (let py = minY; py <= maxY; py++)
        for (let px = minX; px <= maxX; px++) {
          const dx = (px + 0.5) / cell - x,
            dy = (py + 0.5) / cell - y,
            t = (dx * ux + dy * uy) / length,
            v = dx * -uy + dy * ux;
          if (t < 0 || t > 1 || v > reach || v < -reach) continue;
          const half = (width / 2) * Math.sin(Math.PI * Math.min(1, t ** 0.75)) + 0.6 / cell;
          if (Math.abs(v) > half) continue;
          // One half of the leaf catches the light, the rib between them is dark.
          const rib = Math.abs(v) < 0.9 / cell && width * cell > 8 ? 0.82 : 1,
            shade = tone * (1 + (v > 0 ? fold : -fold)) * rib * (0.88 + t * 0.2),
            i = ((y0 + py) * size + x0 + px) * 4;
          out[i] = Math.min(255, shade * (1 + warm) * 255);
          out[i + 1] = Math.min(255, shade * 255);
          out[i + 2] = Math.min(255, shade * (1 - warm) * 255);
          out[i + 3] = 255;
        }
    };
    const twig = (x: number, y: number, angle: number, length: number, width: number) => {
      const steps = Math.ceil(length * cell);
      for (let s = 0; s < steps; s++) {
        const t = s / steps,
          half = Math.max(0.7, (width * cell * (1 - t * 0.7)) / 2),
          cx = (x + Math.cos(angle) * length * t) * cell,
          cy = (y + Math.sin(angle) * length * t) * cell;
        for (let oy = -Math.ceil(half); oy <= half; oy++)
          for (let ox = -Math.ceil(half); ox <= half; ox++) {
            const px = Math.round(cx + ox),
              py = Math.round(cy + oy);
            if (Math.hypot(ox, oy) > half || px < 2 || py < 2 || px > cell - 3 || py > cell - 3) continue;
            const i = ((y0 + py) * size + x0 + px) * 4;
            out[i] = 0.4 * 255;
            out[i + 1] = 0.31 * 255;
            out[i + 2] = 0.24 * 255;
            out[i + 3] = 255;
          }
      }
    };
    return { blade, twig };
  };
  // Broad leaves crowded over a fan of twigs, later leaves lying over earlier.
  const spread = (index: number, leaves: number, length: number, width: number, keep: number, warm: number) => {
    const p = painter(index);
    for (let i = 0; i < 9; i++) p.twig(0.5, 0.5, i * 0.7 + hash(i, index), 0.24 + hash(i, index + 3) * 0.16, 0.012);
    for (let i = 0; i < leaves; i++) {
      if (hash(i, index + 20) > keep) continue;
      const around = i * 2.39996,
        // Lobed edge: the spray is a cluster, not a disc.
        rim = 0.36 + 0.06 * Math.sin(around * 3 + index) + 0.04 * Math.sin(around * 5 + 2),
        r = rim * Math.sqrt(hash(i, index + 5)),
        // Leaves hang every way, a little outward: never a rosette.
        turn = around + (hash(i, index + 7) - 0.5) * 5,
        size = 0.75 + hash(i, index + 9) * 0.5;
      p.blade(
        0.5 + Math.cos(around) * r,
        0.5 + Math.sin(around) * r,
        turn,
        length * size,
        width * size,
        foliageTone * (0.62 + (i / leaves) * 0.38 + hash(i, index + 11) * 0.3),
        (hash(i, index + 13) - 0.45) * warm,
      );
    }
  };
  spread(spray.broadleaf, 620, 0.062, 0.036, 1, 0.14);
  spread(spray.fine, 900, 0.045, 0.021, 1, 0.12);
  spread(spray.torn, 300, 0.06, 0.034, 0.7, 0.35);
  // A fir bough seen from above: side shoots off one stem, needles along each.
  const fir = painter(spray.needles);
  for (let i = 0; i < 17; i++)
    for (const side of [-1, 1]) {
      const t = i / 17,
        y = 0.03 + t * 0.86,
        length = (0.42 * (1 - t * 0.78) + 0.03) * (0.82 + hash(i, side + 5) * 0.25),
        angle = Math.PI / 2 - side * (1.05 - t * 0.35 + (hash(i, side) - 0.5) * 0.16);
      fir.twig(0.5, y, angle, length, 0.008);
      const needles = Math.ceil(length * 150);
      for (let n = 0; n < needles; n++) {
        const s = n / needles;
        for (const flank of [-1, 1])
          fir.blade(
            0.5 + Math.cos(angle) * length * s,
            y + Math.sin(angle) * length * s,
            angle + flank * (0.75 + hash(n, i) * 0.4) * (1 - s * 0.5),
            0.042 + hash(n, i + 9) * 0.02,
            0.0075,
            foliageTone * (0.62 + s * 0.4 + hash(n, i + 30) * 0.25),
            (hash(n, i + 50) - 0.5) * 0.12,
            0.04,
          );
      }
    }
  fir.twig(0.5, 0.01, Math.PI / 2, 0.9, 0.014);
  return out;
}

export type FoliageShape = "crown" | "sparseCrown" | "tornCrown" | "poplar" | "pine" | "bush" | "scrub" | "cushion";
export const foliageShapes: ReadonlySet<string> = new Set<FoliageShape>([
  "crown",
  "sparseCrown",
  "tornCrown",
  "poplar",
  "pine",
  "bush",
  "scrub",
]);
type V = [number, number, number];

export interface FoliageGeometry extends ForestGeometry {
  colors: number[];
}

const linear = (hex: string): V => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as V;
const add = (a: V, b: V, k: number): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = (v: V): V => {
  const n = Math.hypot(...v) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
};
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** A crown one unit tall from the root (1 = the tree's height), its colours in the vertices. */
export function foliageGeometry(shape: FoliageShape, variant: number, tint: string): FoliageGeometry {
  const seed = (variant % 4) * 17 + 3,
    out: FoliageGeometry = { positions: [], normals: [], uvs: [], indices: [], colors: [] },
    base = linear(tint).map((v) => v / foliageTone ** 2.2) as V;
  // One spray: a quad with its light taken from the crown's round shape, not
  // its own flat face, so a crown shades as one soft body.
  const card = (centre: V, across: V, up: V, kind: number, light: V, shade: number, warm: number, foot = 0.5) => {
    const start = out.positions.length / 3,
      u0 = (kind % 2) * 0.5,
      v0 = Math.floor(kind / 2) * 0.5;
    for (const [s, t] of [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 1],
    ]) {
      out.positions.push(...add(add(centre, across, s), up, (t - foot) * 2));
      out.normals.push(...light);
      out.uvs.push(u0 + (s * 0.5 + 0.5) * 0.5, v0 + t * 0.5);
      out.colors.push(base[0] * shade * (1 + warm), base[1] * shade * (1 + warm * 0.35), base[2] * shade * (1 - warm * 0.5), 1);
    }
    out.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  };
  // Clusters through a rounded body: mostly near its skin, some within so it
  // never looks hollow, each two crossed sprays.
  const body = (o: {
    cy: number;
    rx: number;
    ry: number;
    clusters: number;
    size: number;
    kind: number;
    lobes: number;
    floor?: number;
    at?: [number, number];
    tall?: number;
  }) => {
    const tall = o.tall ?? 1;
    for (let i = 0; i < o.clusters; i++) {
      const h = 1 - (2 * (i + 0.5)) / o.clusters,
        ring = Math.sqrt(1 - h * h),
        around = i * 2.39996 + seed,
        depth = i % 4 === 0 ? 0.35 + hash(i, seed) * 0.25 : 0.72 + hash(i, seed + 1) * 0.28,
        lobe = 1 + o.lobes * Math.sin(around * 2 + seed + h * 4),
        out3: V = [Math.cos(around) * ring, h, Math.sin(around) * ring];
      const centre: V = [
        (o.at?.[0] ?? 0) + out3[0] * o.rx * depth * lobe,
        o.cy + h * o.ry * depth,
        (o.at?.[1] ?? 0) + out3[2] * o.rx * depth * lobe,
      ];
      if (o.floor !== undefined && centre[1] < o.floor) centre[1] = o.floor + hash(i, seed + 2) * 0.05;
      const light = unit([out3[0], out3[1] * 0.8 + 0.45, out3[2]]),
        shade = (0.5 + depth * 0.5) * (0.74 + (h * 0.5 + 0.5) * 0.36) * (0.88 + hash(i, seed + 4) * 0.24),
        warm = (hash(i, seed + 5) - 0.4) * 0.3,
        size = o.size * (0.8 + hash(i, seed + 6) * 0.45);
      const spin = hash(i, seed + 7) * Math.PI,
        lean = (hash(i, seed + 8) - 0.5) * 1.1,
        up = unit([Math.sin(lean) * Math.cos(spin), Math.cos(lean), Math.sin(lean) * Math.sin(spin)]);
      const flat = unit(cross(up, [Math.cos(spin * 2), 0.25, Math.sin(spin * 2)])),
        other = unit(cross(up, flat));
      for (const across of [flat, other])
        card(
          centre,
          across.map((v, k) => v * size * (k === 1 ? tall : 1)) as V,
          up.map((v, k) => v * size * (k === 1 ? tall : 1)) as V,
          o.kind,
          light,
          shade,
          warm,
        );
    }
  };
  if (shape === "crown") body({ cy: 0.66, rx: 0.25, ry: 0.3, clusters: 46, size: 0.125, kind: spray.broadleaf, lobes: 0.16 });
  else if (shape === "sparseCrown") body({ cy: 0.7, rx: 0.2, ry: 0.24, clusters: 26, size: 0.115, kind: spray.broadleaf, lobes: 0.3 });
  else if (shape === "tornCrown") body({ cy: 0.7, rx: 0.17, ry: 0.22, clusters: 14, size: 0.11, kind: spray.torn, lobes: 0.4 });
  else if (shape === "bush") body({ cy: 0.5, rx: 0.4, ry: 0.42, clusters: 16, size: 0.27, kind: spray.fine, lobes: 0.18, floor: 0.2 });
  // Thyme or thorny burnet, a tight dome on the ground.
  else if (shape === "cushion") body({ cy: 0.2, rx: 0.36, ry: 0.24, clusters: 15, size: 0.17, kind: spray.fine, lobes: 0.12, floor: 0.12 });
  else if (shape === "scrub") {
    // Holly oak: dense, prickly and dark, a different habit for each variant.
    const kind = spray.fine,
      // Wider than it is high, so its sprays are drawn out upward to come out round.
      tall = 1.8;
    if (variant % 4 === 0) {
      // A low mound spreading over the ground.
      body({ cy: 0.36, rx: 0.36, ry: 0.42, clusters: 18, size: 0.2, kind, tall, lobes: 0.2, floor: 0.14 });
      body({ cy: 0.2, rx: 0.42, ry: 0.14, clusters: 14, size: 0.17, kind, tall, lobes: 0.15, floor: 0.12, at: [0.03, -0.02] });
    } else if (variant % 4 === 1) {
      // Upright clumps, one standing over the rest.
      body({ cy: 0.62, rx: 0.2, ry: 0.36, clusters: 14, size: 0.18, kind, tall, lobes: 0.2, at: [0.08, -0.05] });
      body({ cy: 0.36, rx: 0.19, ry: 0.3, clusters: 10, size: 0.17, kind, tall, lobes: 0.2, floor: 0.14, at: [-0.24, 0.16] });
      body({ cy: 0.3, rx: 0.2, ry: 0.24, clusters: 10, size: 0.17, kind, tall, lobes: 0.2, floor: 0.13, at: [0.18, 0.24] });
    } else if (variant % 4 === 2) {
      // Cut by the wind off the sea: low to the west, lifting eastward.
      for (let i = 0; i < 4; i++)
        body({
          cy: 0.2 + i * 0.13,
          rx: 0.17,
          ry: 0.14 + i * 0.07,
          clusters: 9,
          size: 0.17,
          kind,
          tall,
          lobes: 0.2,
          floor: 0.12,
          at: [-0.33 + i * 0.21, (hash(i, seed) - 0.5) * 0.25],
        });
    } else {
      // Half dead: bare twigs show through what leaf is left.
      body({ cy: 0.45, rx: 0.32, ry: 0.4, clusters: 13, size: 0.2, kind: spray.torn, tall, lobes: 0.35, floor: 0.16 });
      body({ cy: 0.3, rx: 0.24, ry: 0.2, clusters: 9, size: 0.16, kind, tall, lobes: 0.3, floor: 0.12, at: [-0.12, 0.1] });
    }
  } else if (shape === "poplar") {
    // A tall column of upswept sprays, fullest a third of the way up.
    const clusters = 40;
    for (let i = 0; i < clusters; i++) {
      const t = (i + 0.5) / clusters,
        around = i * 2.39996 + seed,
        width = 0.115 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.84) ** 0.8) + 0.012,
        depth = i % 4 === 0 ? 0.3 : 0.75 + hash(i, seed) * 0.35,
        dir: V = [Math.cos(around), 0, Math.sin(around)];
      const centre: V = [dir[0] * width * depth, 0.16 + t * 0.82, dir[2] * width * depth],
        size = 0.058 + width * 0.32,
        up = unit([dir[0] * 0.28, 1, dir[2] * 0.28]),
        side = unit(cross(up, dir)),
        shade = (0.55 + depth * 0.42) * (0.8 + t * 0.28) * (0.88 + hash(i, seed + 2) * 0.24),
        light = unit([dir[0], 0.5, dir[2]]);
      for (const across of [side, unit(cross(up, side))])
        card(
          centre,
          across.map((v) => v * size) as V,
          up.map((v) => v * size * 1.5) as V,
          spray.fine,
          light,
          shade,
          (hash(i, seed + 3) - 0.45) * 0.25,
        );
    }
  } else {
    // A fir: whorls of drooping boughs, shorter toward the leader.
    const tiers = 9;
    for (let tier = 0; tier < tiers; tier++) {
      const t = tier / (tiers - 1),
        y = 0.2 + t * 0.7,
        reach = 0.25 * (1 - t * 0.82),
        boughs = 8 - Math.floor(t * 3);
      for (let i = 0; i < boughs; i++) {
        const angle = ((i + (tier % 2) * 0.5) / boughs) * Math.PI * 2 + seed + (hash(i, tier + seed) - 0.5) * 0.35,
          length = reach * (0.82 + hash(i, tier + seed + 5) * 0.36),
          droop = 0.42 - t * 0.5 + (hash(i, tier + seed + 9) - 0.5) * 0.2,
          dir: V = [Math.cos(angle) * Math.cos(droop), -Math.sin(droop), Math.sin(angle) * Math.cos(droop)],
          roll = (hash(i, tier + 40) - 0.5) * 0.9,
          flat: V = [-Math.sin(angle), 0, Math.cos(angle)],
          across = unit(add(flat, cross(dir, flat), roll));
        card(
          [0, y, 0],
          across.map((v) => v * length * 0.5) as V,
          dir.map((v) => v * length * 0.54) as V,
          spray.needles,
          unit([Math.cos(angle), 0.75, Math.sin(angle)]),
          (0.68 + t * 0.34) * (0.86 + hash(i, tier + 60) * 0.28),
          (hash(i, tier + 70) - 0.5) * 0.16,
          0,
        );
      }
    }
    for (const angle of [0, Math.PI / 2])
      card(
        [0, 0.84, 0],
        [Math.cos(angle + seed) * 0.05, 0, Math.sin(angle + seed) * 0.05],
        [0, 0.09, 0],
        spray.needles,
        [0, 1, 0],
        1,
        0,
        0,
      );
  }
  return out;
}

/** A tree crown among the backdrop's painted shapes: a big green dome or a spire. */
export const isFarCrown = (b: BackdropBox) => {
  if ((b.shape !== "crown" && b.shape !== "spire") || b.h < 2.2 || b.w < 1.2) return false;
  const [r, g, blue] = linear(b.color);
  return g >= r && g > blue;
};
/** The crowns as a worker sends them. */
export interface FarCrowns {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
}
export function farCrownArrays(boxes: readonly BackdropBox[]): FarCrowns {
  const { positions, normals, uvs, colors, indices } = farCrowns(boxes);
  return {
    positions: Float32Array.from(positions),
    normals: Float32Array.from(normals),
    uvs: Float32Array.from(uvs),
    colors: Float32Array.from(colors),
    indices: Uint32Array.from(indices),
  };
}
/** Leaf crowns in place of those shapes, all in one mesh. */
export function farCrowns(boxes: readonly BackdropBox[]): FoliageGeometry {
  const out: FoliageGeometry = { positions: [], normals: [], uvs: [], indices: [], colors: [] };
  for (const [i, b] of boxes.entries()) {
    const fir = b.shape === "spire",
      crown = foliageGeometry(fir ? "pine" : "sparseCrown", i, b.color),
      start = out.positions.length / 3,
      // The crown's own span within a unit tree, stretched to fill the shape.
      foot = fir ? 0.1 : 0.4,
      top = fir ? 1.02 : 1.0,
      across = fir ? 0.5 : 0.56,
      turn = i * 1.7,
      c = Math.cos(turn),
      s = Math.sin(turn);
    for (let k = 0; k < crown.positions.length; k += 3) {
      const [x, y, z] = [crown.positions[k], crown.positions[k + 1], crown.positions[k + 2]],
        [nx, ny, nz] = [crown.normals[k], crown.normals[k + 1], crown.normals[k + 2]];
      out.positions.push(
        b.x + ((x * c - z * s) / across) * b.w,
        b.y + ((y - foot) / (top - foot)) * b.h,
        b.z + ((x * s + z * c) / across) * b.d,
      );
      out.normals.push(nx * c - nz * s, ny, nx * s + nz * c);
    }
    for (const v of crown.uvs) out.uvs.push(v);
    for (const v of crown.colors) out.colors.push(v);
    for (const v of crown.indices) out.indices.push(v + start);
  }
  return out;
}
