import type { BackdropBox } from "./backdrop";
import { baseGroundHeight, hillHeight, groundHeight, type Box, type MapDefinition, type WireSegment } from "./map";
import type { Vec } from "./engine/vec";
import { floodSurface } from "./standing-water";

// No-man's land dressing: wire belts (simulated in map.wireBelts and cut by
// blasts), water standing in the old craters, and the debris of earlier
// fighting. Ponds and debris are presentation only, and debris lies flat, so
// it can never pose as cover.

const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 5.17) * 43758.5453;
  return s - Math.floor(s);
};

/** A low wire fence set on open ground as cover (a redoubt's apron), not a canopy men crawl under. */
export const isGroundWire = (b: Box, map: MapDefinition) =>
  b.kind === "wire" && !!map.wireBelts?.length && (b.baseY ?? 0) <= baseGroundHeight(b.x, b.z, map) + 0.3;
/** Every length of wire drawn on the ground: the belts, then the fences. */
export const groundWire = (map: MapDefinition): WireSegment[] => [
  ...(map.wireBelts ?? []),
  ...map.boxes.filter((b) => isGroundWire(b, map)).map((b) => ({ id: b.id!, team: "blue" as const, x: b.x, z: b.z, w: b.w, d: b.d })),
];

// One row of short pickets along the fence with two strands and a loose coil,
// each picket on the ground under it.
function fenceGeometry(map: MapDefinition, s: WireSegment) {
  const boxes: BackdropBox[] = [],
    lines: number[] = [],
    alongX = s.w > s.d,
    length = Math.max(s.w, s.d),
    spans = Math.max(1, Math.round(length / 1.5));
  const at = (t: number, up: number, off = 0) => {
    const x = s.x + (alongX ? (t - 0.5) * length : off),
      z = s.z + (alongX ? off : (t - 0.5) * length);
    return [x, groundHeight(x, z, map) + up, z];
  };
  for (let i = 0; i <= spans; i++) {
    const [x, y, z] = at(i / spans, -0.15);
    boxes.push({ x, y, z, w: 0.07, h: 0.95, d: 0.07, color: "#3a332a" });
    if (!i) continue;
    for (const h of [0.35, 0.7]) {
      const sag = at((i - 0.5) / spans, h - 0.05);
      lines.push(...at((i - 1) / spans, h), ...sag, ...sag, ...at(i / spans, h));
    }
  }
  const turns = Math.round(length / 0.32) * 8;
  for (let i = 0; i < turns; i++)
    for (const k of [i, i + 1]) {
      const a = (k / 8) * Math.PI * 2;
      lines.push(...at(k / turns, 0.36 + Math.sin(a) * 0.32, Math.cos(a) * 0.32));
    }
  return { boxes, lines };
}

// Pickets, strands, apron wire and a coil for an intact segment; a few
// broken stakes and a low tangle where a blast has cut one. How many of each
// depends on the segment and its cut alone, never on the ground: the meshes
// (src/render/wire-belts.ts) keep a place for them.
export function wireSegmentGeometry(map: MapDefinition, s: WireSegment, n: number, isCut: boolean) {
  const boxes: BackdropBox[] = [],
    lines: number[] = [];
  if (Math.min(s.w, s.d) < 1) return fenceGeometry(map, s);
  // Along z below; one laid along x (an engineer's) is worked out turned, and turned back.
  const turned = s.w > s.d;
  if (turned) s = { ...s, x: s.z, z: s.x, w: s.d, d: s.w };
  const ground = (x: number, z: number) => (turned ? groundHeight(z, x, map) : groundHeight(x, z, map));
  const line = (a: number[], b: number[]) => lines.push(...a, ...b);
  {
    const z0 = s.z - s.d / 2,
      z1 = s.z + s.d / 2,
      rows = [s.x - s.w / 2 + 0.5, s.x + s.w / 2 - 0.5];
    if (isCut) {
      for (let i = 0; i < 3; i++) {
        const x = s.x + (hash(n * 3 + i) - 0.5) * s.w,
          z = z0 + hash(n * 5 + i) * s.d;
        boxes.push({
          x,
          y: ground(x, z) - 0.05,
          z,
          w: 0.06,
          h: 0.5 + hash(n + i) * 0.5,
          d: 0.06,
          lean: 0.6 + hash(n * 7 + i),
          yaw: hash(n * 11 + i) * 6,
          color: "#3a332a",
        });
      }
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 4,
          r = 0.5 + 0.3 * Math.sin(i * 1.3);
        const p = (k: number) => {
          const t = a + k * 0.7,
            x = s.x + Math.cos(t) * r * 1.2,
            z = s.z + Math.sin(t) * r * 1.6;
          return [x, ground(x, z) + 0.12 + 0.1 * Math.sin(t * 3), z];
        };
        line(p(0), p(1));
      }
      return turned ? turnBack(boxes, lines) : { boxes, lines };
    }
    for (const [r, x] of rows.entries()) {
      const posts: number[][] = [];
      for (let z = z0 + r; z <= z1 + 0.01; z += 2) {
        const y = ground(x, z);
        boxes.push({ x, y: y - 0.1, z, w: 0.06, h: 1.25 + hash(n * 13 + z) * 0.12, d: 0.06, color: "#3a332a" });
        posts.push([x, y, z]);
      }
      for (const h of [0.35, 0.75, 1.08])
        for (let i = 1; i < posts.length; i++) {
          const a = [posts[i - 1][0], posts[i - 1][1] + h, posts[i - 1][2]],
            b = [posts[i][0], posts[i][1] + h, posts[i][2]];
          const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.06, (a[2] + b[2]) / 2];
          line(a, mid);
          line(mid, b);
          for (const f of [0.25, 0.5, 0.75]) {
            const p = [a[0], a[1] + (b[1] - a[1]) * f - 0.04, a[2] + (b[2] - a[2]) * f];
            line([p[0] - 0.03, p[1] + 0.03, p[2] - 0.03], [p[0] + 0.03, p[1] - 0.03, p[2] + 0.03]);
          }
        }
    }
    // Apron wires from one row's post tops to the other row's feet.
    for (let z = z0; z <= z1 + 0.01; z += 2) {
      const [a, b] = rows;
      line([a, ground(a, z) + 1.05, z], [b, ground(b, z + 1) + 0.15, z + 1]);
    }
    let previous: number[] | null = null;
    for (let z = z0; z <= z1; z += 0.04) {
      const t = (z / 0.32) * Math.PI * 2,
        x = s.x - Math.cos(t) * 0.42,
        point = [x, ground(x, z) + 0.48 + Math.sin(t) * 0.42, z];
      if (previous) line(previous, point);
      previous = point;
    }
  }
  return turned ? turnBack(boxes, lines) : { boxes, lines };
}

const turnBack = (boxes: BackdropBox[], lines: number[]) => ({
  boxes: boxes.map((b) => ({ ...b, x: b.z, z: b.x })),
  lines: lines.map((v, i) => (i % 3 === 0 ? lines[i + 2] : i % 3 === 2 ? lines[i - 2] : v)),
});

// `radius` is how far the water reaches in its narrowest direction (footstep
// splashes use it). `edge` is the drawn outline: one radius per direction,
// running a little past the waterline under the bank so the ground clips the
// water instead of a flat disc floating over the lower parts of the bowl.
export type CraterPond = { x: number; z: number; y: number; radius: number; edge: number[] };
// Standing water in each authored crater: a little above the bowl's floor and
// only where the bowl holds it, its level lowered until the rim closes all round.
const ponds = new WeakMap<object, CraterPond[]>();
export const pondDirections = 24;
export function craterPonds(map: MapDefinition): CraterPond[] {
  const source = map.terrain;
  if (!source) return [];
  let cached = ponds.get(source);
  if (cached) return cached;
  cached = [];
  // Shell scars are irregular ovals; their narrower half-axis bounds the water.
  const scars = map.noMansLand?.scarPonds
    ? (source.shellScars ?? []).map((s) => ({ x: s.x, z: s.z, radius: Math.min(s.radiusX, s.radiusZ) }))
    : [];
  for (const c of [...(source.craters ?? []), ...scars]) {
    const pond = fillCrater(c, map, 0.16, 0.03);
    // A hole under a flooded valley (src/standing-water.ts) has no water of its own.
    if (pond && !((floodSurface(pond.x, pond.z, map) ?? -Infinity) > pond.y))
      cached.push({ x: pond.x, z: pond.z, y: pond.y, radius: pond.radius, edge: pond.edge });
  }
  ponds.set(source, cached);
  return cached;
}
// Water standing in one bowl: the deepest level from `deepest` down to
// `shallowest` above its floor at which the rim closes all round.
// `strict` (rising water) also lowers the level until every edge vertex can
// tuck in under a bank that stands clear of the water.
export function fillCrater(
  c: Vec & { radius: number },
  map: MapDefinition,
  deepest: number,
  shallowest: number,
  strict = false,
): (CraterPond & { floor: number }) | undefined {
  const step = 0.05;
  // The bowl's floor: the lowest ground near the middle.
  let floor = Infinity,
    fx = c.x,
    fz = c.z;
  for (let r = 0; r <= c.radius * 0.5; r += 0.25)
    for (let i = 0; i < (r ? 12 : 1); i++) {
      const x = c.x + Math.cos((i / 12) * Math.PI * 2) * r,
        z = c.z + Math.sin((i / 12) * Math.PI * 2) * r,
        h = groundHeight(x, z, map);
      if (h < floor) {
        floor = h;
        fx = x;
        fz = z;
      }
    }
  // Every level walks out over the same points, so each is measured once: a
  // crater's level took up to 16 ms to find with the ground asked every time.
  const reach = Math.ceil((c.radius * 1.5 + 0.6) / step) + 3,
    measured = new Float64Array(pondDirections * reach).fill(NaN);
  // The ground `k` steps out in direction `i`, which is `r` metres.
  const bank = (i: number, k: number, r: number) => {
    const at = i * reach + k;
    if (measured[at] === measured[at]) return measured[at];
    const a = (i / pondDirections) * Math.PI * 2;
    return (measured[at] = groundHeight(fx + Math.cos(a) * r, fz + Math.sin(a) * r, map));
  };
  // Walk out from the floor in each direction to where the ground rises
  // above the water. A side that never closes within the scar would spill,
  // so lower the water and try again.
  for (let depth = deepest; depth >= shallowest; depth -= 0.01) {
    const y = floor + depth,
      shore: number[] = [],
      steps: number[] = [];
    for (let i = 0; i < pondDirections; i++) {
      let r = 0,
        k = 0;
      while (r < c.radius * 1.5 && bank(i, k + 1, r + step) < y) {
        r += step;
        k++;
      }
      if (r >= c.radius * 1.5) break;
      shore.push(r);
      steps.push(k);
    }
    if (shore.length < pondDirections || Math.min(...shore) < 0.6) continue;
    // Carry each edge vertex on until it is safely under the bank.
    let open = false;
    const edge = shore.map((r, i) => {
      let e = r + step,
        k = steps[i] + 1;
      while (e < r + 0.6 && bank(i, k, e) < y + 0.05) {
        e += step;
        k++;
      }
      if (!strict) return e + 0.1;
      if (bank(i, k, e) < y + 0.03) open = true;
      return e;
    });
    if (open) continue;
    // Where bowls overlap the shore is ragged: the outline's straight sides
    // between vertices (and the vertices themselves) must stay under the bank, or the water shows.
    const n = edge.length;
    const chordsBuried = edge.every((e, i) =>
      [0, 0.25, 0.5, 0.75].every((t) => {
        const a = (i / n) * Math.PI * 2,
          b = ((i + 1) / n) * Math.PI * 2,
          f = edge[(i + 1) % n];
        return (
          groundHeight(fx + Math.cos(a) * e * (1 - t) + Math.cos(b) * f * t, fz + Math.sin(a) * e * (1 - t) + Math.sin(b) * f * t, map) >= y
        );
      }),
    );
    if (!chordsBuried) continue;
    return { x: fx, z: fz, y, floor, radius: Math.min(...shore) - 0.05, edge };
  }
  return undefined;
}
export const inCraterPond = (p: Vec, map: MapDefinition) =>
  craterPonds(map).some(
    (pond) => Math.hypot(p.x - pond.x, p.z - pond.z) < pond.radius && (p.y ?? groundHeight(p.x, p.z, map)) < pond.y + 0.1,
  );

// Rifles, helmets, planks, spilled sandbags and shell cases, all lying flat.
export function noMansLandDebris(map: MapDefinition): BackdropBox[] {
  const kinds = [
    { w: 0.07, h: 0.06, d: 1.2, color: "#3b3127" },
    { w: 0.3, h: 0.12, d: 0.3, color: "#46503f" },
    { w: 0.3, h: 0.12, d: 0.3, color: "#5b5b52" },
    { w: 0.2, h: 0.04, d: 1.4, color: "#5e4d36" },
    { w: 0.34, h: 0.15, d: 0.5, color: "#74674c" },
    { w: 0.09, h: 0.09, d: 0.3, color: "#7d6838" },
  ];
  const out: BackdropBox[] = [],
    wet = craterPonds(map),
    belts = map.wireBelts ?? [];
  // Seventy pieces across Ypres's 32 m band; the same density on a wider one.
  const width = map.noMansLand?.width ?? 32,
    count = Math.round((70 * width) / 32);
  for (let i = 0; out.length < count && i < count * 6; i++) {
    const x = (hash(i * 1.3) - 0.5) * width + (map.noMansLand?.x ?? 0),
      z = (hash(i * 2.1) - 0.5) * 118;
    if (wet.some((p) => Math.hypot(x - p.x, z - p.z) < p.radius + 0.4)) continue;
    if (belts.some((b) => Math.abs(x - b.x) < b.w / 2 + 0.5 && Math.abs(z - b.z) < b.d / 2 + 0.5)) continue;
    const y = groundHeight(x, z, map);
    if (y - hillHeight(x, z, map) < (map.terrain?.bankHeight ?? 0) - 1.2) continue;
    // Not on the lip of a trench or a bank, where it hangs out over the drop.
    if ([-0.4, 0.4].some((o) => Math.abs(groundHeight(x + o, z, map) - y) > 0.35 || Math.abs(groundHeight(x, z + o, map) - y) > 0.35))
      continue;
    const kind = kinds[i % kinds.length];
    out.push({ ...kind, x, y: y - 0.02, z, yaw: hash(i * 3.7) * Math.PI, lean: kind.h > 0.1 ? 0 : (hash(i * 4.1) - 0.5) * 0.1 });
  }
  return out;
}
