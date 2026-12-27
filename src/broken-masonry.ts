// How a wall breaks: brick by brick. The crown a shell left along its top,
// the toothed ends where the next bay has gone, plaster off in ragged pieces,
// shrapnel pocks, and the brick lying along its foot. Drawn only: the
// collision under a wall stays its one box, so nothing here stands out far
// enough to be taken for cover.
import type { Box, MapDefinition } from "./map";
import type { ArchitectureMesh, ArchitectureSurface } from "./architecture-geometry";
import { scatterHash } from "./ground-scatter";

type P3 = [number, number, number];
type RGB = [number, number, number];
/** Metres one architectural tile covers. */
const tile = 1.6;
const flat01 = (n: number) => Math.max(0, Math.min(1, n));
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as RGB;
const shaded = (c: RGB, k: number) => c.map((v) => flat01(v * k)) as RGB;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);

/** Smooth noise 0..1 over a line or a plane, the same for every wall it runs through. */
export function wallNoise(x: number, y: number, salt = 0) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    tx = ease(x - ix),
    ty = ease(y - iy),
    at = (i: number, j: number) => scatterHash(ix + i, iy + j, salt, 11);
  return lerp(lerp(at(0, 0), at(1, 0), tx), lerp(at(0, 1), at(1, 1), tx), ty);
}

/**
 * How light a point on a wall's face is, for its vertex colour: broad stains
 * that take no notice of the 1.6 m tile, and damp and splashed mud at the foot.
 */
export function wallWeather(along: number, y: number, foot: number) {
  const stain = 0.6 * wallNoise(along / 2.7, y / 1.9, 3) + 0.4 * wallNoise(along / 1.1, y / 2.6, 5),
    damp = 1 - flat01((y - foot) / (0.45 + 0.5 * wallNoise(along / 0.9, 0, 7)));
  return (0.84 + 0.27 * stain) * (1 - 0.34 * damp);
}

/** Gathers faces for one wall. Points are along it, up, and through it. */
class Rubble {
  constructor(
    private readonly mesh: ArchitectureMesh,
    private readonly alongX: boolean,
  ) {}
  private world(p: P3): P3 {
    return this.alongX ? p : [p[2], p[1], p[0]];
  }
  /** A flat face with its corners in order either way round; `n` says which side is out. */
  face(points: P3[], n: P3, color: RGB | RGB[], uv: (p: P3) => [number, number]) {
    const m = this.mesh,
      k = m.positions.length / 3,
      w = points.map((p) => this.world(p)),
      out = this.world(n),
      a = w[1].map((v, i) => v - w[0][i]),
      b = w[2].map((v, i) => v - w[0][i]),
      cross = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      front = cross[0] * out[0] + cross[1] * out[1] + cross[2] * out[2] > 0;
    w.forEach((p, i) => {
      const c = Array.isArray(color[0]) ? (color as RGB[])[i] : (color as RGB);
      m.positions.push(...p);
      m.normals.push(...out);
      m.uvs.push(...uv(points[i]));
      m.colors.push(c[0], c[1], c[2], 1);
    });
    for (let i = 1; i + 1 < points.length; i++) m.indices.push(k, front ? k + i : k + i + 1, front ? k + i + 1 : k + i);
  }
  /** Upright brickwork without its underside, bonded with the wall it stands on. */
  block(u0: number, u1: number, y0: number, y1: number, v0: number, v1: number, side: RGB, top: RGB, lift: P3) {
    const across = (p: P3): [number, number] => [(p[0] + lift[0]) / tile, (p[1] + lift[1]) / tile],
      through = (p: P3): [number, number] => [(p[2] + lift[2]) / tile, (p[1] + lift[1]) / tile],
      over = (p: P3): [number, number] => [(p[0] + lift[0]) / tile, (p[2] + lift[2]) / tile];
    for (const [v, n] of [
      [v0, -1],
      [v1, 1],
    ])
      this.face(
        [
          [u0, y0, v],
          [u1, y0, v],
          [u1, y1, v],
          [u0, y1, v],
        ],
        [0, 0, n],
        side,
        across,
      );
    for (const [u, n] of [
      [u0, -1],
      [u1, 1],
    ])
      this.face(
        [
          [u, y0, v0],
          [u, y0, v1],
          [u, y1, v1],
          [u, y1, v0],
        ],
        [n, 0, 0],
        shaded(side, 0.9),
        through,
      );
    this.face(
      [
        [u0, y1, v0],
        [u1, y1, v0],
        [u1, y1, v1],
        [u0, y1, v1],
      ],
      [0, 1, 0],
      top,
      over,
    );
  }
  /** A loose piece lying anyhow. */
  loose(at: P3, size: P3, turn: number, pitch: number, color: RGB) {
    const ct = Math.cos(turn),
      st = Math.sin(turn),
      cp = Math.cos(pitch),
      sp = Math.sin(pitch),
      x: P3 = [ct * cp, sp, st * cp],
      y: P3 = [-ct * sp, cp, -st * sp],
      z: P3 = [-st, 0, ct],
      axes = [x, y, z];
    for (let k = 0; k < 3; k++)
      for (const s of [-1, 1]) {
        // The underside is never seen.
        if (k === 1 && s < 0) continue;
        const i = (k + 1) % 3,
          j = (k + 2) % 3,
          corner = (a: number, b: number): P3 =>
            [0, 1, 2].map(
              (q) => at[q] + (axes[k][q] * s * size[k]) / 2 + (axes[i][q] * a * size[i]) / 2 + (axes[j][q] * b * size[j]) / 2,
            ) as P3,
          points = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)],
          places: [number, number][] = [
            [0, 0],
            [size[i] / tile, 0],
            [size[i] / tile, size[j] / tile],
            [0, size[j] / tile],
          ];
        this.face(points, axes[k].map((q) => q * s) as P3, shaded(color, k === 1 ? 1.1 : 0.88), (p) => places[points.indexOf(p)]);
      }
  }
}

/** What stands at each end of a wall: how high (world), or undefined for an end that is an opening's. */
export interface WallEnds {
  low?: number;
  high?: number;
}
const wallsOf = new WeakMap<MapDefinition["boxes"], Map<string, Box[]>>();
/**
 * How high the house still stands just past each end of one of its walls, as
 * the map was built. An end beside a door or a window is left square.
 */
export function wallEnds(map: MapDefinition, b: Box): WallEnds {
  let walls = wallsOf.get(map.boxes);
  if (!walls) {
    walls = new Map();
    for (const q of map.boxes) {
      const a = q.architecture;
      if (!a?.ruin || !(a.part === "wall" || q.id?.includes("-corner-pier-") || q.id?.includes("-chimney-"))) continue;
      const list = walls.get(a.building);
      if (list) list.push(q);
      else walls.set(a.building, [q]);
    }
    wallsOf.set(map.boxes, walls);
  }
  const alongX = b.w > b.d,
    half = Math.max(b.w, b.d) / 2,
    foot = b.baseY ?? 0,
    own = walls.get(b.architecture!.building) ?? [],
    reach = own.map((q) => (alongX ? [q.x - q.w / 2, q.x + q.w / 2] : [q.z - q.d / 2, q.z + q.d / 2])),
    first = Math.min(...reach.map((q) => q[0])),
    last = Math.max(...reach.map((q) => q[1])),
    end = (s: -1 | 1) => {
      // Past the house's own corner there was never any wall to break off.
      const past = (alongX ? b.x : b.z) + s * (half + 0.75);
      if (past < first || past > last) return undefined;
      const x = b.x + (alongX ? s * (half + 0.12) : 0),
        z = b.z + (alongX ? 0 : s * (half + 0.12));
      let top = foot;
      for (const q of own)
        if (q !== b && Math.abs(q.x - x) < q.w / 2 + 0.02 && Math.abs(q.z - z) < q.d / 2 + 0.02) top = Math.max(top, (q.baseY ?? 0) + q.h);
      return top;
    };
  // A half-bay pier stands beside its opening on the inner side.
  const pier = b.id?.match(/-pier-([ab])$/)?.[1];
  return { ...(pier === "a" ? {} : { low: end(-1) }), ...(pier === "b" ? {} : { high: end(1) }) };
}

const brickHigh = 0.08,
  brickLong = 0.229;

export interface BrokenWall {
  b: Box;
  mesh: (surface: ArchitectureSurface) => ArchitectureMesh;
  tint: string;
  surface: ArchitectureSurface;
  ends?: WallEnds;
}

/** The ragged brickwork left along the top of a wall that lost what stood on it. */
export function brokenCrown({ b, mesh, tint, surface, ends }: BrokenWall) {
  const alongX = b.w > b.d,
    length = Math.max(b.w, b.d),
    thick = Math.min(b.w, b.d),
    from = (alongX ? b.x : b.z) - length / 2,
    line = alongX ? b.z : b.x,
    top = b.h / 2,
    over = (b.baseY ?? 0) + b.h,
    r = new Rubble(mesh(surface), alongX),
    body = rgb(tint),
    // Raw broken faces are paler and dustier than the weathered front.
    raw = body.map((v, i) => lerp(v, [0.74, 0.68, 0.6][i], 0.35)) as RGB,
    lift: P3 = [from + length / 2, over - top, line];
  // Whole courses only; the front and the back of the wall break apart from each other.
  const heightAt = (u: number, skin: number) => {
    const w = from + u;
    let rise =
      0.62 * wallNoise(w / 0.95, line * 3.1 + skin * 0.6, 21) -
      0.17 +
      (scatterHash(Math.round(w / brickLong), Math.round(line * 8), skin, 22) - 0.5) * 0.15;
    // Climbing toward a taller wall beside it, the way a bay falls away from what holds.
    for (const [side, away] of [
      [ends?.low, u],
      [ends?.high, length - u],
    ] as const)
      if (side !== undefined && side > over + 0.35) rise += 0.42 * Math.max(0, 1 - away / 0.75) ** 1.4;
    return Math.round(Math.max(0, Math.min(0.62, rise)) / brickHigh) * brickHigh;
  };
  const count = Math.max(2, Math.round(length / brickLong)),
    step = length / count;
  for (const skin of [0, 1]) {
    const v0 = skin ? 0 : -thick / 2,
      v1 = skin ? thick / 2 : 0;
    for (let i = 0; i < count; ) {
      const h = heightAt((i + 0.5) * step, skin);
      let j = i + 1;
      while (j < count && heightAt((j + 0.5) * step, skin) === h) j++;
      if (h > 0) {
        const u0 = i * step - length / 2,
          u1 = j * step - length / 2,
          k = wallWeather(from + (u0 + u1) / 2 + length / 2, over, over - 3);
        r.block(u0, u1, top, top + h, v0, v1, shaded(body, k), shaded(raw, 0.94 + scatterHash(i, skin, 3, 23) * 0.12), lift);
      }
      i = j;
    }
  }
  // Bricks knocked loose and left lying up there.
  for (let i = 0; i < Math.round(length * 1.1); i++) {
    const s = Math.round(from * 7 + i * 31 + line * 13),
      u = (scatterHash(s, 1, 0, 24) - 0.5) * (length - 0.3),
      skin = scatterHash(s, 2, 0, 24) < 0.5 ? 0 : 1,
      y = heightAt(u + length / 2, skin);
    r.loose(
      [u, top + y + 0.03, (skin ? 1 : -1) * thick * 0.24],
      [0.22, 0.07, 0.11],
      scatterHash(s, 3, 0, 24) * Math.PI,
      (scatterHash(s, 4, 0, 24) - 0.5) * 0.3,
      shaded(raw, 0.8 + scatterHash(s, 5, 0, 24) * 0.3),
    );
  }
}

/** The toothed upright edge where the bay beside a standing wall has gone. */
export function brokenEnds({ b, mesh, tint, surface, ends }: BrokenWall, most = 3) {
  if (!ends) return;
  const alongX = b.w > b.d,
    length = Math.max(b.w, b.d),
    thick = Math.min(b.w, b.d),
    mid = alongX ? b.x : b.z,
    line = alongX ? b.z : b.x,
    foot = b.baseY ?? 0,
    r = new Rubble(mesh(surface), alongX),
    body = rgb(tint),
    raw = body.map((v, i) => lerp(v, [0.74, 0.68, 0.6][i], 0.3)) as RGB;
  for (const [side, height] of [
    [-1, ends.low],
    [1, ends.high],
  ] as const) {
    if (height === undefined || height > foot + b.h - 0.3) continue;
    const gone = Math.max(foot, height),
      rows = Math.floor((foot + b.h - gone) / (brickHigh * 2));
    for (let i = 0; i < rows; i++) {
      const y0 = gone + i * brickHigh * 2,
        // More is left near the foot of the break than at its head.
        lean = 1 - i / rows,
        s = Math.round(mid * 7 + side) * 100 + i,
        reach = Math.min(most, Math.round((scatterHash(s, 1, Math.round(line * 8), 25) * 1.5 + lean * 1.1 - 0.35) * 2) / 2);
      if (reach <= 0) continue;
      const out = side * (length / 2 + reach * brickLong * 0.75),
        skin = scatterHash(s, 2, Math.round(line * 8), 25),
        v0 = skin < 0.3 ? 0 : -thick / 2,
        v1 = skin > 0.7 ? 0 : thick / 2,
        near = side * (length / 2 - 0.01),
        base = y0 - foot - b.h / 2;
      r.block(
        Math.min(near, out),
        Math.max(near, out),
        base,
        base + brickHigh * (scatterHash(s, 3, 0, 25) < 0.35 ? 1 : 2),
        v0,
        v1,
        shaded(raw, 0.8 + scatterHash(s, 4, 0, 25) * 0.24),
        raw,
        [mid, foot + b.h / 2, line],
      );
    }
  }
}

/** Brick, mortar and dust lying along the outside of a ruined wall's foot. */
export function brickSpill({ b, mesh, tint, surface }: BrokenWall, side: -1 | 1, dirt: ArchitectureSurface = surface) {
  const alongX = b.w > b.d,
    length = Math.max(b.w, b.d),
    thick = Math.min(b.w, b.d),
    mid = alongX ? b.x : b.z,
    line = alongX ? b.z : b.x,
    foot = -b.h / 2,
    heap = new Rubble(mesh(dirt), alongX),
    r = new Rubble(mesh(surface), alongX),
    body = rgb(tint),
    // Lime and brick dust trodden into mud, not the clean white of new plaster.
    dust = body.map((v, i) => lerp(v, [0.6, 0.54, 0.45][i], 0.55) * (dirt === "plaster" ? 0.7 : 1)) as RGB;
  const pale = body.map((v, i) => lerp(v, [0.72, 0.64, 0.55][i], 0.28)) as RGB;
  // How much came down here, running on from one bay to the next.
  const heaped = (u: number) => flat01(wallNoise((mid + u) / 1.7, line * 2.3 + side, 31) * 1.8 - 0.42);
  const width = (u: number) => 0.3 + heaped(u) * 0.75,
    rise = (u: number) => heaped(u) * 0.34;
  const cells = Math.max(1, Math.round(length / 0.42)),
    at = (i: number, k: number): P3 => {
      const u = (i / cells - 0.5) * length,
        lump = (scatterHash(Math.round((mid + u) * 10), k, Math.round(line * 10), 32) - 0.5) * 0.09 * heaped(u);
      return [
        u,
        foot + (k === 0 ? rise(u) + lump : k === 1 ? rise(u) * 0.62 + lump : -0.14),
        side * (thick / 2 + (k === 0 ? 0 : k === 1 ? width(u) * 0.5 : width(u))),
      ];
    };
  const uv = (p: P3): [number, number] => [(p[0] + mid) / tile, (p[2] + line) / tile];
  for (let i = 0; i < cells; i++) {
    if (heaped((i / cells - 0.5) * length) + heaped(((i + 1) / cells - 0.5) * length) <= 0.02) continue;
    for (const k of [0, 1]) {
      const q = [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)],
        fall = q[0][1] - q[3][1],
        run = Math.abs(q[3][2] - q[0][2]),
        n = Math.hypot(fall, run) || 1;
      const edge = shaded(dust, 0.62);
      heap.face(q, [0, run / n, (side * fall) / n], k ? [dust, dust, edge, edge] : dust, uv);
    }
  }
  // A wall right across a yard is drawn again in one go when it is hit.
  const pieces = Math.min(110, Math.round(length * 13));
  for (let i = 0; i < pieces; i++) {
    const s = Math.round(mid * 11 + line * 17) * 64 + i,
      u = (scatterHash(s, 1, side, 33) - 0.5) * length,
      much = heaped(u);
    if (scatterHash(s, 2, side, 33) > much * 1.3 + 0.06) continue;
    const t = scatterHash(s, 3, side, 33),
      lump = scatterHash(s, 4, side, 33) > 0.94,
      // A few bricks still hold together in a lump of wall.
      size: P3 = lump ? [0.26 + t * 0.12, 0.15, 0.2] : [0.12 + scatterHash(s, 5, side, 33) * 0.11, 0.07, 0.11],
      out = 0.06 + t * (width(u) + 0.25),
      y = rise(u) * Math.max(0, 1 - out / width(u)) + size[1] * 0.3;
    r.loose(
      [u, foot + y, side * (thick / 2 + out)],
      size,
      scatterHash(s, 6, side, 33) * Math.PI * 2,
      (scatterHash(s, 7, side, 33) - 0.5) * 0.9,
      shaded(i % 3 ? pale : dust, 0.78 + scatterHash(s, 8, side, 33) * 0.34),
    );
  }
}

/** A sprinkle of shrapnel over a wall's face: pale chips with dark hearts. */
export function shrapnelPocks({ b, mesh, tint, surface }: BrokenWall, side: -1 | 1, missed: (u: number, y: number, r: number) => boolean) {
  const alongX = b.w > b.d,
    length = Math.max(b.w, b.d),
    thick = Math.min(b.w, b.d),
    mid = alongX ? b.x : b.z,
    line = alongX ? b.z : b.x,
    r = new Rubble(mesh(surface), alongX),
    body = rgb(tint),
    raw = body.map((v, i) => lerp(v, [0.86, 0.78, 0.68][i], 0.34)) as RGB,
    heart = shaded(body, 0.55);
  const s0 = Math.round(mid * 13 + line * 29 + (b.baseY ?? 0) * 7) + side,
    bursts = scatterHash(s0, 0, 0, 41) < 0.55 ? 1 : 0;
  const count = 3 + bursts * 11,
    cu = (scatterHash(s0, 1, 0, 41) - 0.5) * length * 0.7,
    cy = (scatterHash(s0, 2, 0, 41) - 0.5) * b.h * 0.6;
  for (let i = 0; i < count; i++) {
    const s = s0 * 40 + i,
      near = i >= 3,
      angle = scatterHash(s, 3, 0, 41) * Math.PI * 2,
      far = scatterHash(s, 4, 0, 41) ** 1.4 * 0.75,
      u = near ? cu + Math.cos(angle) * far : (scatterHash(s, 5, 0, 41) - 0.5) * length,
      y = near ? cy + Math.sin(angle) * far * 0.8 : (scatterHash(s, 6, 0, 41) - 0.5) * b.h,
      size = 0.025 + scatterHash(s, 7, 0, 41) ** 2 * 0.075;
    if (Math.abs(u) > length / 2 - size - 0.03 || Math.abs(y) > b.h / 2 - size - 0.03 || !missed(u, y + b.h / 2, size)) continue;
    for (const [k, grow, colour] of [
      [0, 1, raw],
      [1, 0.5, heart],
    ] as const) {
      const v = side * (thick / 2 + 0.014 + k * 0.005);
      r.face(
        Array.from({ length: 6 }, (_, q) => {
          const a = (q / 6) * Math.PI * 2 + angle,
            reach = size * grow * (0.7 + scatterHash(s, q, k, 42) * 0.55);
          return [u + Math.cos(a) * reach, y + Math.sin(a) * reach + k * size * 0.12, v] as P3;
        }),
        [0, 0, side],
        colour,
        (p) => [(p[0] + mid) / tile, p[1] / tile],
      );
    }
  }
}

/**
 * The outline of plaster come away from a wall, as offsets from its middle in
 * halves of its size: mostly round, bitten in along the courses.
 */
export function flakeOutline(seed: number, points = 13): [number, number][] {
  return Array.from({ length: points }, (_, i) => {
    const a = ((i + (scatterHash(seed, i, 1, 51) - 0.5) * 0.7) / points) * Math.PI * 2,
      reach = 0.6 + scatterHash(seed, i, 2, 51) * 0.4;
    return [Math.cos(a) * reach, Math.sin(a) * reach];
  });
}
