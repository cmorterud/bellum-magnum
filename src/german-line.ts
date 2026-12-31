import { asOneProp } from "./prop-settle";
import type { BackdropBox } from "./backdrop";
import { factionFor } from "./loadouts";
import { deeperBy } from "./ypres-layout";
import { groundHeight, type Box, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import { dugouts, rearWallIntact, trenchStretches, type TrenchStretch } from "./trench-dressing";

// Ypres, 1917: what tells a man which line he is looking at before any
// uniform comes into view. The German side was built in concrete: small
// pillboxes (MEBU) poured into the back of the front trench, deep mined
// dugouts (Stollen) with concrete mouths, slab walls between timber
// stretches (src/trench-dressing.ts revetmentStyle), and a narrow-gauge
// field railway (Feldbahn) bringing it all up behind the support line.
// The British side keeps its sandbags, dumps and carts.
//
// Everything drawn here except the railway wagons is presentation only, set
// into the rear wall of a trench or flat on the bank behind it, so it never
// adds cover, blocks a shot or snags a soldier climbing out.

export const germanLineRules = {
  // Pillboxes stand only on front stretches at least this long...
  mebuStretch: 16,
  // ...this far from a flag's own strongpoint or any other landmark...
  landmarkClear: 9,
  // ...and one more on a stretch twice the length.
  mebuSpacing: 18,
  // The narrow-gauge line runs north to south here, behind the German support line (railwayX).
  railX: 96,
  sleeperSpacing: 0.75,
  gauge: 0.6,
};

const railwayX = (map: MapDefinition) => germanLineRules.railX + deeperBy(map.layoutRear).railway;

export const germanConcrete = (map: MapDefinition) => !!map.layoutWiden && factionFor(map, "red") === "german";

const concrete = "#6a675f",
  roofTone = "#625f58",
  shadow = "#141311",
  steel = "#2f302c",
  earth = "#6b5d44";
const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 7.23) * 43758.5453;
  return s - Math.floor(s);
};
const floorAt = (s: TrenchStretch, z: number, map: MapDefinition) => groundHeight(s.floorX, z, map);
const rearWall = (s: TrenchStretch) => s.floorX + s.rear * s.half;

export type MebuSite = { s: TrenchStretch; z: number };
// Where a pillbox sits in the back wall of the German front trench.
export function mebuSites(map: MapDefinition): MebuSite[] {
  if (!germanConcrete(map)) return [];
  const out: MebuSite[] = [];
  for (const s of trenchStretches(map)) {
    if (s.team !== "red" || !s.front || s.z1 - s.z0 < germanLineRules.mebuStretch) continue;
    const length = s.z1 - s.z0,
      mid = (s.z0 + s.z1) / 2;
    const wanted =
      length >= germanLineRules.mebuStretch * 2 ? [mid - germanLineRules.mebuSpacing / 2, mid + germanLineRules.mebuSpacing / 2] : [mid];
    for (const z0 of wanted)
      for (const dz of [0, 2, -2, 4, -4]) {
        const z = z0 + dz,
          at = { x: rearWall(s), z };
        if (z < s.z0 + 2.5 || z > s.z1 - 2.5 || !rearWallIntact(map, s, z, 1.8)) continue;
        if ((map.landmarks ?? []).some((l) => Math.hypot(l.x - at.x, l.z - at.z) < germanLineRules.landmarkClear)) continue;
        out.push({ s, z });
        break;
      }
  }
  return out;
}

// The pillbox's face in the back wall, with its loophole and steel door, and
// the slab roof with its skin of earth just showing above the bank behind.
export function mebuBoxes(map: MapDefinition, { s, z }: MebuSite): BackdropBox[] {
  const x0 = rearWall(s),
    r = s.rear,
    floor = floorAt(s, z, map),
    bank = map.terrain?.bankHeight ?? 2.4;
  return [
    { x: x0 - r * 0.12, y: floor, z, w: 0.24, h: bank - floor + 0.28, d: 3.4, color: concrete },
    { x: x0 - r * 0.25, y: floor + 1.45, z: z - 0.35, w: 0.03, h: 0.22, d: 1.3, color: shadow },
    { x: x0 - r * 0.26, y: floor + 1.4, z: z - 0.35, w: 0.06, h: 0.05, d: 1.5, color: steel },
    { x: x0 - r * 0.25, y: floor, z: z + 1.15, w: 0.04, h: 1.7, d: 0.72, color: steel },
    { x: x0 + r * 1.7, y: bank - 0.05, z, w: 3.6, h: 0.35, d: 3.6, color: roofTone },
    { x: x0 + r * 2.1, y: bank + 0.28, z, w: 2.4, h: 0.16, d: 2.8, color: earth },
    { x: x0 + r * 2.7, y: bank + 0.3, z: z + 0.9, w: 0.12, h: 0.55, d: 0.12, color: steel },
  ];
}

// One mined dugout mouth on each German stretch: a concrete frame and lintel,
// the dark of the stairway going down, and a step lip at the foot.
export function stollenSites(map: MapDefinition): { s: TrenchStretch; z: number }[] {
  if (!germanConcrete(map)) return [];
  const taken: Vec[] = [...mebuSites(map).map(({ s, z }) => ({ x: rearWall(s), z })), ...dugouts(map)];
  const out: { s: TrenchStretch; z: number }[] = [];
  for (const s of trenchStretches(map)) {
    if (s.team !== "red" || s.z1 - s.z0 < 12) continue;
    const mid = (s.z0 + s.z1) / 2;
    for (const dz of [3, -3, 5, -5, 0, 7, -7]) {
      const z = mid + dz;
      // Clear of the signboard at the stretch's start and its ends.
      if (z < s.z0 + 3.5 || z > s.z1 - 2 || !rearWallIntact(map, s, z, 1)) continue;
      if (taken.some((t) => Math.abs(t.x - rearWall(s)) < 3 && Math.abs(t.z - z) < 3.5)) continue;
      out.push({ s, z });
      taken.push({ x: rearWall(s), z });
      break;
    }
  }
  return out;
}

export function stollenBoxes(map: MapDefinition, { s, z }: { s: TrenchStretch; z: number }): BackdropBox[] {
  const x0 = rearWall(s),
    r = s.rear,
    floor = floorAt(s, z, map),
    x = x0 - r * 0.1;
  return [
    { x, y: floor, z: z - 0.72, w: 0.26, h: 2.0, d: 0.26, color: concrete },
    { x, y: floor, z: z + 0.72, w: 0.26, h: 2.0, d: 0.26, color: concrete },
    { x, y: floor + 1.85, z, w: 0.3, h: 0.32, d: 1.74, color: concrete },
    { x: x0 + r * 0.02, y: floor, z, w: 0.03, h: 1.85, d: 1.18, color: shadow },
    { x: x0 - r * 0.2, y: floor, z, w: 0.4, h: 0.12, d: 1.18, color: "#5b5244" },
    { x: x0 - r * 0.24, y: floor + 2.22, z, w: 0.03, h: 0.22, d: 0.66, color: "#6d5a3c" },
  ];
}

// The field railway behind the German support line: sleepers and two rails
// following the ground, broken where a box (a house, a strongpoint) stands in
// the way and in two places where shells have cut it.
export function feldbahnTrack(map: MapDefinition): BackdropBox[] {
  if (!germanConcrete(map) || !map.layoutRear) return [];
  const out: BackdropBox[] = [],
    x = railwayX(map),
    half = map.depth / 2 - 18;
  const blocked = (z: number) =>
    map.boxes.some((b) => Math.abs(b.x - x) < b.w / 2 + 1.2 && Math.abs(b.z - z) < b.d / 2 + 0.6) ||
    (map.sectors ?? []).some((f) => Math.hypot(f.x - x, f.z - z) < 7);
  const cuts = [-half * 0.45, half * 0.3];
  const cut = (z: number) => cuts.some((c) => Math.abs(z - c) < 1.6);
  for (let z = -half, i = 0; z <= half; z += germanLineRules.sleeperSpacing, i++) {
    if (blocked(z)) continue;
    const y = groundHeight(x, z, map),
      skew = cut(z) ? (hash(i) - 0.5) * 0.9 : (hash(i) - 0.5) * 0.08;
    out.push({ x: x + (hash(i * 3.1) - 0.5) * 0.06, y: y - 0.03, z, w: 1.15, h: 0.08, d: 0.16, yaw: skew, color: "#3a3127" });
    if (i % 2 || cut(z)) continue;
    // Rails in 1.5 m lengths so they follow the ground.
    const y2 = groundHeight(x, z + 1.5, map),
      lean = Math.atan2(y2 - y, 1.5);
    for (const side of [-1, 1])
      out.push({ x: x + (side * germanLineRules.gauge) / 2, y: y + 0.05, z: z + 0.75, w: 0.05, h: 0.07, d: 1.52, lean, color: "#3d3a36" });
  }
  return out;
}

// Two box wagons coupled south of the village and one on its own north of it.
const wagonSpots = [-34, -32.1, 22];
export function feldbahnWagons(map: MapDefinition): Box[] {
  if (!germanConcrete(map) || !map.layoutRear) return [];
  const x = railwayX(map);
  return wagonSpots.flatMap((z, i) => {
    const y = Math.min(groundHeight(x, z - 0.8, map), groundHeight(x, z + 0.8, map), groundHeight(x, z, map));
    if (map.boxes.some((b) => Math.abs(b.x - x) < b.w / 2 + 1.5 && Math.abs(b.z - z) < b.d / 2 + 1.5)) return [];
    return [
      { id: `feldbahn-wagon-${i}`, kind: "wood" as const, x, z, w: 1.0, d: 1.6, h: 1.05 + groundHeight(x, z, map) - y, baseY: y - 0.02 },
    ];
  });
}

// The wagons' iron underframes and wheels, drawn under the timber bodies.
export function feldbahnWagonDetail(map: MapDefinition): BackdropBox[] {
  return map.boxes
    .filter((b) => b.id?.startsWith("feldbahn-wagon"))
    .flatMap((b) => {
      const y = b.baseY ?? 0,
        wheels: BackdropBox[] = [];
      for (const side of [-1, 1])
        for (const along of [-0.5, 0.5])
          wheels.push({ x: b.x + side * 0.53, y: y + 0.02, z: b.z + along, w: 0.06, h: 0.3, d: 0.3, color: "#2a2826" });
      return [...wheels, { x: b.x, y: y + 0.25, z: b.z, w: 1.04, h: 0.09, d: 1.7, color: steel }];
    });
}

// The British-style sandbags along the parados give way to a pillbox's roof.
export function clearOfMebus(map: MapDefinition) {
  const zones = mebuSites(map).map(({ s, z }) => ({ x: rearWall(s) + s.rear * 1.7, z }));
  return (b: { x: number; z: number }) => !zones.some((m) => Math.abs(b.x - m.x) < 2.3 && Math.abs(b.z - m.z) < 2.2);
}

// Built into the line (`fixed`: pillbox faces, dugout mouths, wagon frames)
// and loose on the ground (`loose`: the railway's sleepers and rails), for
// settling on shelled ground (src/prop-settle.ts).
export function germanLineParts(map: MapDefinition): { fixed: BackdropBox[]; loose: BackdropBox[] } {
  if (!germanConcrete(map)) return { fixed: [], loose: [] };
  return {
    fixed: [
      ...mebuSites(map).flatMap((site, i) => asOneProp(mebuBoxes(map, site), 1000 + i)),
      ...stollenSites(map).flatMap((site, i) => asOneProp(stollenBoxes(map, site), 2000 + i)),
      ...feldbahnWagonDetail(map),
    ],
    loose: feldbahnTrack(map),
  };
}
export function germanLineBoxes(map: MapDefinition): BackdropBox[] {
  const { fixed, loose } = germanLineParts(map);
  return [...fixed, ...loose];
}
