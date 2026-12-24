import { groundHeight, type Box, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import { villageYards } from "./village-outdoors";

// Nimy's brick terraces (Cody picked the Mons revamp, 2026-12-09): rows of
// two-storey houses fronting the cross streets, intact at zero hour and
// shelled to rubble as the match goes on. The kit houses (src/house-kit.ts)
// cost about 210 boxes each; a terrace house here is a shell of four, its
// front, back, one party wall and roof, with the windows and doors drawn on
// the brick (src/architecture-geometry.ts facade). It cannot be entered:
// it is the street wall, and once a front comes down, gutted cover.
export const terraceRules = {
  // Frontage and depth of one house, and the height of its two storeys.
  frontage: 5.4,
  depth: 8,
  height: 6.4,
  // Window bays across each front.
  bays: 2,
  // Most houses on the map, and the shortest run built as a terrace.
  houses: 48,
  minRun: 2,
  longestRun: 6,
  // Keep this clear of every flag and capture-the-flag point, and of the
  // landmark sites (their buildings come with the landmarks).
  siteClearance: 12,
  // Pavement between the street edge and the house fronts.
  pavement: 1.2,
  pitch: 0.62,
};

export interface TerraceHouse {
  id: string;
  row: string;
  x: number;
  z: number;
  front: -1 | 1;
}

type Rect = { x: number; z: number; w: number; d: number };
const movable = (b: Box) => !!b.id?.startsWith("village-outdoor");
const overlaps = (a: Rect, b: Rect, margin = 0) =>
  Math.abs(a.x - b.x) < (a.w + b.w) / 2 + margin && Math.abs(a.z - b.z) < (a.d + b.d) / 2 + margin;
function segmentDistance(p: Vec, a: Vec, b: Vec) {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
}

// Where the houses stand: both sides of each north-south street, in runs
// broken wherever a yard, a road, a flag or anything already built is in the
// way. Deterministic: the same map always gets the same terraces.
export function terracePlan(map: MapDefinition, keepClear: Vec[]): TerraceHouse[] {
  const R = terraceRules,
    bank = map.terrain?.bankHeight ?? 0,
    houses: TerraceHouse[] = [];
  // Loose street furniture gives way to a house (addTerraces clears it).
  const solid = [...map.boxes, ...(map.vegetation ?? [])].filter((b) => (b.baseY ?? 0) + b.h > bank + 0.3 && !movable(b));
  const streets = map.streets ?? [];
  const fits = (r: Rect) => {
    if (solid.some((b) => overlaps(r, b, 1))) return false;
    if (villageYards.some((y) => overlaps(r, y, 0.8))) return false;
    if (keepClear.some((p) => Math.abs(p.x - r.x) < r.w / 2 + R.siteClearance && Math.abs(p.z - r.z) < r.d / 2 + R.siteClearance))
      return false;
    for (const sx of [-1, 0, 1])
      for (const sz of [-1, 0, 1]) {
        const p = { x: r.x + (sx * r.w) / 2, z: r.z + (sz * r.d) / 2 };
        if (Math.abs(groundHeight(p.x, p.z, map) - bank) > 0.3) return false;
        for (const s of streets)
          for (let i = 1; i < s.points.length; i++) if (segmentDistance(p, s.points[i - 1], s.points[i]) < s.width / 2 + 0.6) return false;
      }
    return true;
  };
  const vertical = streets.filter((s) => s.points.length === 2 && s.points[0].x === s.points[1].x);
  for (const [si, s] of vertical.entries())
    for (const side of [-1, 1] as const) {
      const x = s.points[0].x + side * (s.width / 2 + R.pavement + R.depth / 2);
      const z0 = Math.min(s.points[0].z, s.points[1].z),
        z1 = Math.max(s.points[0].z, s.points[1].z);
      let run: TerraceHouse[] = [];
      const close = () => {
        if (run.length >= R.minRun) houses.push(...run);
        run = [];
      };
      for (let z = z0 + R.frontage / 2; z <= z1 - R.frontage / 2; z += R.frontage) {
        if (houses.length + run.length >= R.houses) break;
        const ok = fits({ x, z, w: R.depth, d: R.frontage });
        if (!ok || run.length >= R.longestRun) close();
        if (ok)
          run.push({
            id: `terrace-${si}-${side < 0 ? "w" : "e"}-${Math.round(z)}`,
            row: `terrace-${si}-${side < 0 ? "w" : "e"}`,
            x,
            z,
            front: -side as -1 | 1,
          });
      }
      close();
    }
  return houses.slice(0, R.houses);
}

// The boxes of each house: brick front and back (the street front carries the
// windows and the door), a party wall to the north of each house plus the
// row's last gable, and two pitched slate slopes meeting at the ridge.
export function addTerraces(map: MapDefinition, keepClear: Vec[]) {
  const R = terraceRules,
    bank = map.terrain?.bankHeight ?? 0,
    plan = terracePlan(map, keepClear);
  const style = (i: number) => (i % 3 === 2 ? "hainaut-brick-dark" : "hainaut-brick");
  const footprints = plan.map((h) => ({ x: h.x, z: h.z, w: R.depth, d: R.frontage }));
  for (let i = map.boxes.length - 1; i >= 0; i--)
    if (movable(map.boxes[i]) && footprints.some((f) => overlaps(f, map.boxes[i], 0.6))) map.boxes.splice(i, 1);
  plan.forEach((h, i) => {
    const t = 0.4,
      id = h.id,
      arch = { building: id, level: 0, style: style(i) };
    const wall = (
      part: string,
      x: number,
      z: number,
      w: number,
      d: number,
      extra: Partial<NonNullable<Box["architecture"]>> = {},
    ): Box => ({
      id: `${id}-${part}`,
      x,
      z,
      w,
      d,
      h: R.height,
      baseY: bank,
      kind: "masonry",
      maxHp: 220,
      architecture: { ...arch, part: "wall", ...extra },
    });
    // Fronts face the street (east or west); facades are along z.
    for (const side of [-1, 1] as const) {
      const street = side === h.front;
      map.boxes.push(
        wall(street ? "front" : "back", h.x + side * (R.depth / 2 - t / 2), h.z, t, R.frontage, {
          exterior: side,
          wallRow: 0,
          facade: { stories: 2, bays: R.bays, door: street ? i % R.bays : undefined, back: !street },
        }),
      );
    }
    const next = plan[i + 1],
      last = !next || next.row !== h.row || Math.abs(next.z - h.z - R.frontage) > 0.01;
    const first = i === 0 || plan[i - 1].row !== h.row || Math.abs(h.z - plan[i - 1].z - R.frontage) > 0.01;
    // Party walls between neighbours; end gables close the row.
    for (const end of [-1, 1] as const) {
      if (end === -1 && !first) continue;
      map.boxes.push(
        wall(
          end === 1 ? "party" : "gable",
          h.x,
          h.z + end * (R.frontage / 2 - t / 2),
          R.depth - 2 * t,
          t,
          (end === -1 && first) || (end === 1 && last) ? { exterior: end } : {},
        ),
      );
    }
    // Roof: two slopes, each half the depth, pitched up to the ridge.
    const half = R.depth / 2,
      slope = Math.tan(R.pitch) * half;
    // The row's end walls rise to the ridge in two sloping halves.
    for (const end of [-1, 1] as const) {
      if ((end === -1 && !first) || (end === 1 && !last)) continue;
      for (const side of [-1, 1] as const)
        map.boxes.push({
          id: `${id}-gable-${end < 0 ? "s" : "n"}-${side < 0 ? "w" : "e"}`,
          x: h.x + (side * half) / 2,
          z: h.z + end * (R.frontage / 2 - t / 2),
          w: half,
          d: t,
          h: slope + 0.2,
          baseY: bank + R.height,
          kind: "masonry",
          maxHp: 160,
          supports: [`${id}-${end === 1 ? "party" : "gable"}`],
          architecture: { ...arch, part: "wall", level: 1, exterior: end, gableSlope: -side * Math.tan(R.pitch) },
        });
    }
    for (const side of [-1, 1] as const) {
      const pitch = -side * R.pitch;
      map.boxes.push({
        id: `${id}-roof-${side < 0 ? "w" : "e"}`,
        x: h.x + (side * half) / 2,
        z: h.z,
        w: half / Math.cos(R.pitch) + 0.3,
        d: R.frontage + 0.04,
        h: 0.25,
        baseY: bank + R.height + slope / 2 - 0.05,
        kind: "wood",
        maxHp: 60,
        supports: [`${id}-front`, `${id}-back`],
        architecture: { ...arch, part: "roof", level: 1, roofPitch: pitch, eave: side, ...(side === 1 ? { ridge: -half / 2 + 0.09 } : {}) },
      });
    }
    // A chimney stack on each party wall.
    if (i % 2 === 0)
      map.boxes.push({
        id: `${id}-chimney`,
        x: h.x,
        z: h.z + R.frontage / 2 - 0.2,
        w: 0.9,
        d: 0.6,
        h: slope + 1.3,
        baseY: bank + R.height,
        kind: "masonry",
        maxHp: 120,
        supports: [`${id}-party`],
        architecture: { ...arch, part: "detail", level: 1 },
      });
  });
  return plan;
}
