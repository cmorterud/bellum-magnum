import { exposedEarth, soilColor } from "./battlefield-look";
import type { BeyondFile, BeyondPiece } from "./beyond-models";
import { bankPiece, frontPieces, polePieces, townHouse, townPit, townSpoil, trunkPiece, vosgesFarms } from "./beyond-places";
import { hillHeight, type MapDefinition } from "./map";
import { coastalRules } from "./coastal-scenery";
import { fleetSmoke } from "./fleet";
import { dressed } from "./map-traits";

// Presentation only: the land beyond a map's terrain edge, out to the horizon.
// Nothing here collides, navigates or simulates. A ring of rolling ground meets
// the terrain edge level, the trench lines run on into it as sandbag parapets,
// and ruins, broken woods, poles and balloons stand at fighting-front distances.
export const backdropRules = {
  radius: 300,
  cell: 6,
  // Level ground beside the terrain edge, so the seam cannot show.
  flatBand: 24,
  traverse: 14,
  jog: 3,
};

export type BackdropBox = {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  yaw?: number;
  lean?: number;
  color: string;
  // A box by default. "crown" is a squat eight-faced blob for a broadleaf
  // crown or a turret dome; "spire" a four-sided point for a pine; "ruin" a
  // wall whose top is broken into a jagged line along its width; "gable" a
  // pitched roof, its ridge along the width; "cone" a round heap of spoil.
  shape?: "box" | "crown" | "spire" | "ruin" | "gable" | "cone" | "bag";
  // Consecutive boxes with the same number are parts of one loose prop, which
  // settles on shelled ground as one piece (src/prop-settle.ts).
  prop?: number;
  // Stands for a model of this file (src/beyond-models.ts), and is left out where that has come.
  standsFor?: BeyondFile;
};
/** What stands on the land beyond: as boxes, as wires, and as the models that take the place of some of the boxes. */
export type FieldScenery = { boxes: BackdropBox[]; lines: number[]; models: BeyondPiece[] };
/** Marks the boxes laid from `from` on as standing for models. */
export const standFor = (file: BeyondFile, boxes: BackdropBox[], from: number) => {
  for (let i = from; i < boxes.length; i++) boxes[i].standsFor = file;
};
export type BackdropMesh = {
  positions: Float32Array;
  normals: Float32Array;
  uvs?: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
  // Unmirrored coordinates for tangents: mirrored ones cancel along each fold.
  tangentUvs?: Float32Array;
};

const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 4.1414) * 43758.5453;
  return s - Math.floor(s);
};
const linear = (hex: string, scale = 1) => [1, 3, 5].map((i) => ((parseInt(hex.slice(i, i + 2), 16) / 255) * scale) ** 2.2);

// How far a point lies beyond the terrain edge (Chebyshev, so corners round off squarely).
const beyondEdge = (map: MapDefinition, x: number, z: number) => Math.max(0, Math.abs(x) - map.width / 2, Math.abs(z) - map.depth / 2);

// How the land beyond each map's edge rolls, how far it climbs toward the
// horizon and from where, and any single hills. Verdun's is the hill country
// above the river: deeper folds, a long climb and a ridge for its fort.
export type BackdropRelief = {
  roll: number;
  rise: number;
  riseFrom: number;
  // The land falls away to the east instead, from this x to that, by this much.
  fall?: { from: number; to: number; height: number };
  hills: { x: number; z: number; radius: number; height: number }[];
  // The country beyond is the map's own field of heights and no more, drawn out
  // to here: what is ridden over must be what is seen (src/beersheba-map.ts).
  // Past that it runs on to the horizon in dunes, `out` metres each way, in ever
  // larger cells.
  country?: { x0: number; x1: number; z0: number; z1: number; cell: number; out: number };
};
const verdunCountry: BackdropRelief = { roll: 3.4, rise: 15, riseFrom: 70, hills: [{ x: 270, z: -46, radius: 75, height: 9 }] };
const reliefs: Partial<Record<MapDefinition["id"], BackdropRelief>> = {
  verdun: verdunCountry,
  souville: verdunCountry,
  // The Sari Bair range climbing on north-east toward Koja Chemen Tepe.
  gallipoli: {
    roll: 2.2,
    rise: 26,
    riseFrom: 40,
    // Past the crest the ground drops to the Dardanelles (src/skylines.ts).
    fall: { from: 122, to: 260, height: 74 },
    hills: [{ x: 170, z: -210, radius: 150, height: 34 }],
  },
  // Mons stands on its hill (src/skylines.ts).
  village: { roll: 2.4, rise: 7, riseFrom: 130, hills: [{ x: -288, z: -18, radius: 95, height: 9 }] },
  // The plain the charge crosses, and the hills behind the town.
  beersheba: { roll: 0, rise: 0, riseFrom: 1e6, hills: [], country: { x0: -520, x1: 1240, z0: -520, z1: 520, cell: 10, out: 1500 } },
};
export const backdropRelief = (map: Pick<MapDefinition, "id">): BackdropRelief =>
  reliefs[map.id] ?? { roll: 2.4, rise: 7, riseFrom: 130, hills: [] };

/** The land past the edge of a country's own heights: long dunes, then low hills that close the view. */
function dunes(c: NonNullable<BackdropRelief["country"]>, x: number, z: number) {
  const d = Math.hypot(Math.max(0, c.x0 - x, x - c.x1), Math.max(0, c.z0 - z, z - c.z1));
  if (!d) return 0;
  const long = Math.sin(x * 0.0061 + z * 0.0098 + 1.7 * Math.sin(z * 0.0027 + 0.6)),
    cross = Math.sin(z * 0.0143 - x * 0.0072 + 2.1),
    hill = Math.sin(x * 0.0031 + 0.9) * Math.sin(z * 0.0037 + 2.4);
  return smooth(0, 160, d) * (5.5 * long * Math.abs(long) + 2.6 * cross) + smooth(260, 1100, d) * (13 + 24 * Math.max(0, hill));
}
export function backdropHeight(map: MapDefinition, x: number, z: number) {
  const bank = map.terrain?.bankHeight ?? 0,
    d = beyondEdge(map, x, z),
    relief = backdropRelief(map);
  const rolling =
    0.9 * Math.sin(x * 0.021 + z * 0.013 + 1.3) + 0.6 * Math.sin(z * 0.027 - x * 0.011 + 4.2) + 0.35 * Math.sin(x * 0.053 + z * 0.047);
  let hills = 0;
  for (const hill of relief.hills) {
    const r = Math.hypot(x - hill.x, z - hill.z) / hill.radius;
    if (r < 1) hills += hill.height * (1 - r * r) ** 2;
  }
  const away = smooth(backdropRules.flatBand, backdropRules.flatBand + 70, d);
  const drop = relief.fall ? relief.fall.height * smooth(relief.fall.from, relief.fall.to, x) : 0;
  const land = bank + (rolling * relief.roll + hills) * away + relief.rise * smooth(relief.riseFrom, backdropRules.radius, d) - drop;
  if (!map.terrain?.hill) return land;
  if (relief.country) return land + hillHeight(x, z, map) + dunes(relief.country, x, z);
  // Inland relief (Verdun's ridges, Spring's knoll) fades out before the edge.
  if (!map.coast) return land + hillHeight(x, z, map);
  // A hillside runs on past the edge as the edge's own ground, read from the
  // nearest edge point. Under the sea it sinks away out of sight; on land the
  // usual roll and rise come in once clear of the beach.
  const sea = coastalRules.seaLevel,
    edge = bank + hillHeight(x, z, map);
  if (edge < sea) return edge - 3 * away;
  return edge + (land - bank) * smooth(sea + 1.5, sea + 8, edge);
}

// The ground material paints the whole map onto one clamped texture, so a
// point beyond the edge would smear the edge texels outward. Mirror its texture
// coordinate back into the map instead: continuous at the seam, never stretched.
export function mirrorIntoMap(v: number, half: number) {
  const span = half * 2,
    period = span * 2;
  let t = (((v + half) % period) + period) % period;
  if (t > span) t = period - t;
  return t - half;
}

// A square ring of ground from the terrain edge to the horizon radius.
export function backdropGround(map: MapDefinition): BackdropMesh {
  const { radius, cell } = backdropRules,
    hx = map.width / 2,
    hz = map.depth / 2;
  const { country } = backdropRelief(map),
    ticks = (edge: number, from: number, to: number) => {
      const set = new Set<number>([-edge, edge]);
      for (let v = from; v <= to; v += country?.cell ?? cell) set.add(v);
      if (country)
        for (let d = 0, step = country.cell; d < country.out; ) {
          step *= 1.24;
          d = Math.min(country.out, d + step);
          set.add(from - d).add(to + d);
        }
      return [...set].sort((a, b) => a - b);
    };
  const xs = ticks(hx, country?.x0 ?? -radius, country?.x1 ?? radius),
    zs = ticks(hz, country?.z0 ?? -radius, country?.z1 ?? radius);
  const positions: number[] = [],
    normals: number[] = [],
    uvs: number[] = [],
    tangentUvs: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const node = new Map<number, number>();
  const vertex = (i: number, j: number) => {
    const key = j * xs.length + i;
    let index = node.get(key);
    if (index !== undefined) return index;
    const x = xs[i],
      z = zs[j],
      y = backdropHeight(map, x, z),
      e = 0.8;
    const nx = backdropHeight(map, x - e, z) - backdropHeight(map, x + e, z),
      nz = backdropHeight(map, x, z - e) - backdropHeight(map, x, z + e),
      length = Math.hypot(nx, 2 * e, nz);
    index = positions.length / 3;
    positions.push(x, y, z);
    normals.push(nx / length, (2 * e) / length, nz / length);
    uvs.push(mirrorIntoMap(x, hx) / 3, mirrorIntoMap(z, hz) / 3);
    tangentUvs.push(x / 3, z / 3);
    colors.push(...soilColor(x, y, z, false, 0), exposedEarth(0));
    node.set(key, index);
    return index;
  };
  for (let j = 0; j < zs.length - 1; j++)
    for (let i = 0; i < xs.length - 1; i++) {
      const cx = (xs[i] + xs[i + 1]) / 2,
        cz = (zs[j] + zs[j + 1]) / 2;
      if (Math.abs(cx) < hx && Math.abs(cz) < hz) continue;
      const a = vertex(i, j),
        b = vertex(i + 1, j),
        c = vertex(i + 1, j + 1),
        d = vertex(i, j + 1);
      indices.push(a, d, c, a, c, b);
    }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    tangentUvs: new Float32Array(tangentUvs),
    colors: new Float32Array(colors),
    indices: new Uint32Array(indices),
  };
}

// Each trench end that reaches the terrain edge, with the floor width there.
export function trenchEnds(map: MapDefinition) {
  const ends: { x: number; north: 1 | -1; width: number; front: boolean; team: "blue" | "red" }[] = [];
  for (const line of map.terrain?.trenchLines ?? []) {
    const side = line.team === "blue" ? -1 : 1,
      front = line.role === "front";
    for (const [section, north] of [
      [line.sections[0], -1],
      [line.sections.at(-1)!, 1],
    ] as const)
      ends.push({ x: section.x - (front ? side : 0), north, width: front ? 4 : 2, front, team: line.team });
  }
  return ends;
}

// The continuing front: a zigzag of traverses from each trench end outward.
export function backdropTrenches(map: MapDefinition) {
  const { traverse, jog, radius } = backdropRules,
    edge = map.depth / 2;
  return trenchEnds(map).map((end, n) => {
    const points = [{ x: end.x, z: end.north * edge }];
    let x = end.x;
    for (let z = edge + traverse, i = 0; z < radius - 20; z += traverse, i++) {
      points.push({ x, z: end.north * z });
      x = end.x + (i % 2 === 0 ? jog : 0) * (hash(n * 7 + i) < 0.5 ? 1 : -1);
      points.push({ x, z: end.north * z });
    }
    return { ...end, points };
  });
}

// Every solid silhouette: parapets, wire pickets, end caps, woods, ruins and poles.
export function backdropScenery(map: MapDefinition): FieldScenery {
  const boxes: BackdropBox[] = [],
    lines: number[] = [],
    models: BeyondPiece[] = [];
  // Open country: what stands in it belongs to the battlefield's own kit.
  if (backdropRelief(map).country) return { boxes, lines, models };
  // Gallipoli's trenches stop short of its edges, and the Western Front's
  // woods, villages and towns have no place on the peninsula. The ships
  // offshore are models of their own (src/fleet.ts).
  if (map.id === "gallipoli") return { boxes, lines, models };
  // Nimy, August 1914: no trenches yet and nothing shelled. Mons on the
  // western skyline, its colliery country round it, woods behind the canal.
  if (map.id === "village") {
    monsScenery(map, boxes, models);
    return { boxes, lines, models };
  }
  // The Vosges: no continuing trench line in view, only the mountains.
  if (map.id === "sawmill") {
    vosgesScenery(map, boxes);
    models.push(...vosgesFarms((x, z) => backdropHeight(map, x, z), map.width / 2));
    return { boxes, lines, models };
  }
  continuingFront(map, backdropTrenches(map), boxes, lines, true, models);
  trenchFrontScenery(map, boxes, lines, models);
  return { boxes, lines, models };
}

// Sawmill Valley in the Vosges: forested slopes close round the valley's ends
// and fade into the haze.
function vosgesScenery(map: MapDefinition, boxes: BackdropBox[]) {
  const ground = (x: number, z: number) => backdropHeight(map, x, z);
  const near = ["#2f4430", "#36492f", "#2b3f2d"];
  // Pines on the slopes past the valley's ends and on along the ridge tops.
  for (let i = 0; i < 200; i++) {
    const side = i % 2 ? 1 : -1,
      ends = i % 4 < 2,
      out = 4 + hash(i * 7.1) * 70,
      along = hash(i * 2.3) - 0.5;
    const x = ends ? side * (map.width / 2 + out) : along * map.width * 1.6,
      z = ends ? along * map.depth * 1.6 : side * (map.depth / 2 + out * 0.6);
    const h = 9 + hash(i * 4.1) * 5,
      y = ground(x, z) - 0.3;
    boxes.push(
      { x, y, z, w: 0.5, h: h * 0.3, d: 0.5, color: "#3a3127" },
      { x, y: y + h * 0.25, z, w: 4, h: h * 0.8, d: 4, color: near[i % 3], shape: "spire" },
    );
  }
}

// Mons from Nimy: the edge of the town, brick houses under slate roofs either
// side of the road, with colliery chimneys and black spoil cones beside them.
// The town behind it, its belfry and Sainte-Waudru lie past the end of the
// fog: they are the skyline (src/skylines.ts), since solid shapes out there
// take the fog's pale colour and stood out brighter than the sky.
function monsScenery(map: MapDefinition, boxes: BackdropBox[], models: BeyondPiece[]) {
  const ground = (x: number, z: number) => backdropHeight(map, x, z);
  const slate = ["#4f565b", "#5a5f61", "#545552"],
    brick = ["#7d5144", "#8a5c4c", "#71503f", "#93836c"],
    lit = "#3b4044",
    stone = "#a79e8a";
  // A house with its foot well in the ground, a pitched roof, a chimney and
  // rows of windows on the two sides seen from the field.
  const house = (x: number, z: number, long: number, deep: number, floors: number, turned: boolean, seed: number) => {
    models.push(townHouse(x, ground(x, z), z, long, deep, floors, turned, seed));
    const y = ground(x, z) - 1.2,
      h = floors * 3 + 1.4,
      yaw = turned ? Math.PI / 2 : 0,
      c = Math.cos(yaw),
      n = Math.sin(yaw),
      at = (u: number, w: number) => ({ x: x + u * c + w * n, z: z - u * n + w * c });
    boxes.push({ x, y, z, w: long, h, d: deep, yaw, color: brick[seed % 4] });
    boxes.push({ x, y: y + h, z, w: long + 0.5, h: deep * 0.42, d: deep + 0.7, yaw, color: slate[seed % 3], shape: "gable" });
    boxes.push({
      ...at(long * 0.34, deep * 0.12),
      y: y + h + deep * 0.2,
      w: 0.9,
      h: deep * 0.36,
      d: 0.7,
      yaw,
      color: brick[(seed + 1) % 3],
    });
    for (let f = 0; f < floors; f++)
      for (let u = -long / 2 + 1.4; u < long / 2 - 0.8; u += 2.3)
        for (const side of [-1, 1]) {
          boxes.push({ ...at(u, (side * deep) / 2), y: y + 2.1 + f * 3, w: 0.95, h: 1.5, d: 0.12, yaw, color: lit });
          boxes.push({ ...at(u, (side * deep) / 2), y: y + 1.95 + f * 3, w: 1.2, h: 0.16, d: 0.26, yaw, color: stone });
        }
  };
  // Terraces along both sides of the road, then back streets behind them.
  for (const side of [-1, 1])
    for (let i = 0; i < 9; i++) house(-190 - i * 7.6, 2 + side * 11, 7.6, 8, 2 + (i % 4 === 1 ? 1 : 0), false, i + (side > 0 ? 3 : 0));
  for (let i = 0; i < 34; i++) {
    const row = i % 3,
      side = i % 2 ? 1 : -1;
    house(
      -206 - row * 15 - hash(i * 2.3) * 5,
      2 + side * (30 + Math.floor(i / 6) * 15 + hash(i * 3.1) * 4),
      8 + hash(i * 1.3) * 5,
      7.5,
      hash(i * 5.9) > 0.45 ? 2 : 1,
      hash(i * 6.1) > 0.5,
      i,
    );
  }
  // Collieries: headframes, winding houses and their chimneys.
  const pit = (x: number, z: number, seed: number) => {
    models.push(...townPit(x, z, seed, ground));
    const y = ground(x, z) - 1.8;
    for (const dx of [-2, 2]) boxes.push({ x: x + dx, y, z, w: 0.6, h: 16, d: 0.6, lean: dx * 0.04, color: "#2f2d2a" });
    boxes.push(
      { x, y: y + 15, z, w: 4.4, h: 0.8, d: 2, color: "#2f2d2a" },
      { x: x + 9, y, z: z + 4, w: 10, h: 7, d: 7, color: brick[seed % 3] },
      { x: x + 9, y: y + 7, z: z + 4, w: 10.5, h: 3, d: 7.6, color: slate[seed % 3], shape: "gable" },
      { x: x + 13, y, z: z + 11, w: 2, h: 20 + (seed % 4), d: 2, color: "#5c4038" },
    );
  };
  pit(-204, 118, 1);
  pit(-206, -132, 4);
  // Spoil cones, near enough to stand dark in front of the haze.
  const terril = (x: number, z: number, r: number, h: number) => {
    models.push(townSpoil(x, ground(x, z) - 1.5, z, r, h));
    boxes.push({ x, y: ground(x, z) - 1.5, z, w: r * 2, h, d: r * 1.9, yaw: x, color: "#35312d", shape: "cone" });
  };
  terril(-224, 148, 30, 22);
  terril(-232, -160, 32, 24);
  terril(-204, -186, 20, 14);
  standFor("far_town", boxes, 0);
  // The woods east of the canal, dark full crowns.
  for (let i = 0; i < 80; i++) {
    const x = 186 + hash(i * 7.7) * 70,
      z = -120 + hash(i * 8.3) * 240,
      h = 9 + hash(i * 2.9) * 6,
      y = ground(x, z) - 0.3;
    boxes.push(
      { x, y, z, w: 0.6, h: h * 0.5, d: 0.6, color: "#3a3127" },
      { x, y: y + h * 0.4, z, w: 6, h: h * 0.6, d: 6, color: i % 2 ? "#3f4c32" : "#465638", shape: "crown" },
    );
  }
}

// Sandbag parapets either side of each continuing trench, and a wire belt on the
// no-man's-land side of front lines. Where a carved trench meets the terrain
// edge, an earth face closes it.
export function continuingFront(
  map: MapDefinition,
  trenches: { x: number; north: 1 | -1; width: number; front: boolean; team: "blue" | "red"; points: { x: number; z: number }[] }[],
  boxes: BackdropBox[],
  lines: number[],
  earthFaces: boolean,
  models: BeyondPiece[],
) {
  const ground = (x: number, z: number) => backdropHeight(map, x, z);
  const bank = map.terrain?.bankHeight ?? 0,
    hz = map.depth / 2;
  for (const trench of trenches) {
    if (earthFaces)
      boxes.push({ x: trench.x, y: -0.2, z: trench.north * (hz + 0.15), w: trench.width + 2.2, h: bank + 0.2, d: 0.3, color: "#6b5d47" });
    for (let i = 1; i < trench.points.length; i++) {
      const a = trench.points[i - 1],
        b = trench.points[i],
        length = Math.hypot(b.x - a.x, b.z - a.z);
      if (length < 0.5) continue;
      const alongZ = Math.abs(b.z - a.z) > Math.abs(b.x - a.x),
        offset = trench.width / 2 + 0.9;
      for (let t = 0; t < length; t += 3.6) {
        const f = (t + 1.6) / length,
          cx = a.x + (b.x - a.x) * Math.min(f, 1),
          cz = a.z + (b.z - a.z) * Math.min(f, 1);
        for (const s of [-1, 1]) {
          const x = alongZ ? cx + s * offset : cx,
            z = alongZ ? cz : cz + s * offset;
          const tall = 0.45 + 0.15 * hash(x * 3.1 + z);
          boxes.push({
            x,
            y: ground(x, z) - 0.1,
            z,
            w: alongZ ? 1.3 : 3.3,
            h: tall,
            d: alongZ ? 3.3 : 1.3,
            color: s * trench.north > 0 ? "#7d705a" : "#6a5d48",
            standsFor: "far_ruins",
          });
          models.push(bankPiece(boxes.at(-1)!, ground(x, z), alongZ, Math.abs(z) < hz + 25));
        }
      }
      // Front lines keep a wire belt on their no-man's-land side.
      if (trench.front && alongZ) {
        const out = (trench.team === "blue" ? 1 : -1) * (offset + 5);
        let previous: number[] | null = null;
        for (let t = 0; t <= length; t += 3) {
          const z = a.z + Math.sign(b.z - a.z) * t,
            x = a.x + out,
            y = ground(x, z);
          boxes.push({ x, y, z, w: 0.07, h: 1.1, d: 0.07, color: "#2f2a23" });
          const top = [x, y + 1, z];
          if (previous) lines.push(...previous, ...top, previous[0], previous[1] - 0.55, previous[2], top[0], top[1] - 0.55, top[2]);
          previous = top;
        }
      }
    }
  }
}

// Every solid silhouette: parapets, wire pickets, end caps, woods, ruins and poles.
function trenchFrontScenery(map: MapDefinition, boxes: BackdropBox[], lines: number[], models: BeyondPiece[]) {
  const ground = (x: number, z: number) => backdropHeight(map, x, z),
    hx = map.width / 2,
    hz = map.depth / 2,
    // Laid out round a field 288 m long: a longer one pushes it back.
    out = Math.max(0, hx - 144),
    from = boxes.length;
  // Shattered woods: splintered, leaning trunks with a few broken limbs.
  const wood = (cx: number, cz: number, count: number, spread: number, seed: number) => {
    for (let i = 0; i < count; i++) {
      const x = cx + (hash(seed + i * 3.7) - 0.5) * spread,
        z = cz + (hash(seed + i * 5.3) - 0.5) * spread * 0.7;
      // Nothing out here stops anybody, so none of it may stand on the field.
      if (Math.abs(x) < hx + 3 && Math.abs(z) < hz + 3) continue;
      const h = 3.5 + hash(seed + i * 1.9) * 8,
        w = 0.22 + hash(seed + i) * 0.3,
        yaw = hash(seed + i * 9.1) * Math.PI;
      boxes.push({ x, y: ground(x, z) - 0.3, z, w, h, d: w, yaw, lean: (hash(seed + i * 2.3) - 0.5) * 0.3, color: "#2d2722" });
      models.push(trunkPiece(boxes.at(-1)!, i + seed));
      if (hash(seed + i * 4.4) > 0.55)
        boxes.push({
          x: x + 0.4,
          y: ground(x, z) + h * 0.55,
          z,
          w: 0.12,
          h: 1.6 + hash(i) * 1.5,
          d: 0.12,
          yaw,
          lean: 0.9,
          color: "#2d2722",
        });
    }
  };
  wood(-150 - out, -95, 34, 70, 11);
  wood(165 + out, 120, 30, 60, 23);
  wood(-40, -190, 26, 80, 37);
  wood(55, 200, 24, 70, 41);
  wood(205 + out, -15, 20, 40, 53);
  // A shelled village behind Blue: roofless shells and the stump of a church spire.
  const stone = (x: number, z: number, w: number, d: number, h: number, yaw: number, seed: number) => {
    const y = ground(x, z) - 0.2,
      c = Math.cos(yaw),
      s = Math.sin(yaw);
    for (const [ox, oz, ww, dd] of [
      [0, -d / 2, w, 0.5],
      [0, d / 2, w, 0.5],
      [-w / 2, 0, 0.5, d],
      [w / 2, 0, 0.5, d],
    ]) {
      if (hash(seed + ox * 3 + oz) < 0.25) continue;
      const height = h * (0.45 + 0.55 * hash(seed + ox + oz * 7));
      // Walls run along x or z; a ruin's jagged top runs along its local x.
      const alongX = ww >= dd;
      boxes.push({
        x: x + ox * c - oz * s,
        y,
        z: z + ox * s + oz * c,
        w: alongX ? ww : dd,
        h: height,
        d: alongX ? dd : ww,
        yaw: alongX ? yaw : yaw + Math.PI / 2,
        color: hash(seed + oz) < 0.5 ? "#6a645a" : "#5c574f",
        shape: "ruin",
      });
    }
  };
  for (let i = 0; i < 9; i++)
    stone(
      -175 - out + (hash(i * 2.1) - 0.5) * 50,
      50 + (hash(i * 3.3) - 0.5) * 60,
      6 + hash(i) * 4,
      5 + hash(i * 1.7) * 3,
      4 + hash(i * 2.9) * 3,
      hash(i * 4.1) * 0.6,
      i * 13,
    );
  // The church: a roofless nave and a shell-broken tower with a jagged crown.
  stone(-161 - out, 78, 13, 6, 6, 0, 91);
  const churchY = ground(-152 - out, 78) - 0.2;
  boxes.push(
    { x: -152 - out, y: churchY, z: 78, w: 3.2, h: 10.5, d: 3.2, color: "#615c54" },
    { x: -152.7 - out, y: churchY + 10.5, z: 77.4, w: 1.4, h: 2.6, d: 1.6, color: "#58534c" },
    { x: -151.3 - out, y: churchY + 10.5, z: 78.8, w: 1.1, h: 1.5, d: 1.2, lean: 0.2, color: "#58534c" },
  );
  // A ruined château and a windmill skeleton behind Red.
  stone(188 + out, -60, 30, 10, 9, 0.08, 101);
  stone(205 + out, -51, 9, 8, 6, 0.08, 113);
  const chateauY = ground(172 + out, -61) - 0.2;
  boxes.push(
    { x: 172 + out, y: chateauY, z: -61, w: 6, h: 12.5, d: 6, color: "#625c52" },
    { x: 172.8 + out, y: chateauY + 12.5, z: -60.4, w: 2.4, h: 1.8, d: 2.6, color: "#58534b" },
  );
  const millY = ground(160 + out, 95);
  boxes.push({ x: 160 + out, y: millY - 0.2, z: 95, w: 4, h: 11, d: 4, color: "#55504a" });
  for (let i = 0; i < 4; i++)
    boxes.push({ x: 160 + out, y: millY + 6, z: 92.6, w: 0.35, h: 9, d: 0.2, yaw: 0, lean: (i * Math.PI) / 2 + 0.4, color: "#3b342c" });
  models.push(...frontPieces(ground, out, hx), ...polePieces(ground, hx + 6, (side) => side * 9 - 4));
  // Telegraph poles carrying wires back along both rear roads.
  for (const side of [-1, 1]) {
    let previous: number[] | null = null;
    for (let x = hx + 6; x < backdropRules.radius - 10; x += 24) {
      const px = side * x,
        pz = side * 9 - 4,
        y = ground(px, pz);
      boxes.push(
        { x: px, y: y - 0.2, z: pz, w: 0.22, h: 6.4, d: 0.22, color: "#3a3128" },
        { x: px, y: y + 5.7, z: pz, w: 0.14, h: 0.12, d: 1.6, color: "#3a3128" },
      );
      const top = [px, y + 5.65, pz];
      if (previous)
        for (const dz of [-0.65, 0.65]) {
          const mid = [(previous[0] + top[0]) / 2, (previous[1] + top[1]) / 2 - 0.5, (previous[2] + top[2]) / 2 + dz];
          lines.push(previous[0], previous[1], previous[2] + dz, ...mid, ...mid, top[0], top[1], top[2] + dz);
        }
      previous = top;
    }
  }
  standFor("far_ruins", boxes, from);
}

// Unit shapes in the box's local frame (x and z across [-0.5, 0.5], y up [0, 1]),
// as triangles wound outward from the shape's centre.
const outward = (triangles: number[][][], centre: number[]) =>
  triangles.map(([a, b, c]) => {
    const u = [0, 1, 2].map((k) => b[k] - a[k]),
      v = [0, 1, 2].map((k) => c[k] - a[k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const out = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3 - centre[k]);
    return n[0] * out[0] + n[1] * out[1] + n[2] * out[2] >= 0 ? [a, b, c] : [a, c, b];
  });
const ring = (sides: number, y: number, radius: number, turn = 0) =>
  Array.from({ length: sides }, (_, i) => {
    const a = ((i + turn) / sides) * Math.PI * 2;
    return [Math.cos(a) * radius, y, Math.sin(a) * radius];
  });
// A faceted, rounded crown: apex, two staggered rings of eight, a blunt base.
const crownTriangles = (() => {
  const top = [0, 1, 0],
    bottom = [0, 0.04, 0],
    upper = ring(8, 0.7, 0.4),
    lower = ring(8, 0.32, 0.5, 0.5);
  const triangles: number[][][] = [];
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    triangles.push([upper[i], top, upper[j]], [upper[i], upper[j], lower[i]], [upper[j], lower[j], lower[i]], [lower[i], lower[j], bottom]);
  }
  return outward(triangles, [0, 0.5, 0]);
})();
// A six-sided point: a pine tier, or a tapering trunk.
const spireTriangles = (() => {
  const apex = [0, 1, 0],
    base = ring(6, 0, 0.5);
  return outward(
    base.map((a, i) => [a, base[(i + 1) % 6], apex]),
    [0, 0.3, 0],
  );
})();

// A pitched roof, open underneath, its ridge along x.
const gableTriangles = (() => {
  const a = [-0.5, 0, -0.5],
    b = [0.5, 0, -0.5],
    c = [0.5, 0, 0.5],
    d = [-0.5, 0, 0.5],
    e = [-0.5, 1, 0],
    f = [0.5, 1, 0];
  return outward(
    [
      [a, b, f],
      [a, f, e],
      [d, c, f],
      [d, f, e],
      [a, d, e],
      [b, c, f],
    ],
    [0, 0.3, 0],
  );
})();
// A heap of tipped spoil: straight sides running out a little at the foot,
// gullied, under a blunt top.
const coneTriangles = (() => {
  const sides = 18,
    rings = (
      [
        [0, 0.5],
        [0.2, 0.36],
        [0.62, 0.17],
        [0.94, 0.045],
      ] as const
    ).map(([y, r], k) =>
      ring(sides, y, r).map(([x, h, z], i) => {
        const gully = k && k < 3 ? 1 - 0.07 * (i % 2) - 0.05 * (i % 5 === 0 ? 1 : 0) : 1;
        return [x * gully, h, z * gully];
      }),
    ),
    apex = [0, 1, 0],
    triangles: number[][][] = [];
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    for (let k = 0; k + 1 < rings.length; k++)
      triangles.push([rings[k][i], rings[k][j], rings[k + 1][j]], [rings[k][i], rings[k + 1][j], rings[k + 1][i]]);
    triangles.push([rings[3][i], rings[3][j], apex]);
  }
  return outward(triangles, [0, 0.2, 0]);
})();
const solids = { crown: crownTriangles, spire: spireTriangles, gable: gableTriangles, cone: coneTriangles };

// A shell-broken wall (visual upgrades idea 5): a slab whose top steps and
// slopes down in `ruinSteps` broken segments, each corner's height fixed by a
// hash of the box's place, so the skyline reads as ruins, not crates.
export const ruinSteps = 6;
export function ruinTriangles(seed: number) {
  const tops = Array.from({ length: ruinSteps + 1 }, (_, i) => {
    const v = Math.sin((seed + i * 1.618) * 127.1) * 43758.5453,
      r = v - Math.floor(v);
    // Ends stand a little lower; one gap in three runs down to half height.
    return Math.max(0.35, 1 - r * 0.5 - (i === 0 || i === ruinSteps ? 0.12 : 0) - (r > 0.82 ? 0.25 : 0));
  });
  const xs = tops.map((_, i) => -0.5 + i / ruinSteps),
    triangles: number[][][] = [];
  for (let i = 0; i < ruinSteps; i++) {
    const a = xs[i],
      b = xs[i + 1],
      ta = tops[i],
      tb = tops[i + 1];
    for (const z of [-0.5, 0.5])
      triangles.push(
        [
          [a, 0, z],
          [b, 0, z],
          [b, tb, z],
        ],
        [
          [a, 0, z],
          [b, tb, z],
          [a, ta, z],
        ],
      );
    triangles.push(
      [
        [a, ta, -0.5],
        [b, tb, -0.5],
        [b, tb, 0.5],
      ],
      [
        [a, ta, -0.5],
        [b, tb, 0.5],
        [a, ta, 0.5],
      ],
    );
  }
  for (const [x, t] of [
    [-0.5, tops[0]],
    [0.5, tops[ruinSteps]],
  ] as const)
    triangles.push(
      [
        [x, 0, -0.5],
        [x, 0, 0.5],
        [x, t, 0.5],
      ],
      [
        [x, 0, -0.5],
        [x, t, 0.5],
        [x, t, -0.5],
      ],
    );
  // Wound outward per face: from a centre just inside the face it belongs to.
  return triangles.map(([p, q, r]) => {
    const c = [(p[0] + q[0] + r[0]) / 3, (p[1] + q[1] + r[1]) / 3, (p[2] + q[2] + r[2]) / 3];
    const inward =
      Math.abs(Math.abs(c[2]) - 0.5) < 1e-6
        ? [c[0], c[1], 0]
        : Math.abs(Math.abs(c[0]) - 0.5) < 1e-6 && Math.abs(p[0] - q[0]) < 1e-6 && Math.abs(p[0] - r[0]) < 1e-6
          ? [0, c[1], c[2]]
          : [c[0], c[1] - 1, c[2]];
    return outward([[p, q, r]], inward)[0];
  });
}

// A filled sandbag, one unit each way: a pillow lying on its flat side, its
// ends drawn in. [across, up, along, and the normal], long side along z.
const bagShape = (() => {
  const vertices: number[][] = [],
    indices: number[] = [],
    around = 6,
    stations: [number, number][] = [
      [-0.5, 0.55],
      [-0.27, 1],
      [0.27, 1],
      [0.5, 0.55],
    ];
  stations.forEach(([along, girth], s) => {
    for (let i = 0; i < around; i++) {
      const a = ((i + 0.5) / around) * Math.PI * 2,
        c = Math.cos(a),
        n = Math.sin(a),
        // Squarish in section, so courses lie on each other.
        square = 1 / (Math.abs(c) ** 3 + Math.abs(n) ** 3) ** (1 / 3);
      vertices.push([c * square * 0.5 * girth, 0.5 + n * square * 0.5 * girth, along, c, n, [-1.1, -0.35, 0.35, 1.1][s]]);
    }
    if (s) {
      for (let i = 0; i < around; i++) {
        const a = (s - 1) * around + i,
          b = (s - 1) * around + ((i + 1) % around);
        indices.push(a, b, a + around, b, b + around, a + around);
      }
    }
  });
  for (let i = 1; i < around - 1; i++) {
    const last = (stations.length - 1) * around;
    indices.push(0, i + 1, i, last, last + i, last + i + 1);
  }
  return { vertices, indices };
})();
/** A mesh of boxes still being added to. */
export type BoxMesh = Record<"positions" | "normals" | "colors" | "indices", number[]>;
export const emptyBoxMesh = (): BoxMesh => ({ positions: [], normals: [], colors: [], indices: [] });
export function backdropBoxMesh(boxes: readonly BackdropBox[]): BackdropMesh {
  const mesh = emptyBoxMesh();
  addBoxes(mesh, boxes);
  return packedBoxes(mesh);
}
export const packedBoxes = ({ positions, normals, colors, indices }: BoxMesh): BackdropMesh => ({
  positions: new Float32Array(positions),
  normals: new Float32Array(normals),
  colors: new Float32Array(colors),
  indices: new Uint32Array(indices),
});
/** Adds the boxes to the end of `mesh`, and tells how many corners it then has. */
export function addBoxes({ positions, normals, colors, indices }: BoxMesh, boxes: readonly BackdropBox[]) {
  const faces = [
    [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    [
      [-1, 0, 0],
      [0, 0, 1],
      [0, 1, 0],
    ],
    [
      [0, 0, 1],
      [1, 0, 0],
      [0, 1, 0],
    ],
    [
      [0, 0, -1],
      [0, 1, 0],
      [1, 0, 0],
    ],
    [
      [0, 1, 0],
      [0, 0, 1],
      [1, 0, 0],
    ],
    [
      [0, -1, 0],
      [1, 0, 0],
      [0, 0, 1],
    ],
  ];
  for (const b of boxes) {
    const cy = Math.cos(b.yaw ?? 0),
      sy = Math.sin(b.yaw ?? 0),
      cl = Math.cos(b.lean ?? 0),
      sl = Math.sin(b.lean ?? 0);
    // Lean about the box's local z axis at its foot, then turn by yaw.
    const transform = (v: number[]) => {
      const lx = v[0] * cl - v[1] * sl,
        ly = v[0] * sl + v[1] * cl,
        lz = v[2];
      return [lx * cy + lz * sy, ly, -lx * sy + lz * cy];
    };
    const tint = linear(b.color);
    if (b.shape === "bag") {
      const first = positions.length / 3,
        long = b.d >= b.w;
      for (const [across, up, along, nx, ny, nz] of bagShape.vertices) {
        const p = transform(long ? [across * b.w, up * b.h, along * b.d] : [along * b.w, up * b.h, -across * b.d]),
          n = transform(long ? [nx / b.w, ny / b.h, nz / b.d] : [nz / b.w, ny / b.h, -nx / b.d]),
          length = Math.hypot(...n) || 1;
        positions.push(b.x + p[0], b.y + p[1], b.z + p[2]);
        normals.push(n[0] / length, n[1] / length, n[2] / length);
        // Dark where it beds on the course below, and at the tied neck.
        const shade = 0.62 + 0.42 * Math.min(1, up * 1.5) - (Math.abs(along) > 0.45 ? 0.12 : 0);
        // Half strength: drawn as sacking close by (src/engine/render/prop-detail.ts).
        colors.push(...tint.map((c) => c * shade), 0.5);
      }
      for (const i of bagShape.indices) indices.push(first + i);
      continue;
    }
    if (b.shape && b.shape !== "box") {
      for (const triangle of b.shape === "ruin" ? ruinTriangles(Math.round(b.x * 7 + b.z * 13)) : solids[b.shape]) {
        const first = positions.length / 3;
        const world = triangle.map((p) => transform([p[0] * b.w, p[1] * b.h, p[2] * b.d]));
        // Flat shading: the face normal, from the scaled and turned corners.
        const u = [0, 1, 2].map((k) => world[1][k] - world[0][k]),
          v = [0, 1, 2].map((k) => world[2][k] - world[0][k]);
        const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
          length = Math.hypot(...n) || 1;
        for (const p of world) {
          positions.push(b.x + p[0], b.y + p[1], b.z + p[2]);
          normals.push(n[0] / length, n[1] / length, n[2] / length);
          colors.push(...tint.map((c) => c * (n[1] < 0 ? 0.6 : 1)), 1);
        }
        indices.push(first, first + 1, first + 2);
      }
      continue;
    }
    for (const [n, u, v] of faces) {
      const first = positions.length / 3,
        normal = transform(n);
      for (const [p, q] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        const local = [0, 1, 2].map((k) => (n[k] + u[k] * p + v[k] * q) / 2);
        const scaled = [local[0] * b.w, (local[1] + 0.5) * b.h, local[2] * b.d],
          world = transform(scaled);
        positions.push(b.x + world[0], b.y + world[1], b.z + world[2]);
        normals.push(...normal);
        colors.push(...tint.map((c) => c * (n[1] < 0 ? 0.6 : 1)), 1);
      }
      indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  }
  return positions.length / 3;
}

// Kite balloons tethered behind each line, and smoke rising from distant fires.
export type KiteBalloon = { x: number; z: number; y: number; yaw: number /** The old finless kind of 1914 to 1916. */; sausage?: boolean };
export const backdropBalloons: KiteBalloon[] = [
  { x: -215, z: 35, y: 58, yaw: 0.3 },
  { x: 225, z: -40, y: 62, yaw: 2.9 },
];
export const backdropSmoke = [
  { x: -165, z: -125, scale: 1 },
  { x: 180, z: 105, scale: 1.3 },
  { x: 40, z: -215, scale: 0.9 },
];
// The town burns behind the trenches, and our own balloon watches from behind the guns.
const beershebaLife = {
  balloons: [
    { x: -290, z: 120, y: 74, yaw: 0.3 },
    { x: 1105, z: -120, y: 66, yaw: 2.9 },
  ],
  smoke: [
    { x: -152, z: -64, scale: 1.7 },
    { x: -186, z: 58, scale: 1.4 },
    { x: -140, z: -224, scale: 1.2 },
    { x: 34, z: 104, scale: 0.9 },
    { x: 436, z: 86, scale: 0.7 },
  ],
};
// Verdun's balloons hang behind each side's rear, clear of the village and the fort.
const verdunLife = {
  balloons: [
    { x: -238, z: -30, y: 60, yaw: 0.5, sausage: true },
    { x: 246, z: 40, y: 64, yaw: 2.7, sausage: true },
  ],
  smoke: [
    { x: -190, z: -140, scale: 1.1 },
    { x: 196, z: 128, scale: 1.2 },
    { x: -40, z: 220, scale: 0.9 },
  ],
};
// No kite balloons over Anzac's ridge; smoke from fires inland and up the coast, and from the ships' funnels.
const gallipoliLife = {
  balloons: [],
  smoke: [{ x: 190, z: -150, scale: 1 }, { x: 230, z: 120, scale: 0.9 }, ...fleetSmoke()],
};
/** A column of smoke. `y` is where it starts, if not on the land: a funnel's top. */
export type SmokeColumn = { x: number; z: number; scale: number; y?: number };
export const backdropLife = (map: Pick<MapDefinition, "id">): { balloons: KiteBalloon[]; smoke: SmokeColumn[] } =>
  dressed(map, "verdun-backdrop")
    ? verdunLife
    : dressed(map, "gallipoli-scrub")
      ? gallipoliLife
      : dressed(map, "beersheba-town")
        ? beershebaLife
        : {
            balloons: backdropBalloons.map((b) => ({
              ...b,
              sausage: map.id === "village" || map.id === "sawmill" || map.id === "st-eloi",
            })),
            smoke: backdropSmoke,
          };

// Distant shell bursts and flares follow a fixed timetable from the match tick,
// so the flash and its delayed rumble can be produced independently and agree.
export type DistantFlash = { tick: number; x: number; y: number; z: number };
export function distantFlashes(map: MapDefinition, from: number, to: number): DistantFlash[] {
  const out: DistantFlash[] = [];
  for (let slot = Math.max(0, Math.floor(from / 150) - 1); slot * 150 < to; slot++) {
    const tick = slot * 150 + Math.floor(hash(slot * 1.31) * 140);
    if (tick < from || tick >= to) continue;
    const angle = hash(slot * 2.77) * Math.PI * 2,
      distance = 150 + hash(slot * 3.91) * 110;
    const x = Math.cos(angle) * distance,
      z = Math.sin(angle) * distance,
      y = backdropHeight(map, x, z);
    // Nothing bursts under the sea.
    if (map.coast && y < coastalRules.seaLevel) continue;
    out.push({ tick, x, y, z });
  }
  return out;
}
export type DistantFlare = { tick: number; x: number; z: number; drift: number };
export function distantFlares(from: number, to: number): DistantFlare[] {
  const out: DistantFlare[] = [];
  for (let slot = Math.max(0, Math.floor(from / 600) - 1); slot * 600 < to; slot++) {
    const tick = slot * 600 + Math.floor(hash(slot * 5.17) * 420);
    if (tick < from || tick >= to) continue;
    const north = hash(slot * 6.3) < 0.5 ? -1 : 1;
    out.push({ tick, x: (hash(slot * 7.9) - 0.5) * 90, z: north * (120 + hash(slot * 8.7) * 80), drift: (hash(slot * 9.1) - 0.5) * 6 });
  }
  return out;
}
export const flareTicks = 7 * 30;
// A flare rises for 2.5 s, then hangs and sinks slowly while it burns.
export function flarePosition(flare: DistantFlare, tick: number) {
  const t = (tick - flare.tick) / 30;
  const y = t < 2.5 ? 42 * Math.sin(((t / 2.5) * Math.PI) / 2) : 42 - (t - 2.5) * 3.4;
  return { x: flare.x + flare.drift * t * 0.4, y, z: flare.z, burning: t >= 0 && t < flareTicks / 30 };
}
