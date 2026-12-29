import { groundHeight, type Box, type Depression, type MapDefinition, type WireSegment } from "./map";
import type { Vec } from "./engine/vec";
import type { TankModel } from "./tanks";
import { craterPonds } from "./no-mans-land";
import { bendPoint } from "./ypres-bend-point";

// Ypres's no man's land, filled (Cody, 2026-12-07: "a signature map"). The
// Frezenberg ground in August 1917 after a month of rain and shelling: shell
// holes overlapping shell holes, half of them full of water, the drowned
// Hanebeek wandering down the middle, the stumps of a roadside avenue and of
// the hedges, old wire left from earlier attacks and two tanks that bogged
// on the 16th of August and were never recovered.
//
// It is also the cover a 90 m crossing needs: crater bowls hide a crouching
// soldier, stumps and the hulls stop rounds, and nothing stands tall enough
// to make a fortress. Everything here is fixed by the layout (no simulation
// randomness), so every match, and both ends of a co-op game, see the same field.

const hash = (n: number) => {
  const s = Math.sin(n * 91.3458 + 17.17) * 47453.5453;
  return s - Math.floor(s);
};

export const ypresFieldRules = {
  // Where the field is dressed: inside each side's wire, and short of the
  // sector's long edges.
  halfWidth: 33,
  halfDepth: 72,
  craters: 44,
  scars: 80,
  stumps: 12,
  tangles: 9,
};

// The three ways across no man's land (Ypres map review, 2026-12-08): the
// railway embankment in the south (raised by src/trench-map.ts railwayRise),
// the sunken road through the middle and the Frezenberg road's avenue of
// trunks in the north. The field is played both ways (domination and capture
// the flag use all of it), so the lanes are laid turned about the centre:
// the railway runs out from the British line and gives out about 15 m short
// of the German wire (x 35.5), the avenue does the same from the German side,
// and the sunken road stops well short of both. The spurs below run on toward
// the front-trench flags, but a trench itself is still rushed in the open.
export const ypresLanes = {
  railway: { from: { x: -40, z: -58 }, to: { x: 20, z: -66 }, height: 1.4, top: 1.5, slope: 2.5 },
  road: { from: { x: -24, z: 13 }, to: { x: 24, z: 8 }, depth: 1.1, halfWidth: 2.3 },
  // Off the sunken road's line, a shallow way worn toward each front-trench
  // flag and ending in a deep hole short of the wire: men died in the last
  // 25 m, on ground with no cover at all (bot matches, 2026-12-24).
  spurs: [
    { from: { x: 10, z: -40 }, to: { x: 46, z: -44 }, hole: { x: 31, z: -43 } },
    { from: { x: 10, z: 36 }, to: { x: 45, z: 41 }, hole: { x: 31, z: 40 } },
    { from: { x: -10, z: 40 }, to: { x: -46, z: 44 }, hole: { x: -31, z: 43 } },
    { from: { x: -10, z: -36 }, to: { x: -45, z: -41 }, hole: { x: -31, z: -40 } },
  ],
  avenue: { from: { x: 40, z: 58 }, to: { x: -20, z: 66 }, spacing: 4, offset: 2.6 },
};
const bendLane = <T extends { from: Vec; to: Vec }>(l: T): T => ({ ...l, from: bendPoint(l.from), to: bendPoint(l.to) });
/** The same ways on the bent front (src/ypres-bend.ts). */
export const bentLanes: typeof ypresLanes = {
  railway: bendLane(ypresLanes.railway),
  road: bendLane(ypresLanes.road),
  spurs: ypresLanes.spurs.map((l) => ({ ...bendLane(l), hole: bendPoint(l.hole) })),
  avenue: bendLane(ypresLanes.avenue),
};
/** What lies across the field, on the straight front or the bent one. */
const laid = (bent: boolean) =>
  bent ? { lanes: bentLanes, derelicts: ypresDerelicts.map(bendPoint) } : { lanes: ypresLanes, derelicts: ypresDerelicts };
// Distance from a point to a lane's centre line, and how far along it (0..1).
export function laneDistance(lane: { from: Vec; to: Vec }, x: number, z: number) {
  const dx = lane.to.x - lane.from.x,
    dz = lane.to.z - lane.from.z,
    length = Math.hypot(dx, dz);
  const t = Math.max(0, Math.min(1, ((x - lane.from.x) * dx + (z - lane.from.z) * dz) / (length * length)));
  return { distance: Math.hypot(x - (lane.from.x + dx * t), z - (lane.from.z + dz * t)), t, length };
}
// A crater that lands where it lands: kept off what the layout already put in
// no man's land (the landmarks, the low remnants) and off the wire belts.
interface Keep extends Vec {
  r: number;
}

export interface Derelict extends Vec {
  model: TankModel;
  yaw: number;
  pitch: number;
  roll: number;
  // How far the hull sits down into the mud, metres.
  sink: number;
}

export interface YpresField {
  craters: (Vec & { radius: number; depth: number })[];
  scars: Depression[];
  derelicts: Derelict[];
}

// The two bogged Mark IVs, nose down in their own shell holes, facing the
// German line they were driving at. Their hulls run along x so the collider
// (an axis-aligned box) matches what is drawn.
export const ypresDerelicts: Derelict[] = [
  // Reared up out of the hole its tail slid back into, tracks against the sky:
  // the picture everyone has of a tank at Passchendaele.
  { model: "mark-iv", x: -7, z: 19, yaw: Math.PI / 2 + 0.06, pitch: 0.42, roll: 0.07, sink: 0.1 },
  { model: "mark-iv", x: 21, z: -50, yaw: Math.PI / 2 - 0.05, pitch: -0.05, roll: -0.09, sink: 0.45 },
];

// Standing on its tail: the hole is behind it rather than under it.
const reared = (d: Derelict) => d.pitch > 0.3;

// The terrain half: craters, scars and the drowned stream, cut into the
// ground with the rest of the relief. `keep` lists places to leave whole.
// `bend` lays it on the bent front, clear of that front's own diggings.
export function ypresFieldTerrain(
  keep: Keep[],
  bend?: { point: <T extends Vec>(p: T) => T; clear: (x: number, z: number, radius: number) => boolean },
): YpresField {
  const r = ypresFieldRules,
    { lanes, derelicts } = laid(!!bend),
    place = (x: number, z: number): Vec => (bend ? bend.point({ x, z }) : { x, z });
  const craters: YpresField["craters"] = [];
  // Shells fell on the lanes too, but none landed square on the sunken road's
  // bed or the embankment's crest: each stays one way across.
  const along = (lane: { from: Vec; to: Vec }, step: number) => {
    const length = Math.hypot(lane.to.x - lane.from.x, lane.to.z - lane.from.z),
      points: Vec[] = [];
    for (let d = 0; d <= length + 1e-6; d += step)
      points.push({ x: lane.from.x + ((lane.to.x - lane.from.x) * d) / length, z: lane.from.z + ((lane.to.z - lane.from.z) * d) / length });
    return points;
  };
  keep = [
    ...keep,
    ...along(lanes.road, 3).map((p) => ({ ...p, r: 1.5 })),
    ...along(lanes.railway, 3).map((p) => ({ ...p, r: 0.8 })),
    ...lanes.spurs.flatMap((l) => along(l, 3).map((p) => ({ ...p, r: 1.5 }))),
  ];
  // Each derelict sits in the crater it bogged in.
  for (const d of derelicts) craters.push({ x: d.x + (reared(d) ? -4 : 1.5), z: d.z, radius: 5.2, depth: reared(d) ? 1.25 : 1 });
  for (const l of lanes.spurs) craters.push({ ...l.hole, radius: 3.6, depth: 1.2 });
  const clear = (x: number, z: number, radius: number) =>
    (!bend || bend.clear(x, z, radius)) &&
    !keep.some((k) => Math.hypot(x - k.x, z - k.z) < k.r + radius) &&
    // Overlapping is the look; one crater swallowing another is not.
    !craters.some((c) => Math.hypot(x - c.x, z - c.z) < (c.radius + radius) * 0.62);
  for (let i = 0; craters.length < r.craters + derelicts.length + lanes.spurs.length && i < 2000; i++) {
    // Thicker toward the middle, where the barrages fell on both sides' lines
    // and on the attacks between them.
    const u = hash(i * 3.1) * 2 - 1,
      { x, z } = place(Math.sign(u) * Math.abs(u) ** 1.35 * r.halfWidth * 0.94, (hash(i * 7.7) * 2 - 1) * r.halfDepth);
    const radius = 2.3 + hash(i * 1.9) ** 1.6 * 2.6;
    if (!clear(x, z, radius)) continue;
    // Deep enough that a man crouching in the bottom is out of sight of
    // both lines (relief cuts up to 1.3 m here, src/trench-map.ts).
    craters.push({ x, z, radius, depth: 0.75 + hash(i * 5.3) * 0.45 });
  }
  const scars: Depression[] = [];
  for (let i = 0; scars.length < r.scars && i < 3000; i++) {
    const { x, z } = place((hash(i * 4.3 + 11) * 2 - 1) * r.halfWidth, (hash(i * 6.1 + 5) * 2 - 1) * r.halfDepth);
    const radius = 1 + hash(i * 2.7) * 1.6;
    if (bend && !bend.clear(x, z, radius)) continue;
    if (keep.some((k) => Math.hypot(x - k.x, z - k.z) < k.r + radius)) continue;
    if (craters.some((c) => Math.hypot(x - c.x, z - c.z) < c.radius * 0.7)) continue;
    const squash = 0.7 + hash(i * 8.9) * 0.5;
    scars.push({
      x,
      z,
      radiusX: radius * squash,
      radiusZ: radius / squash,
      depth: 0.16 + hash(i * 3.3) * 0.22,
      rotation: hash(i * 9.1) * Math.PI,
      irregularity: 0.14,
      phase: i * 1.37,
    });
  }
  // The Hanebeek: a drowned ditch wandering north to south a little on the
  // German side of the middle, a chain of long hollows that hold water.
  for (let z = -r.halfDepth + 4, i = 0; z <= r.halfDepth - 4; z += 7.5, i++) {
    const { x } = place(5 + Math.sin(z * 0.045 + 0.6) * 6 + Math.sin(z * 0.13) * 1.5, z);
    const ahead = place(5 + Math.sin((z + 7.5) * 0.045 + 0.6) * 6 + Math.sin((z + 7.5) * 0.13) * 1.5, z + 7.5).x;
    if (keep.some((k) => Math.hypot(x - k.x, z - k.z) < k.r + 1)) continue;
    scars.push({
      x,
      z,
      radiusX: 1.9 + hash(i * 2.2) * 0.6,
      radiusZ: 5.2,
      depth: 0.42,
      rotation: Math.atan2(ahead - x, 7.5),
      irregularity: 0.12,
      phase: 40 + i,
    });
  }
  // The sunken road: a cart track worn a metre below the fields, its bed a
  // chain of long hollows (as the Hanebeek is) that shallow out at each end.
  const road = lanes.road;
  const sink = (lane: { from: Vec; to: Vec }, phase: number) => {
    const bed = along(lane, 3.5),
      heading = Math.atan2(lane.to.z - lane.from.z, lane.to.x - lane.from.x);
    bed.forEach((p, i) => {
      const ends = Math.min(1, (i + 1) / 3, lane === road ? (bed.length - i) / 3 : 1);
      scars.push({
        x: p.x,
        z: p.z,
        radiusX: 4.6,
        radiusZ: road.halfWidth,
        depth: road.depth * ends,
        rotation: -heading,
        irregularity: 0.06,
        phase: phase + i,
      });
    });
  };
  sink(road, 90);
  lanes.spurs.forEach((l, i) => sink(l, 110 + i * 10));
  return { craters, scars, derelicts };
}

// The standing half, laid on the cut ground: shattered trees and stumps, old
// tangles of wire, and the colliders for the derelict hulls.
export function ypresFieldStanding(map: MapDefinition): { boxes: Box[]; wire: WireSegment[] } {
  const r = ypresFieldRules,
    { lanes, derelicts } = laid(!!map.layoutBend),
    place = (x: number, z: number): Vec => (map.layoutBend ? bendPoint({ x, z }) : { x, z }),
    boxes: Box[] = [],
    wire: WireSegment[] = [];
  const ponds = craterPonds(map);
  const taken = (x: number, z: number, w: number, d: number) =>
    [...map.boxes, ...boxes].some((b) => Math.abs(b.x - x) < (b.w + w) / 2 + 0.8 && Math.abs(b.z - z) < (b.d + d) / 2 + 0.8) ||
    (map.wireBelts ?? []).some((b) => Math.abs(b.x - x) < (b.w + w) / 2 + 0.5 && Math.abs(b.z - z) < (b.d + d) / 2 + 0.5) ||
    map.sectors.some((s) => Math.hypot(s.x - x, s.z - z) < 8);
  const wet = (x: number, z: number, pad: number) => ponds.some((p) => Math.hypot(x - p.x, z - p.z) < p.radius + pad);
  // The lowest ground under a footprint, so nothing floats on a crater lip.
  const footing = (x: number, z: number, w: number, d: number) => {
    let low = Infinity,
      high = -Infinity;
    for (const [dx, dz] of [
      [0, 0],
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const y = groundHeight(x + (dx * w) / 2, z + (dz * d) / 2, map);
      low = Math.min(low, y);
      high = Math.max(high, y);
    }
    return { low, high };
  };
  // Derelicts: one solid box per hull, its render hidden (src/rendering.ts
  // draws the tank itself), resting on the bottom of its shell hole.
  derelicts.forEach((d, i) => {
    if (reared(d)) {
      // Three blocks stepping up with the hull, each solid down to the mud.
      const at = groundHeight(d.x, d.z, map) - d.sink;
      for (const [j, u] of [-2.5, 0, 2.5].entries()) {
        const { low } = footing(d.x + u, d.z, 2.5, 3.8);
        const top = at + 2.3 + u * Math.sin(d.pitch);
        boxes.push({ id: `derelict-${i}-${j}`, kind: "barrier", x: d.x + u, z: d.z, w: 2.5, d: 3.8, h: top - low, baseY: low });
      }
      return;
    }
    const { low } = footing(d.x, d.z, 7.6, 3.8);
    boxes.push({ id: `derelict-${i}`, kind: "barrier", x: d.x, z: d.z, w: 7.6, d: 3.8, h: 2.45 - d.sink, baseY: low });
  });
  // The avenue of the old Frezenberg road crosses no man's land on a slant;
  // every few metres a trunk still stands, stripped to a bare pole against the
  // sky: the road's one line across the field, seen from either trench. Hedge stumps lie scattered across the rest.
  const av = lanes.avenue,
    avLength = Math.hypot(av.to.x - av.from.x, av.to.z - av.from.z);
  const across = { x: -(av.to.z - av.from.z) / avLength, z: (av.to.x - av.from.x) / avLength };
  const trunks = Math.floor(avLength / av.spacing) + 1;
  let n = 0;
  for (let i = 0; n < r.stumps + 2 * trunks && i < 600; i++) {
    // First the avenue, a trunk each side every few metres (one in five gone
    // altogether); then hedge stumps scattered across the rest.
    const onRoad = i < 2 * trunks;
    if (onRoad && hash(i * 2.9) < 0.2) continue;
    const t = Math.floor(i / 2) / Math.max(1, trunks - 1),
      side = i % 2 ? 1 : -1;
    const p = onRoad
      ? {
          x: av.from.x + (av.to.x - av.from.x) * t + across.x * side * av.offset,
          z: av.from.z + (av.to.z - av.from.z) * t + across.z * side * av.offset,
        }
      : place((hash(i * 5.5) * 2 - 1) * r.halfWidth, (hash(i * 3.9) * 2 - 1) * r.halfDepth);
    const x = p.x + (onRoad ? (hash(i * 7.3) - 0.5) * 0.8 : 0),
      z = p.z + (onRoad ? (hash(i * 1.1) - 0.5) * 0.8 : 0);
    // The avenue's trunks mostly still stand, no thicker than the rest: they
    // hide no more of a man than a stump does, however high they reach.
    const tall = hash(i * 4.4) < (onRoad ? 0.8 : 0.3),
      w = tall ? 0.4 + hash(i) * 0.2 : 0.7 + hash(i) * 0.3;
    if (Math.abs(x) > r.halfWidth || Math.abs(z) > r.halfDepth || taken(x, z, w, w) || wet(x, z, 0.8)) continue;
    const { low, high } = footing(x, z, w, w);
    if (high - low > 0.5) continue;
    n++;
    boxes.push(
      tall
        ? {
            id: `field-tree-${i}`,
            kind: "tree",
            treeStyle: hash(i * 6.6) < (onRoad ? 0.25 : 0.6) ? "snapped" : "bare",
            x,
            z,
            w,
            d: w,
            h: (onRoad ? 5 + hash(i * 8.1) * 5 : 1.6 + hash(i * 8.1) * 3.4) + (high - low),
            baseY: low - 0.05,
          }
        : { id: `field-stump-${i}`, kind: "stump", x, z, w, d: w, h: 0.45 + hash(i * 8.1) * 0.4 + (high - low), baseY: low - 0.03 },
    );
  }
  // The railway on its embankment: sleepers along the crest, the rails torn
  // up and twisted away except where a length still lies across them, and
  // the stumps of the telegraph poles beside the line.
  const rail = lanes.railway,
    railLength = Math.hypot(rail.to.x - rail.from.x, rail.to.z - rail.from.z);
  for (let d = 4, i = 0; d <= railLength - 4; d += 1.6, i++) {
    const x = rail.from.x + ((rail.to.x - rail.from.x) * d) / railLength,
      z = rail.from.z + ((rail.to.z - rail.from.z) * d) / railLength;
    if (wet(x, z, 0.5) || hash(i * 3.7 + 1) < 0.18) continue;
    const { low, high } = footing(x, z, 0.3, 2.2);
    if (high - low > 0.3) continue;
    boxes.push({ id: `field-rail-sleeper-${i}`, kind: "wood", x, z, w: 0.3, d: 2.2, h: 0.12 + (high - low), baseY: low - 0.04 });
    if (hash(i * 5.1 + 2) < 0.45)
      for (const side of [-0.72, 0.72])
        boxes.push({
          id: `field-rail-${i}-${side > 0 ? "n" : "s"}`,
          kind: "barrier",
          x,
          z: z + side,
          w: 1.6,
          d: 0.08,
          h: 0.24 + (high - low),
          baseY: low - 0.04,
        });
  }
  for (let d = 6, i = 0; d <= railLength - 6; d += 11, i++) {
    const x = rail.from.x + ((rail.to.x - rail.from.x) * d) / railLength,
      z = rail.from.z + ((rail.to.z - rail.from.z) * d) / railLength - 2.4;
    if (taken(x, z, 0.3, 0.3) || wet(x, z, 0.5)) continue;
    const { low, high } = footing(x, z, 0.3, 0.3);
    boxes.push({
      id: `field-rail-pole-${i}`,
      kind: "wood",
      x,
      z,
      w: 0.26,
      d: 0.26,
      h: 1.4 + hash(i * 2.1) * 3 + (high - low),
      baseY: low - 0.05,
    });
  }
  // Wire from earlier attacks, long since cut by shellfire: low tangles that
  // catch the eye and the rain but no longer stop anyone.
  for (let i = 0, made = 0; made < r.tangles && i < 300; i++) {
    const { x, z } = place((hash(i * 9.7 + 3) * 2 - 1) * (r.halfWidth - 4), (hash(i * 2.3 + 7) * 2 - 1) * r.halfDepth);
    if (taken(x, z, 3, 4) || wet(x, z, 0.5)) continue;
    made++;
    wire.push({ id: `old-wire-${i}`, team: x < 0 ? "blue" : "red", x, z, w: 3, d: 4, broken: true });
  }
  return { boxes, wire };
}
