import { groundHeight, hillHeight, trenchGround, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import { lookNoise, surfacePixels } from "./battlefield-look";
import { woodlandDensity } from "./verdun-forest";
import { villagePaving, villageYardSurface } from "./village-outdoors";
import { finish, type Work } from "./engine/sliced-work";
import { gallipoliPaths } from "./gallipoli-dressing";
import { dressed, mapTraits } from "./map-traits";
import { mapLooks } from "./map-look";
import { packLayers } from "./ground-layers";

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const smooth = (a: number, b: number, n: number) => {
  const t = clamp((n - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const streetSegments = new WeakMap<NonNullable<MapDefinition["streets"]>, Segment[]>();
type Segment = { a: Vec; b: Vec; width?: number };
function distance(p: Vec, { a, b }: Segment) {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  const t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / Math.max(0.001, dx * dx + dz * dz));
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
}
// Too far from the segment to be within `reach` of it: most are, and a look at its ends tells.
const beyond = (x: number, z: number, { a, b }: Segment, reach: number) =>
  (x < a.x - reach && x < b.x - reach) ||
  (x > a.x + reach && x > b.x + reach) ||
  (z < a.z - reach && z < b.z - reach) ||
  (z > a.z + reach && z > b.z + reach);
const contexts = new WeakMap<NonNullable<MapDefinition["terrain"]>, { paths: Segment[]; farmPaths: Segment[]; base: MapDefinition }>();
function context(map: MapDefinition) {
  let c = contexts.get(map.terrain!);
  if (!c) {
    const paths: Segment[] = [];
    for (const r of map.terrain?.communicationRoutes ?? []) {
      const points = [map.spawn[r.team], r.entrance, ...r.points];
      for (let i = 1; i < points.length; i++) paths.push({ a: points[i - 1], b: points[i] });
    }
    // Faint, broken crossing tracks, independent of live bots or their RNG.
    for (const z of [-39, -12, 19, 43]) {
      const points = [
        { x: -30, z },
        { x: -6, z: z + 3 },
        { x: 9, z: z - 2 },
        { x: 31, z: z + 1 },
      ];
      for (let i = 1; i < points.length; i++) paths.push({ a: points[i - 1], b: points[i] });
    }
    const farmPaths: Segment[] = [];
    for (const track of [...(map.farmland?.tracks ?? []), ...(map.terrain?.trodden ?? [])])
      for (let i = 1; i < track.points.length; i++) farmPaths.push({ a: track.points[i - 1], b: track.points[i], width: track.width });
    for (const track of map.woodland?.tracks ?? [])
      for (let i = 1; i < track.points.length; i++) paths.push({ a: track.points[i - 1], b: track.points[i] });
    // Gallipoli's trodden paths up the gullies (polish E5).
    if (dressed(map, "gallipoli-scrub"))
      for (const track of gallipoliPaths()) for (let i = 1; i < track.length; i++) paths.push({ a: track[i - 1], b: track[i] });
    c = { paths, farmPaths, base: { ...map, destruction: undefined } };
    contexts.set(map.terrain!, c);
  }
  return c;
}
// Paving shares the mud atlas and deformed surface, rather than leaving
// a separate road mesh floating over an excavated crater.
export function villageRoad(map: MapDefinition, x: number, z: number) {
  if (!dressed(map, "village-outdoors") && !map.streets) return 0;
  if (map.streets) {
    let segments = streetSegments.get(map.streets);
    if (!segments) {
      segments = map.streets.flatMap((s) => s.points.slice(1).map((b, i) => ({ a: s.points[i], b, width: s.width })));
      streetSegments.set(map.streets, segments);
    }
    let value = 0;
    const p = { x, z };
    for (const segment of segments)
      if (!beyond(x, z, segment, segment.width! / 2 + 0.6))
        value = Math.max(value, 1 - smooth(segment.width! / 2 - 0.6, segment.width! / 2 + 0.6, distance(p, segment)));
    return Math.max(value, villagePaving(map, x, z));
  }
  const edge = (lookNoise(x * 0.28 + 53, z * 0.28) - 0.5) * 1.1;
  const main = 1 - smooth(2.6 + edge, 4.1 + edge, Math.abs(x));
  const cross = (1 - smooth(2 + edge, 3.4 + edge, Math.abs(z))) * (1 - smooth(29, 36, Math.abs(x)));
  return Math.max(main, cross);
}
// 1 in no-man's land and beside a trench, falling to 0 on the open rear ground.
export function trenchChurn(map: MapDefinition, x: number, z: number) {
  const lines = map.terrain?.trenchLines ?? [];
  let front = Infinity,
    trench = Infinity;
  for (const line of lines)
    for (const s of line.sections) {
      if (line.role === "front") front = Math.min(front, Math.abs(s.x));
      trench = Math.min(trench, Math.hypot(Math.max(0, Math.abs(x - s.x) - 2), Math.max(0, Math.abs(z - s.z) - s.length / 2)));
    }
  // A field with no front line of its own (St Eloi) is churned as far as its no man's land goes.
  if (front === Infinity) front = (map.noMansLand?.width ?? 0) / 2;
  if (!front) return 0;
  const between = (1 - smooth(front - 6, front, Math.abs(x))) * (0.75 + lookNoise(x * 0.09 + 3, z * 0.09) * 0.25);
  return Math.max(between, (1 - smooth(1.5, 7, trench)) * 0.8);
}
// Verdun is churned where the fighting has been rather than everywhere:
// trodden mud in and beside every trench, earth thrown up around each shell
// scar, and bare ground across the open field between the front lines. Under
// the trees the leaf litter survives. The ground texture samples this for
// every texel, so it is baked once per map onto a half-metre grid.
export type ChurnGrid = { columns: number; rows: number; values: Float32Array };
const churnGrids = new WeakMap<object, ChurnGrid>();
/** The grid a worker painted this map's ground from, and the page taking it up instead of baking its own. */
export const churnOf = (map: MapDefinition) => churnGrids.get(map.terrain ?? map);
export const layChurn = (map: MapDefinition, grid: ChurnGrid) => void churnGrids.set(map.terrain ?? map, grid);
// Bakes the map's churn grid ahead of its first lookup, yielding once a row.
export function* fieldChurnWork(map: MapDefinition): Work {
  const key = map.terrain ?? map;
  if (churnGrids.has(key)) return;
  const columns = map.width * 2 + 1,
    rows = map.depth * 2 + 1,
    values = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++)
      values[row * columns + col] = exactFieldChurn(map, col / 2 - map.width / 2, row / 2 - map.depth / 2);
    yield;
  }
  if (!churnGrids.has(key)) churnGrids.set(key, { columns, rows, values });
}
export function fieldChurn(map: MapDefinition, x: number, z: number) {
  const key = map.terrain ?? map;
  let grid = churnGrids.get(key);
  if (!grid) {
    finish(fieldChurnWork(map));
    grid = churnGrids.get(key)!;
  }
  const gx = Math.max(0, Math.min(grid.columns - 1.001, (x + map.width / 2) * 2)),
    gz = Math.max(0, Math.min(grid.rows - 1.001, (z + map.depth / 2) * 2));
  const c = Math.floor(gx),
    r = Math.floor(gz),
    fx = gx - c,
    fz = gz - r,
    v = grid.values,
    n = grid.columns;
  const top = v[r * n + c] * (1 - fx) + v[r * n + c + 1] * fx,
    bottom = v[(r + 1) * n + c] * (1 - fx) + v[(r + 1) * n + c + 1] * fx;
  return top * (1 - fz) + bottom * fz;
}
export function exactFieldChurn(map: MapDefinition, x: number, z: number) {
  // No man's land is measured from the middle of the whole field, of which this may be a piece.
  const cut = map.cutAt ?? 0;
  let front = Infinity,
    trench = Infinity,
    scar = 0;
  for (const line of map.terrain?.trenchLines ?? []) {
    const half = line.floor?.half ?? (line.role === "front" ? 2 : 1);
    for (const s of line.sections) {
      if (line.role === "front") front = Math.min(front, Math.abs(s.x + cut));
      const dx = Math.abs(x - s.x) - half,
        dz = Math.abs(z - s.z) - s.length / 2;
      if (dx < 6 && dz < 6) trench = Math.min(trench, Math.hypot(Math.max(0, dx), Math.max(0, dz)));
    }
  }
  for (const r of map.terrain?.communicationRoutes ?? [])
    for (let i = 1; i < r.points.length; i++) {
      const part = { a: r.points[i - 1], b: r.points[i] };
      if (!beyond(x, z, part, 7)) trench = Math.min(trench, distance({ x, z }, part) - 1);
    }
  if (front === Infinity) return 0;
  for (const s of map.terrain?.shellScars ?? []) {
    if (Math.abs(x - s.x) > s.radiusX + 2.5 || Math.abs(z - s.z) > s.radiusZ + 2.5) continue;
    const r = Math.hypot((x - s.x) / (s.radiusX + 2.5), (z - s.z) / (s.radiusZ + 2.5));
    scar = Math.max(scar, 1 - smooth(0.55, 1, r));
  }
  // Between the lines even the woods are churned to bare earth (June 1916);
  // only behind them does much leaf litter survive under the trees.
  const woods = map.woodland ? woodlandDensity(map.woodland, x, z) : 0;
  const open =
    (1 - smooth(front - 10, front - 2, Math.abs(x + cut))) * (1 - woods * 0.55) * (0.55 + lookNoise(x * 0.09 + 3, z * 0.09) * 0.3);
  // In the shelled woods the middle of no man's land is churned almost
  // everywhere, not only around each mapped scar.
  const drumfire = map.woodland
    ? (1 - smooth(18, 44, Math.abs(x + cut))) * (1 - woods * 0.7) * (0.72 + lookNoise(x * 0.17 + 9, z * 0.17) * 0.25)
    : 0;
  return Math.max((1 - smooth(1, 6, trench)) * 0.85, scar * 0.9, open, drumfire);
}
// Nimy's slag heap, 0..1: bare colliery shale.
const slagHeap = (map: MapDefinition, x: number, z: number) =>
  dressed(map, "village-outdoors") ? clamp((hillHeight(x, z, map) - 0.15) / 0.8) : 0;
// Streets on layered ground stop where a knoll was thrown up over them.
const layeredRoad = (map: MapDefinition, x: number, z: number) => villageRoad(map, x, z) * (1 - smooth(0.25, 0.9, hillHeight(x, z, map)));
export function groundField(map: MapDefinition, x: number, z: number) {
  const c = context(map);
  const wx = x + (lookNoise(x * 0.028 + 17, z * 0.028) - 0.5) * 9;
  const wz = z + (lookNoise(x * 0.028, z * 0.028 + 31) - 0.5) * 9;
  let road = 0,
    ruts = 0;
  for (const path of c.farmPaths) {
    if (beyond(x, z, path, path.width! / 2 + 1)) continue;
    const d = distance({ x, z }, path);
    road = Math.max(road, 1 - smooth(path.width! / 2, path.width! / 2 + 1, d));
    ruts = Math.max(ruts, Math.exp(-(((d - 0.72) / 0.16) ** 2)) * (1 - smooth(path.width! / 2, path.width! / 2 + 0.5, d)));
  }
  let wet = Math.max(smooth(0.28, 0.73, lookNoise(wx * 0.057 + 40, wz * 0.057 + 17)), ruts * 0.85);
  for (const pool of map.farmland?.pools ?? []) wet = Math.max(wet, (1 - smooth(0.8, 2.8, Math.hypot(x - pool.x, z - pool.z))) * 0.95);
  const dry = smooth(0.32, 0.76, lookNoise(wx * 0.041 - 13, wz * 0.041 + 9)) * (1 - wet * 0.75);
  let near = 1e9;
  for (const path of c.paths) if (!beyond(x, z, path, 2.3)) near = Math.min(near, distance({ x, z }, path));
  const wear = Math.max(
    (1 - smooth(0.3, 2.3, near)) * (0.35 + lookNoise(x * 0.29, z * 0.29) * 0.65),
    road * (0.7 + lookNoise(x * 0.7, z * 0.7) * 0.3),
  );
  const litter = map.woodland
    ? woodlandDensity(map.woodland, wx, wz) * (1 - wear * 0.9) * (0.65 + lookNoise(x * 0.21, z * 0.21) * 0.35)
    : 0;
  // Meadow maps (MapLook.ground) lie under grass wherever nothing has worn it
  // away; elsewhere it survives in patches, mostly on the rear ground.
  const cover = mapLooks[map.id]?.ground?.cover ?? 0;
  const patches = lookNoise(wx * 0.047 + 3, wz * 0.047 - 20);
  const grass =
    cover > 0.5
      ? smooth(0.62 - cover * 0.62, 0.9 - cover * 0.6, patches * 0.7 + lookNoise(x * 0.19, z * 0.19 + 60) * 0.3) *
        (1 - wet * 0.25) *
        (1 - litter * 0.55) *
        (1 - smooth(0.15, 0.7, wear)) *
        (1 - smooth(0.1, 0.5, layeredRoad(map, x, z))) *
        (1 - slagHeap(map, x, z))
      : smooth(0.51, 0.76, patches) * (1 - wet * 0.65) * (1 - wear) * (0.35 + smooth(8, 42, Math.abs(x)) * 0.65) * (1 - litter * 0.85);
  const indoors = map.buildings?.some((b) => Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2);
  const yard = villageYardSurface(map, x, z),
    gravel = indoors ? 0 : Math.max(yard.gravel, yard.path),
    garden = indoors ? 0 : yard.garden;
  // Ypres is churned: no-man's land between the front lines is
  // bare, wet earth, and the ground within a few metres of any trench is
  // trodden mud. Grass survives only on the rear ground.
  const churn = trenchGround(map) ? trenchChurn(map, x, z) : map.noMansLand ? fieldChurn(map, x, z) : 0;
  if (churn > 0) {
    wet = Math.max(wet, churn * (0.4 + lookNoise(x * 0.13 + 5, z * 0.13 - 8) * 0.55));
    return {
      wet,
      dry: dry * (1 - churn * 0.8),
      grass: grass * (cover > 0.5 ? 1 - smooth(0.35, 0.95, churn) : 1 - churn),
      wear: Math.max(wear, churn * 0.55),
      litter,
      gravel,
      garden,
    };
  }
  return {
    wet,
    dry,
    grass: indoors ? 0 : grass * (1 - Math.max(gravel, yard.paving)),
    wear: indoors ? Math.max(0.8, wear) : Math.max(wear, gravel * 0.8, yard.paving * 0.9),
    litter,
    gravel,
    garden,
  };
}

// Chalk downland (Spring Offensive, St Quentin): the topsoil is thin, so
// wherever the ground has been dug, shelled or trodden the chalk shows through
// in white patches, brightest in spoil thrown up beside the trenches and the
// rims of shell holes. 0 everywhere on other maps.
export const chalkCountry = (map: Pick<MapDefinition, "id">) => mapTraits(map).ground === "chalk";
export function chalkField(map: MapDefinition, x: number, z: number) {
  if (!chalkCountry(map)) return 0;
  const churn = map.noMansLand ? fieldChurn(map, x, z) : 0;
  const patches =
    smooth(0.38, 0.72, lookNoise(x * 0.23 + 9, z * 0.23 - 4)) * 0.75 + smooth(0.6, 0.85, lookNoise(x * 0.9 - 3, z * 0.9 + 21)) * 0.25;
  // A faint scatter of chalk lumps survives in the grass on the rear ground.
  const rear = smooth(0.7, 0.9, lookNoise(x * 0.6 + 40, z * 0.6 - 12)) * 0.18;
  return clamp(Math.max(churn * patches * 0.95, rear));
}

// One map-sized atlas: two rotated/incommensurate mud samples and a warped,
// nonperiodic blend. No repeating 3 m diffuse tile or per-frame texture updates.
export function groundSurfacePixels(map: MapDefinition, size = 1024) {
  return finish(groundSurfacePixelsWork(map, size));
}
// The same bake as a job that yields once a row, for building behind the briefing.
export function* groundSurfacePixelsWork(
  map: MapDefinition,
  size = 1024,
): Work<{ diffuse: Uint8Array; normal: Uint8Array; gloss: Uint8Array }> {
  const sourceSize = 256,
    source = surfacePixels("mud", sourceSize);
  const diffuse = new Uint8Array(size * size * 4),
    normal = new Uint8Array(diffuse.length),
    gloss = new Uint8Array(diffuse.length);
  const heights = new Float32Array(size * size);
  const spacing = 0.5,
    columns = Math.ceil(map.width / spacing) + 1,
    rows = Math.ceil(map.depth / spacing) + 1;
  const cover = mapLooks[map.id]?.ground,
    layered = !!cover;
  const chalky = chalkCountry(map),
    channels = chalky ? 8 : dressed(map, "village-outdoors") ? 7 : 5,
    fields = new Float32Array(columns * rows * channels);
  // groundField's first lookup on a churned map bakes the whole churn grid; do it in slices first.
  if (map.terrain && !trenchGround(map) && map.noMansLand) yield* fieldChurnWork(map);
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < columns; col++) {
      if (col === 0) yield;
      const f = groundField(map, -map.width / 2 + col * spacing, -map.depth / 2 + row * spacing);
      const values = [f.wet, f.dry, f.grass, f.wear, f.litter];
      if (channels >= 7) values.push(f.gravel, f.garden);
      if (channels === 8) values.push(chalkField(map, -map.width / 2 + col * spacing, -map.depth / 2 + row * spacing));
      fields.set(values, (row * columns + col) * channels);
    }
  // The mud's one grey, as a table of its own: each texel reads it eight times.
  const mud = Float64Array.from({ length: sourceSize * sourceSize }, (_, i) => source.diffuse[i * 4] / 255);
  const sample = (x: number, y: number) => {
    x = (x - Math.floor(x)) * sourceSize;
    y = (y - Math.floor(y)) * sourceSize;
    const ix = Math.floor(x),
      iy = Math.floor(y),
      fx = x - ix,
      fy = y - iy,
      x0 = ix % sourceSize,
      x1 = (ix + 1) % sourceSize,
      y0 = (iy % sourceSize) * sourceSize,
      y1 = ((iy + 1) % sourceSize) * sourceSize;
    return (mud[y0 + x0] * (1 - fx) + mud[y0 + x1] * fx) * (1 - fy) + (mud[y1 + x0] * (1 - fx) + mud[y1 + x1] * fx) * fy;
  };
  const between = new Float64Array(8);
  // Ypres grass is winter-dead straw rather than green.
  const tint = trenchGround(map) ? [0.05, 0.03, 0.17] : [0.15, -0.015, 0.105];
  for (let row = 0; row < size; row++)
    for (let col = 0; col < size; col++) {
      if (col === 0) yield;
      // Texel centers match the material's normalized world coordinates.
      const x = ((col + 0.5) / size - 0.5) * map.width,
        z = ((row + 0.5) / size - 0.5) * map.depth;
      const gx = (x + map.width / 2) / spacing,
        gz = (z + map.depth / 2) / spacing;
      const ix = Math.floor(gx),
        iz = Math.floor(gz),
        fx = gx - ix,
        fz = gz - iz;
      const here = (iz * columns + ix) * channels,
        below = here + columns * channels;
      for (let k = 0; k < channels; k++)
        between[k] =
          (fields[here + k] * (1 - fx) + fields[here + channels + k] * fx) * (1 - fz) +
          (fields[below + k] * (1 - fx) + fields[below + channels + k] * fx) * fz;
      const wet = between[0],
        dry = between[1],
        grass = between[2],
        wear = between[3],
        litter = between[4],
        gravel = between[5],
        garden = between[6],
        chalk = between[7];
      const warp = (wet - dry) * 0.8;
      const a = sample((x * 0.857 - z * 0.515) / 4.7 + warp, (x * 0.515 + z * 0.857) / 4.7);
      const b = sample((x * 0.602 + z * 0.799) / 8.3, (-x * 0.799 + z * 0.602) / 8.3 - warp);
      const blend = clamp(wet * 0.6 + dry * 0.4),
        detail = a * (1 - blend) + b * blend - 0.78;
      // Laid over the soil by the shader (src/ground-layers.ts): the atlas keeps bare earth under it.
      const road = layered ? layeredRoad(map, x, z) : villageRoad(map, x, z);
      const painted = layered ? 0 : grass;
      const shade = 0.83 + dry * 0.18 - wet * 0.25 - wear * 0.12 + detail * 0.52;
      const i = (row * size + col) * 4;
      diffuse[i] = clamp(shade - painted * tint[0]) * 255;
      diffuse[i + 1] = clamp(shade * 0.94 - painted * tint[1]) * 255;
      diffuse[i + 2] = clamp(shade * 0.83 - painted * tint[2]) * 255;
      diffuse[i + 3] = layered ? packLayers(grass, cover.setts ? road : 0) : 255;
      if (layered && map.woodland && map.noMansLand) {
        // Drumfire turned up the grey Woëvre clay under Verdun's leaf mould.
        diffuse[i] *= 0.9;
        diffuse[i + 2] = Math.min(255, diffuse[i + 2] * 1.16);
      }
      if (litter > 0.01) {
        // Broken leaves and needles are baked into the same deformable atlas;
        // fresh blast cuts expose the ordinary soil through the existing mask.
        const fleck = lookNoise(x * 3.1 + 71, z * 3.1 - 29);
        const mix = litter * 0.7;
        const leaf = [0.48 + fleck * 0.13, 0.4 + fleck * 0.1, 0.28 + fleck * 0.07];
        for (let c = 0; c < 3; c++) diffuse[i + c] = diffuse[i + c] * (1 - mix) + leaf[c] * 255 * mix;
      }
      if (gravel > 0.01 || garden > 0.01) {
        const grit = lookNoise(x * 8.3 + 43, z * 8.3 - 11),
          furrow = Math.sin(x * 6.8 + Math.sin(z * 0.3) * 0.3) * 0.025;
        const colors = [0.64 + grit * 0.13, 0.59 + grit * 0.13, 0.48 + grit * 0.12];
        for (let c = 0; c < 3; c++) diffuse[i + c] = diffuse[i + c] * (1 - gravel * 0.82) + colors[c] * 255 * gravel * 0.82;
        const soil = [0.43 + furrow + grit * 0.06, 0.38 + furrow + grit * 0.05, 0.27 + grit * 0.04];
        for (let c = 0; c < 3; c++) diffuse[i + c] = diffuse[i + c] * (1 - garden * 0.78) + soil[c] * 255 * garden * 0.78;
      }
      if (layered && !cover.setts && road > 0.01) {
        // A beaten earth track: pale and stony where wheels run, darker between.
        const grit = lookNoise(x * 7.1 + 13, z * 7.1 - 31),
          worn = 0.86 + lookNoise(x * 0.9 + 5, z * 0.9) * 0.24;
        const track = [0.66 + grit * 0.16, 0.58 + grit * 0.15, 0.45 + grit * 0.13];
        for (let c = 0; c < 3; c++) diffuse[i + c] = diffuse[i + c] * (1 - road * 0.8) + track[c] * worn * 255 * road * 0.8;
      }
      if (chalk > 0.01) {
        // Broken chalk: off-white lumps with grey flint and a little soil between.
        const lump = lookNoise(x * 4.3 - 17, z * 4.3 + 5),
          flint = lookNoise(x * 9.1 + 3, z * 9.1 - 7) > 0.82 ? 0.45 : 1;
        const mix = chalk * (0.55 + lump * 0.45);
        const white = [(0.8 + lump * 0.1) * flint, (0.79 + lump * 0.1) * flint, (0.74 + lump * 0.09) * flint];
        for (let c = 0; c < 3; c++) diffuse[i + c] = diffuse[i + c] * (1 - mix) + white[c] * 255 * mix;
      }
      // Nimy's slag heap: black colliery shale with grey flecks of burnt spoil.
      const slag = slagHeap(map, x, z);
      if (slag > 0.01) {
        const grain = lookNoise(x * 5.7 + 9, z * 5.7 - 3),
          burnt = lookNoise(x * 11.3 - 5, z * 11.3 + 7) > 0.86 ? 1.9 : 1;
        const shale = [(0.16 + grain * 0.05) * burnt, (0.15 + grain * 0.045) * burnt, (0.145 + grain * 0.04) * burnt];
        for (let c = 0; c < 3; c++) diffuse[i + c] = diffuse[i + c] * (1 - slag * 0.92) + shale[c] * 255 * slag * 0.92;
      }
      let pavingRelief = 0;
      if (road > 0 && !layered) {
        const pavingRow = Math.floor(z / 0.43),
          px = (((x / 0.6 + (pavingRow % 2) * 0.5) % 1) + 1) % 1,
          pz = (((z / 0.43) % 1) + 1) % 1;
        const joint = Math.min(px, 1 - px, pz, 1 - pz) < 0.075;
        const block = lookNoise(Math.floor(x / 0.6 + (pavingRow % 2) * 0.5) * 3, pavingRow * 3);
        const stone = (joint ? 0.49 : 0.67 + block * 0.17) + lookNoise(x * 12, z * 12) * 0.055;
        const mix = road * (0.88 + lookNoise(x * 0.7, z * 0.7) * 0.12);
        for (let c = 0; c < 3; c++) diffuse[i + c] = diffuse[i + c] * (1 - mix) + stone * 255 * mix;
        pavingRelief = joint ? -0.018 : 0.018 + Math.sin(px * Math.PI) * Math.sin(pz * Math.PI) * 0.025;
      }
      const shine =
        (18 + wet * 112 + wear * wet * 65) * (1 - litter * 0.45) * (1 - gravel * 0.65) * (1 - garden * 0.6) * (1 - chalk * 0.5) +
        (cover?.setts ? road * 34 : 0);
      gloss[i] = gloss[i + 1] = gloss[i + 2] = shine;
      gloss[i + 3] = 255;
      heights[row * size + col] =
        (detail * (0.7 - wet * 0.35) + wear * (a - b) * 0.18 + garden * Math.sin(x * 6.8) * 0.045) * (1 - road) + pavingRelief * road;
    }
  for (let z = 0; z < size; z++) {
    if (z % 64 === 0) yield;
    const row = z * size,
      above = Math.max(0, z - 1) * size,
      below = Math.min(size - 1, z + 1) * size;
    for (let x = 0; x < size; x++) {
      const dx = (heights[row + Math.max(0, x - 1)] - heights[row + Math.min(size - 1, x + 1)]) * 1.4,
        dz = (heights[above + x] - heights[below + x]) * 1.4,
        length = Math.sqrt(dx * dx + dz * dz + 1),
        i = (row + x) * 4;
      normal[i] = ((dx / length) * 0.5 + 0.5) * 255;
      normal[i + 1] = ((dz / length) * 0.5 + 0.5) * 255;
      normal[i + 2] = ((1 / length) * 0.5 + 0.5) * 255;
      normal[i + 3] = 255;
    }
  }
  return { diffuse, normal, gloss };
}

export interface GroundPuddle extends Vec {
  y: number;
  radius: number;
  positions: number[];
  indices: number[];
}
export function groundPuddles(map: MapDefinition): GroundPuddle[] {
  if (!map.terrain || mapTraits(map).dry) return [];
  const base = context(map).base;
  const candidates = [...(map.terrain.shellScars ?? []), ...(map.terrain.depressions ?? [])];
  return [...candidates.slice(0, 9), ...(map.farmland?.pools ?? [])].flatMap((c, index) => {
    let center = { x: c.x, z: c.z },
      low = groundHeight(c.x, c.z, base);
    for (let x = c.x - 0.6; x <= c.x + 0.6; x += 0.3)
      for (let z = c.z - 0.6; z <= c.z + 0.6; z += 0.3) {
        const y = groundHeight(x, z, base);
        if (y < low) {
          center = { x, z };
          low = y;
        }
      }
    const y = low + 0.075,
      radius = 1.5,
      positions: number[] = [],
      indices: number[] = [];
    type Point = Vec & { level: number };
    const point = (x: number, z: number): Point => ({
      x,
      z,
      level: Math.max(
        groundHeight(x, z, base) + 0.012 - y,
        (Math.hypot((x - center.x) / 1.5, (z - center.z) / (0.95 + (index % 3) * 0.15)) - 1) * 0.2,
      ),
    });
    const triangle = (vertices: Point[]) => {
      const clipped: Point[] = [];
      for (let i = 0; i < vertices.length; i++) {
        const a = vertices[i],
          b = vertices[(i + 1) % vertices.length];
        if (a.level <= 0) clipped.push(a);
        if (a.level < 0 !== b.level < 0) {
          const t = a.level / (a.level - b.level);
          clipped.push({
            x: a.x + (b.x - a.x) * t,
            z: a.z + (b.z - a.z) * t,
            level: 0,
          });
        }
      }
      const start = positions.length / 3;
      for (const p of clipped) positions.push(p.x, y, p.z);
      for (let i = 1; i < clipped.length - 1; i++) indices.push(start, start + i, start + i + 1);
    };
    for (let x = center.x - radius; x < center.x + radius; x += 0.25)
      for (let z = center.z - radius; z < center.z + radius; z += 0.25) {
        const a = point(x, z),
          b = point(x, z + 0.25),
          c = point(x + 0.25, z + 0.25),
          d = point(x + 0.25, z);
        triangle([a, b, c]);
        triangle([a, c, d]);
      }
    return indices.length ? [{ ...center, y, radius, positions, indices }] : [];
  });
}
export function groundRubble(map: MapDefinition) {
  return (map.terrain?.communicationRoutes ?? []).flatMap((r, i) =>
    Array.from({ length: 5 }, (_, j) => {
      const angle = j * 2.4 + i,
        side = r.team === "blue" ? -1 : 1;
      const x = r.entrance.x + side * (3.8 + Math.cos(angle) * 2.2),
        z = r.entrance.z + Math.sin(angle) * 3.3;
      return {
        x,
        z,
        y: groundHeight(x, z, context(map).base),
        w: 0.12 + lookNoise(x, z) * 0.2,
        h: 0.05 + (j % 3) * 0.025,
        d: 0.15 + (i % 3) * 0.05,
        yaw: angle * 57.3,
      };
    }),
  );
}
