import { groundHeight, dist, playArea, type MapDefinition, type TerrainElevation } from "./map";
import type { Vec } from "./engine/vec";
import type { BackdropBox } from "./backdrop";
import type { TrackSegment } from "./ypres-dressing";
import { dressed } from "./map-traits";

// The lie of the land under the Verdun woods (proposal item 4, 2026-12-09):
// the long ridge Fort Souville stands on in the French rear, the Fleury
// ridge the village straddles, and the Ravin de la Dame, a wooded ravine
// that climbs out of the German rear past the Dame flag and runs on between
// Thiaumont and the Quatre Cheminées to the Poudrière; and a second in the
// south, round Fleury into the living wood. The ridges are quick and seen
// from everywhere; the ravines hide a man, and hold the gas. Authored, not
// surveyed.
//
// Laid as the terrain's `hill` field, so the trenches, saps, scars and banks
// already authored follow it down and up (as on Gallipoli's hillside): a
// trench that crosses the ravine dips with it and stays a trench.

const smooth = (t: number) => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};

// Distance from p to a polyline, and how far along it (0..1) the nearest point lies.
export function polylineDistance(points: readonly Vec[], p: Vec) {
  let best = Infinity,
    at = 0,
    run = 0,
    total = 0;
  for (let i = 1; i < points.length; i++) total += dist(points[i - 1], points[i]);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      dx = b.x - a.x,
      dz = b.z - a.z,
      len = Math.hypot(dx, dz);
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (len * len)));
    const d = Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
    if (d < best) {
      best = d;
      at = (run + t * len) / total;
    }
    run += len;
  }
  return { distance: best, t: at, length: total };
}

export const verdunRelief = {
  // Ravin de la Dame: floor half-width, then sides that climb out over `side`
  // metres (steepest about 1 in 3, walkable everywhere).
  ravine: {
    points: [
      { x: 140, z: -50 },
      { x: 108, z: -38 },
      { x: 74, z: -29 },
      { x: 44, z: -26 },
      { x: 18, z: -30 },
      { x: 0, z: -27 },
      { x: -16, z: -26 },
      { x: -34, z: -24 },
      // On past the magazine and the last French posts, through the living wood to
      // where Sainte-Fine can be come at from the side: the last flags were only ever gone at from
      // the front, and the attack broke there (bot battles, 2027-01-02).
      { x: -52, z: -26 },
      { x: -72, z: -29 },
      { x: -90, z: -27 },
      { x: -106, z: -20 },
    ],
    depth: 2.7,
    floor: 2.5,
    side: 11,
    ends: 14,
  },
  // A second one in the south, from in front of the German wire past Fleury
  // into the living wood behind it, as far as the chapel: a hidden way round the village.
  southRavine: {
    points: [
      { x: 50, z: 50 },
      { x: 26, z: 44 },
      { x: 4, z: 38 },
      { x: -20, z: 48 },
      { x: -56, z: 52 },
      { x: -84, z: 52 },
      { x: -104, z: 45 },
    ],
    depth: 2.4,
    floor: 2.5,
    side: 11,
    ends: 14,
  },
  // Fort Souville's ditch, along the foot of its wall (src/maps/verdun/gate.ts).
  ditch: { x: -141.5, z0: -68, z1: 0, depth: 0.9, floor: 1.5, side: 7, ends: 10 },
  // Crest lines and heights; the ground falls away either side over `fall` metres.
  ridges: [
    // Fort Souville's ridge, north to south across the French rear.
    {
      name: "Souville",
      points: [
        { x: -130, z: -70 },
        { x: -128, z: 0 },
        { x: -134, z: 70 },
      ],
      height: 3.4,
      fall: 26,
    },
    // The Fleury ridge, from the French rear out toward Thiaumont.
    {
      name: "Fleury",
      points: [
        { x: -92, z: 18 },
        { x: -62, z: 20 },
        { x: -40, z: 20 },
        { x: -28, z: 14 },
      ],
      height: 2.4,
      fall: 18,
      ends: 10,
    },
    // The Hardaumont spur the Germans hold opposite it.
    {
      name: "Hardaumont",
      points: [
        { x: 116, z: 48 },
        { x: 80, z: 36 },
        { x: 50, z: 30 },
        { x: 36, z: 20 },
      ],
      height: 2,
      fall: 16,
      ends: 10,
    },
  ],
  // Ground the woods' rear tracks run along, laid with logs across them.
  corduroy: [
    // From the gate of Fort Souville over its ridge down to the support line.
    [
      { x: -148, z: -34 },
      { x: -139, z: -24 },
      { x: -128, z: -14 },
      { x: -116, z: -18 },
      { x: -100, z: -10 },
      { x: -86, z: -4 },
    ],
    // A German supply track out of Caillette Wood toward the Dame ravine.
    [
      { x: 150, z: 14 },
      { x: 132, z: 10 },
      { x: 116, z: 14 },
      { x: 100, z: 8 },
      { x: 86, z: 4 },
    ],
  ] as Vec[][],
  corduroyWidth: 2.6,
};

// Height of the authored relief at x, z (metres above the old flat ground).
export function verdunHillAt(x: number, z: number, width: number, depth: number) {
  let h = 0;
  for (const r of verdunRelief.ridges) {
    const { distance, t, length } = polylineDistance(r.points, { x, z });
    const ends = r.ends ? smooth((t * length) / r.ends) * smooth(((1 - t) * length) / r.ends) : 1;
    h = Math.max(h, r.height * ends * (1 - smooth(distance / r.fall)));
  }
  let cut = 0;
  for (const v of [verdunRelief.ravine, verdunRelief.southRavine]) {
    const { distance, t, length } = polylineDistance(v.points, { x, z });
    const ends = smooth((t * length) / v.ends) * smooth(((1 - t) * length) / v.ends);
    cut = Math.max(cut, v.depth * ends * (1 - smooth((distance - v.floor) / v.side)));
  }
  const d = verdunRelief.ditch,
    along = smooth((z - d.z0) / d.ends) * smooth((d.z1 - z) / d.ends),
    ditch = d.depth * along * (1 - smooth((Math.abs(x - d.x) - d.floor) / d.side));
  // Nothing at the map's own edge, so the backdrop meets the ground level.
  const edge = smooth((width / 2 - Math.abs(x)) / 10) * smooth((depth / 2 - Math.abs(z)) / 10);
  return (h - cut - ditch) * edge;
}

export function buildVerdunHill(width: number, depth: number): TerrainElevation {
  const spacing = 2,
    columns = width / spacing + 1,
    rows = depth / spacing + 1,
    values = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < columns; col++)
      values[row * columns + col] = verdunHillAt(-width / 2 + col * spacing, -depth / 2 + row * spacing, width, depth);
  return { originX: -width / 2, originZ: -depth / 2, spacing, columns, rows, values };
}

// Corduroy road: logs laid side by side across the track, bedded into the
// mud. Visual only (feet pass over them); one mesh with the duckboards.
const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};
export function verdunCorduroy(map: MapDefinition): TrackSegment[] {
  if (!dressed(map, "verdun-relief")) return [];
  const out: TrackSegment[] = [],
    top = map.terrain?.bankHeight ?? 0,
    half = verdunRelief.corduroyWidth / 2;
  const edge = playArea(map).width / 2;
  verdunRelief.corduroy.forEach((whole, n) => {
    // On a piece of the field, the road that is there.
    const route = map.cutAt ? whole.map((p) => ({ x: p.x - map.cutAt!, z: p.z })).filter((p) => Math.abs(p.x) <= edge) : whole;
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1],
        b = route[i],
        length = dist(a, b),
        steps = Math.max(1, Math.round(length / 2.4));
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const along = { x: Math.sin(yaw), z: Math.cos(yaw) },
        across = { x: Math.cos(yaw), z: -Math.sin(yaw) };
      for (let k = 0; k < steps; k++) {
        const t = (k + 0.5) / steps,
          c = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t },
          id = n * 1000 + i * 50 + k;
        if (
          Object.values(map.spawn).some((s) => dist(s, c) < 6) ||
          map.boxes.some((q) => Math.abs(q.x - c.x) < q.w / 2 + 1.4 && Math.abs(q.z - c.z) < q.d / 2 + 1.4)
        )
          continue;
        const at = (u: number, v: number) => groundHeight(c.x + across.x * u + along.x * v, c.z + across.z * u + along.z * v, map);
        // Never down into a trench, sap or shelter bay, nor across a tilted bank.
        if (map.terrain?.rectangles.some((r) => r.h < top && Math.abs(r.x - c.x) < r.w / 2 + 2 && Math.abs(r.z - c.z) < r.d / 2 + 2))
          continue;
        if ([-1.2, 1.2].some((v) => Math.abs(at(-half, v) - at(half, v)) > 0.5)) continue;
        const boxes: BackdropBox[] = [];
        for (let s = 0; s < 12; s++) {
          if (hash(id * 7 + s) < 0.07) continue; // a log rotted or burnt out
          const v = -1.1 + s * 0.2,
            wear = hash(id * 11 + s) - 0.5,
            len = verdunRelief.corduroyWidth + wear * 0.5;
          const y = (at(-len / 2, v) + at(len / 2, v)) / 2;
          boxes.push({
            x: wear * 0.25,
            y: y - 0.05,
            z: v,
            w: len,
            h: 0.14,
            d: 0.17,
            yaw: wear * 0.1,
            color: s % 4 ? (wear > 0.2 ? "#5d4d39" : "#54452f") : "#463a2a",
          });
        }
        out.push({ x: c.x, z: c.z, yaw, boxes });
      }
    }
  });
  return out;
}
