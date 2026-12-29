import type { Box, CommunicationRoute, Ramp, TerrainRect, TrenchLine } from "./map";
import type { Vec } from "./engine/vec";
import type { Flood } from "./standing-water";
import { floodBanks } from "./standing-water";
import { bendPoint, bentFronts, line } from "./ypres-bend-point";

// What the bent Ypres (src/ypres-bend-point.ts) has of its own: its front
// trenches, the galleries and saps dug under no man's land, and the flood laid
// between them. src/ypres-map.ts is the battle fought on it; Lights Out keeps the straight front.

/** Metres of open ground between a point and the nearer front line, less the parapet's own. */
function insideFronts(x: number, z: number) {
  const { west, east } = bentFronts(z);
  return Math.min(x - west, east - x) - 6;
}
/** A flood laid on the straight field, on the bent one: the banks are eased, so they are taken closer together. */
function bendFlood(flood: Flood): Flood {
  const banks: Flood["banks"] = [],
    last = flood.banks.at(-1)!.z;
  for (let z = flood.banks[0].z; z <= last; z += 6) {
    const { west, east } = floodBanks(flood, z);
    banks.push({ z, west: bendPoint({ x: west, z }).x, east: bendPoint({ x: east, z }).x });
  }
  // Each track's ends stand a metre in from where they fall, or one would start in the trench's edge.
  const ends = (p: Vec, i: number, all: Vec[]) => (i && i < all.length - 1 ? p : { x: p.x - Math.sign(p.x), z: p.z });
  return { ...flood, banks, tracks: flood.tracks.map((t) => t.map(bendPoint).map(ends)) };
}

// The front trenches, drawn for the bend: short bays stepping out along each
// flank of a nose, so a man in one can't be raked down its length.
const british: TrenchLine["sections"] = [
  { x: -53, z: -63, length: 24 },
  { x: -45, z: -39, length: 24, stepZ: -43 },
  { x: -51, z: -23, length: 8 },
  // The firing step stands clear of the gallery.
  { x: -45, z: -2, length: 34, stepZ: 8 },
  { x: -37, z: 19, length: 8 },
  { x: -27, z: 27, length: 8 },
  { x: -20, z: 39, length: 16 },
  { x: -28, z: 51, length: 8 },
  { x: -38, z: 59, length: 8 },
  { x: -47, z: 69, length: 12 },
];
const german: TrenchLine["sections"] = [
  { x: 47, z: -69, length: 12 },
  { x: 38, z: -59, length: 8 },
  { x: 28, z: -51, length: 8 },
  { x: 20, z: -39, length: 16 },
  { x: 27, z: -27, length: 8 },
  { x: 37, z: -19, length: 8 },
  { x: 45, z: 1, length: 32, stepZ: -9 },
  { x: 53, z: 25, length: 16 },
  { x: 47, z: 41, length: 16 },
  { x: 51, z: 61, length: 24 },
];

// The ways across no man's land under cover, one set a side and alike turned
// about the centre. From the front trench at the hinge a roofed gallery runs
// out to the head of a sap 29 m short of the mine, and a second to the flood's
// edge by the duckboards that lead to the enemy's nose. The sap goes back along the
// front to the side's own nose, so the two ends of the bend are joined
// by a trench that looks onto the crater. A man in it stands with his head
// over the edge.
export const sapRules = { x: 29, from: 1, to: 20, floor: 0.9, sallies: [7, 16] };
const galleries = [
  { z: -3, mouth: 27, sap: true },
  { z: -34, mouth: 28, sap: false },
];
export interface DugWays {
  floors: (Vec & { w: number; d: number })[];
  platforms: TerrainRect[];
  ramps: Ramp[];
  routes: CommunicationRoute[];
  /** The roofed lengths, along x. */
  roofed: { from: number; to: number; z: number }[];
}
export function dugWays(bankHeight: number): DugWays {
  const out: DugWays = { floors: [], platforms: [], ramps: [], routes: [], roofed: [] };
  for (const team of ["blue", "red"] as const) {
    // The British set; the German one is it turned about the centre.
    const s = team === "blue" ? 1 : -1;
    const at = (x: number, z: number): Vec => ({ x: x * s, z: z * s });
    const S = sapRules;
    for (const g of galleries) {
      const end = g.sap ? -S.x : -g.mouth,
        start = -line;
      out.floors.push({ ...at((start + end - 1) / 2, g.z), w: end + 1 - start, d: 2 });
      out.routes.push({ team, entrance: at(start, g.z), points: [at(start, g.z), at(end, g.z)] });
      out.roofed.push({ from: (start + 3.4) * s, to: (g.sap ? -S.x - 1.6 : -g.mouth - 1) * s, z: g.z * s });
      const foot = g.sap ? -S.x + 1 : -g.mouth;
      out.ramps.push({ ...at(foot + 2, g.z), w: 4, d: 2, low: 0, high: bankHeight, direction: s as 1 | -1 });
    }
    out.floors.push({ ...at(-S.x, -2.5), w: 2, d: 3 }, { ...at(-S.x, 23), w: 2, d: 2 });
    out.platforms.push({ ...at(-S.x, (S.from + S.to) / 2), w: 2, d: S.to - S.from, h: S.floor });
    const slope = (z0: number, z1: number, direction: number) =>
      out.ramps.push({
        ...at(-S.x, (z0 + z1) / 2),
        w: 2,
        d: z1 - z0,
        low: 0,
        high: S.floor,
        axis: "z",
        direction: (direction * s) as 1 | -1,
      });
    slope(-1, S.from, 1);
    slope(S.to, 22, -1);
    for (const z of S.sallies) out.ramps.push({ ...at(-S.x + 2.5, z), w: 3, d: 2, low: S.floor, high: bankHeight, direction: s as 1 | -1 });
    out.routes.push({ team, entrance: at(-S.x, -3), points: [at(-S.x, -3), at(-S.x, 23), at(-32, 23)] });
  }
  return out;
}
/** What the crater field and the wire keep clear of: the galleries' roofs and the saps. */
const nearWays = (ways: DugWays, x: number, z: number, margin: number) =>
  [...ways.floors, ...ways.platforms, ...ways.ramps].some(
    (r) => Math.abs(x - r.x) < r.w / 2 + margin && Math.abs(z - r.z) < r.d / 2 + margin,
  );

// The galleries' roofs, as at Lone Pine (src/gallipoli-map.ts): logs earthed
// over, flush with the field, each length on a post either side. Shell the
// posts and the length comes down.
function galleryRoofs(ways: DugWays, bankHeight: number): Box[] {
  const boxes: Box[] = [];
  for (const [t, { from, to, z }] of ways.roofed.entries()) {
    const run = Math.abs(to - from),
      s = Math.sign(to - from),
      // Short lengths, so that each is drawn as logs side by side.
      lengths = Math.ceil(run / 1.7),
      w = run / lengths;
    for (let i = 0; i < lengths; i++) {
      const x = from + s * (i + 0.5) * w,
        id = `gallery-${t}-roof-${i}`;
      const posts = [-1, 1].map((side): Box => {
        return {
          id: `${id}-post-${side < 0 ? "n" : "s"}`,
          kind: "log",
          landmark: "gallery",
          x,
          z: z + side * 0.92,
          w: 0.18,
          d: 0.18,
          h: bankHeight - 0.22,
          baseY: -0.03,
        };
      });
      boxes.push(...posts, {
        id,
        kind: "log",
        landmark: "gallery",
        x,
        z,
        w,
        d: 2.9,
        h: 0.25,
        baseY: bankHeight - 0.25,
        supports: posts.map((b) => b.id!),
      });
    }
  }
  return boxes;
}

/** Everything src/trench-map.ts lays out differently on the bent front. */
export const ypresBend = {
  point: bendPoint,
  insideFronts,
  flood: bendFlood,
  dugWays,
  nearWays,
  galleryRoofs,
  fronts: { blue: british, red: german },
  // The two front-trench flags on the noses, in the trench.
  flags: { B: { x: -20, z: 41 }, C: { x: 20, z: -39 } } as Record<string, Vec>,
  // Where the communication trenches leave the front, and the gaps in the wire.
  saps: { blue: [-43, -1, 41], red: [-39, -1, 41] },
  gaps: { blue: [-43, 41, -1], red: [-39, 41, 1] },
  // A way up out of Potsdam's communication trench to the back of its pillbox.
  ramps: (bankHeight: number): Ramp[] => [{ x: 38, z: -38, w: 5, d: 3, low: 0, high: bankHeight, direction: -1 }],
  plots: [{ x: 32, z: -38, w: 12, d: 12 }],
};
export type YpresBend = typeof ypresBend;
