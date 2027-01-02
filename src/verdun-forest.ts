import { dist, groundHeight, hillHeight, playArea, type Box, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import { verdunRelief } from "./verdun-relief";
import { verdunLandmarkClearings } from "./verdun-landmarks";
import { gateGround } from "./maps/verdun/gate";

export interface Woodland {
  belts: (Vec & { radiusX: number; radiusZ: number })[];
  groves?: (Vec & { radiusX: number; radiusZ: number })[];
  tracks: { points: Vec[]; width: number }[];
}

// Broad, asymmetric tree belts and broken central groves leave clear flag
// approaches. This authoring stream never consumes the battle's random seed.
const originalWoodland: Woodland = {
  belts: [
    { x: -24, z: -47, radiusX: 48, radiusZ: 15 },
    { x: 38, z: -42, radiusX: 30, radiusZ: 17 },
    { x: -34, z: 45, radiusX: 39, radiusZ: 16 },
    { x: 27, z: 49, radiusX: 43, radiusZ: 13 },
    { x: -35, z: -6, radiusX: 11, radiusZ: 17 },
    { x: 37, z: 10, radiusX: 10, radiusZ: 16 },
  ],
  groves: [
    { x: -10, z: -7, radiusX: 5.5, radiusZ: 5 },
    { x: 10, z: -6, radiusX: 5.5, radiusZ: 5 },
    { x: -5, z: 13, radiusX: 6, radiusZ: 5 },
    { x: 18, z: 11, radiusX: 5, radiusZ: 6 },
  ],
  tracks: [
    {
      width: 2.3,
      points: [
        { x: -65, z: -25 },
        { x: -45, z: -28 },
        { x: -30, z: -32 },
        { x: -18, z: -31 },
        { x: 0, z: -25 },
        { x: 20, z: -17 },
        { x: 43, z: -21 },
        { x: 64, z: -25 },
      ],
    },
    {
      width: 2.1,
      points: [
        { x: -63, z: 24 },
        { x: -43, z: 28 },
        { x: -21, z: 25 },
        { x: -3, z: 20 },
        { x: 13, z: 23 },
        { x: 25, z: 29 },
        { x: 43, z: 31 },
        { x: 64, z: 25 },
      ],
    },
    {
      width: 1.8,
      points: [
        { x: -18, z: -31 },
        { x: -11, z: -13 },
        { x: -14, z: 8 },
        { x: -21, z: 25 },
      ],
    },
  ],
};

// Insert a central sector while keeping each side's original local distances.
export const verdunFlankX = (x: number) => x + (x < 0 ? -24 : x > 0 ? 24 : 0);
// Woods in the depth added behind each side (verdunRear): the living Souville
// woods fill the whole French rear; Caillette Wood in the German rear stands
// in broken stands, torn by French counter-battery fire.
const rearBelts = [
  { x: -112, z: 0, radiusX: 50, radiusZ: 78 },
  { x: 128, z: 46, radiusX: 26, radiusZ: 16 },
  { x: 130, z: -44, radiusX: 26, radiusZ: 18 },
  { x: 146, z: -2, radiusX: 9, radiusZ: 16 },
];
export const verdunWoodland: Woodland = {
  belts: [...originalWoodland.belts.map((b) => ({ ...b, x: verdunFlankX(b.x) })), ...rearBelts],
  groves: [
    { x: -18, z: -14, radiusX: 12, radiusZ: 7 },
    { x: 18, z: -15, radiusX: 13, radiusZ: 7 },
    { x: -18, z: 14, radiusX: 12, radiusZ: 7 },
    { x: 19, z: 14, radiusX: 13, radiusZ: 7 },
    { x: -12, z: -33, radiusX: 14, radiusZ: 10 },
    { x: 15, z: -34, radiusX: 14, radiusZ: 10 },
    { x: -13, z: 34, radiusX: 14, radiusZ: 10 },
    { x: 15, z: 35, radiusX: 14, radiusZ: 10 },
  ],
  tracks: [
    ...originalWoodland.tracks.map((t) => ({ ...t, points: t.points.map((p) => ({ ...p, x: verdunFlankX(p.x) })) })),
    {
      width: 2.2,
      points: [
        { x: -31, z: -9 },
        { x: -20, z: -9 },
        { x: -10, z: -3 },
        { x: 0, z: 0 },
        { x: 10, z: -3 },
        { x: 20, z: -10 },
        { x: 31, z: -10 },
      ],
    },
    {
      width: 2,
      points: [
        { x: -31, z: 9 },
        { x: -20, z: 9 },
        { x: -10, z: 3 },
        { x: 0, z: 0 },
        { x: 10, z: 3 },
        { x: 20, z: 9 },
        { x: 31, z: 9 },
      ],
    },
    // A way down the floor of each ravine, behind Fleury and the magazine.
    ...[verdunRelief.ravine, verdunRelief.southRavine].map(({ points }) => ({ width: 2.4, points: points.filter((p) => p.x < -33) })),
    // The corduroy roads through each side's rear woods (src/verdun-relief.ts).
    ...verdunRelief.corduroy.map((points) => ({ width: verdunRelief.corduroyWidth + 0.6, points })),
  ],
};

export function woodlandDensity(woodland: Woodland, x: number, z: number): number {
  let density = 0;
  const groves = woodland.groves ?? [];
  for (let i = 0; i < woodland.belts.length + groves.length; i++) {
    const b = i < woodland.belts.length ? woodland.belts[i] : groves[i - woodland.belts.length];
    const r = Math.hypot((x - b.x) / b.radiusX, (z - b.z) / b.radiusZ);
    const u = Math.max(0, Math.min(1, (1.08 - r) / 0.38));
    density = Math.max(density, u * u * (3 - 2 * u));
  }
  return density;
}

function trackDistance(p: Vec, woodland: Woodland): number {
  let nearest = Infinity;
  for (const track of woodland.tracks)
    for (let i = 1; i < track.points.length; i++) {
      const a = track.points[i - 1],
        b = track.points[i];
      const dx = b.x - a.x,
        dz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
      nearest = Math.min(nearest, Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t) - track.width / 2);
    }
  return nearest;
}

// How much of the wood still lives, by distance along the attack (Cody,
// 2026-12-09: "I very much like the forest vibe"). West of the French rear
// trench the Souville woods stand whole; toward the French lines their crowns
// are torn; between the lines four months of shelling has left stakes; the
// German wood behind its own lines is torn but standing.
export const verdunLife = { living: -70, torn: -50, german: 84 };
export type WoodZone = "living" | "torn" | "dead" | "german";
export const woodZone = (x: number): WoodZone =>
  x < verdunLife.living ? "living" : x < verdunLife.torn ? "torn" : x > verdunLife.german ? "german" : "dead";
// Stands and glades rather than an even scatter: a smooth field from about
// 0.1 (a glade) to 1 (a thick stand), fixed by position only.
export const woodClump = (x: number, z: number) => {
  const v = 0.55 + 0.3 * Math.sin(x * 0.083 + 1.3) * Math.sin(z * 0.097 + 0.7) + 0.22 * Math.sin(x * 0.041 - z * 0.052 + 2.1);
  return Math.max(0.1, Math.min(1, v));
};
// Live tree counts for the flanks, the saplings under the living canopy and the brush.
export const verdunForestRules = { trees: 480, saplings: 90, brush: 140 };

const between = (v: number, low: number, high: number) => v > low && v < high;
export function buildVerdunForest(map: MapDefinition): Box[] {
  const parts: Box[] = [];
  // Separate streams retain reproducible flanks and central grove placement.
  const woodland = map.woodland ?? verdunWoodland;
  const flanks = { ...woodland, groves: undefined };
  // Scatter across the play area only: the dead zone beyond the wire stays clear.
  const span = playArea(map).width;
  let seed = 0x7e4d1917;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  // Open ground for each flag site's landmark (src/verdun-landmarks.ts).
  const clearings = map.landmarks ? [...verdunLandmarkClearings(map, map.landmarks), gateGround] : [];
  const place = (b: Box, clearance: number): boolean => {
    if (Object.values(map.spawn).some((s) => dist(s, b) < 15)) return false;
    if (clearings.some((c) => Math.abs(c.x - b.x) < (c.w + b.w) / 2 + 1.2 && Math.abs(c.z - b.z) < (c.d + b.d) / 2 + 1.2)) return false;
    // Every flag site in any mode (landmarks), not only this layout's flags.
    if ((map.landmarks ?? map.sectors).some((s) => dist(s, b) < (s.id === "C" ? 8 : 5))) return false;
    if (map.terrain?.ramps.some((r) => Math.abs(r.x - b.x) < (r.w + b.w) / 2 + 0.9 && Math.abs(r.z - b.z) < (r.d + b.d) / 2 + 0.9))
      return false;
    if (
      map.terrain?.rectangles.some(
        (r) => r.h < map.terrain!.bankHeight && Math.abs(r.x - b.x) < (r.w + b.w) / 2 + 0.8 && Math.abs(r.z - b.z) < (r.d + b.d) / 2 + 0.8,
      )
    )
      return false;
    // The wire belt rows 6 m in front of each front line stay clear of trunks.
    if (
      b.kind !== "brush" &&
      map.terrain?.trenchLines?.some(
        (l) =>
          l.role === "front" &&
          l.sections.some((s) => {
            const wx = s.x - (l.team === "blue" ? -1 : 1) * 6;
            return Math.abs(b.x - wx) < b.w / 2 + 1.6 && Math.abs(b.z - s.z) < s.length / 2 + b.d / 2;
          }),
      )
    )
      return false;
    if (trackDistance(b, woodland) < clearance + Math.max(b.w, b.d) / 2) return false;
    if (
      [...map.boxes, ...parts].some(
        (q) => Math.abs(q.x - b.x) < (q.w + b.w) / 2 + clearance && Math.abs(q.z - b.z) < (q.d + b.d) / 2 + clearance,
      )
    )
      return false;
    const levels: number[] = [];
    // Full footprint plus walking clearance, including the inside of long logs.
    for (let x = b.x - b.w / 2 - 0.75; x <= b.x + b.w / 2 + 0.751; x += 0.4)
      for (let z = b.z - b.d / 2 - 0.75; z <= b.z + b.d / 2 + 0.751; z += 0.4) levels.push(groundHeight(x, z, map) - hillHeight(x, z, map));
    if (Math.min(...levels) < 1.5 || Math.max(...levels) - Math.min(...levels) > 0.65) return false;
    b.baseY = groundHeight(b.x, b.z, map) - 0.025;
    parts.push(b);
    return true;
  };
  let trees = 0;
  for (let attempt = 0; attempt < 12000 && trees < verdunForestRules.trees; attempt++) {
    const x = (random() - 0.5) * (span - 12),
      z = (random() - 0.5) * 116;
    const zone = woodZone(x);
    const density = woodlandDensity(flanks, x, z) * woodClump(x, z) * (zone === "living" ? 1.25 : 1);
    if (random() > density || (Math.abs(x) < 24 && Math.abs(z) < 28)) continue;
    if (parts.some((b) => dist(b, { x, z }) < (zone === "living" ? 2.7 : 3.2) + random() * 0.7)) continue;
    const choice = random();
    // Living: whole beech and pine. Torn and German: thinned crowns and dead
    // trunks among the green. Between the lines: the old mix, stripped below.
    const treeStyle: Box["treeStyle"] =
      zone === "living"
        ? choice < 0.38
          ? "pine"
          : undefined
        : zone === "torn"
          ? choice < 0.25
            ? "pine"
            : choice < 0.5
              ? "sparse"
              : choice < 0.68
                ? undefined
                : choice < 0.9
                  ? "bare"
                  : "snapped"
          : zone === "german"
            ? choice < 0.28
              ? "pine"
              : choice < 0.6
                ? "sparse"
                : choice < 0.86
                  ? "bare"
                  : "snapped"
            : choice < 0.35
              ? "pine"
              : choice < 0.53
                ? "sparse"
                : choice < 0.82
                  ? "bare"
                  : "snapped";
    const diameter = 0.5 + random() * 0.48;
    const h = treeStyle === "snapped" ? 2.8 + random() * 1.9 : 6.2 + random() * 4.2;
    if (place({ id: `verdun-wood-tree-${trees}`, kind: "tree", x, z, w: diameter, d: diameter, h, treeStyle }, 0.5)) trees++;
  }
  // Soldier-height sightlines stay open below the canopy. Low brush adds
  // ground texture, never a hedge that hides an entire flank.
  let brush = 0,
    logs = 0,
    stumps = 0;
  const brushCap = verdunForestRules.brush;
  for (let attempt = 0; attempt < 4000 && (brush < brushCap || logs < 22 || stumps < 12); attempt++) {
    const x = (random() - 0.5) * (span - 16),
      z = (random() - 0.5) * 114;
    // Undergrowth grows thickest under the living canopy.
    if (woodlandDensity(flanks, x, z) < (woodZone(x) === "living" ? 0.3 : 0.45)) continue;
    const kind = attempt % 5 === 0 && logs < 22 ? "log" : attempt % 4 === 0 && stumps < 12 ? "stump" : "brush";
    if (kind === "brush" && brush >= brushCap) continue;
    const alongX = random() < 0.5,
      length = 2.1 + random() * 1.7;
    const b: Box = {
      id: `verdun-wood-${kind}-${kind === "log" ? logs : kind === "stump" ? stumps : brush}`,
      kind,
      x,
      z,
      w: kind === "log" ? (alongX ? length : 0.48) : kind === "stump" ? 0.65 : 0.7 + random() * 0.5,
      d: kind === "log" ? (alongX ? 0.48 : length) : kind === "stump" ? 0.65 : 0.7 + random() * 0.5,
      h: kind === "log" ? 0.48 : kind === "stump" ? 0.45 + random() * 0.35 : 0.18 + random() * 0.27,
    };
    if (place(b, 0.4)) {
      if (kind === "log") logs++;
      else if (kind === "stump") stumps++;
      else brush++;
    }
  }
  // Saplings and young pines under the living canopy of the Souville woods.
  let saplings = 0;
  for (let attempt = 0; attempt < 3000 && saplings < verdunForestRules.saplings; attempt++) {
    const x = (random() - 0.5) * (span - 12),
      z = (random() - 0.5) * 116;
    if (woodZone(x) !== "living" || random() > woodlandDensity(flanks, x, z) * woodClump(x, z)) continue;
    const pine = random() < 0.4,
      w = 0.2 + random() * 0.12;
    if (parts.some((b) => dist(b, { x, z }) < 1.6)) continue;
    if (
      place(
        {
          id: `verdun-wood-sapling-${saplings}`,
          kind: "tree",
          x,
          z,
          w,
          d: w,
          h: 2.6 + random() * 1.8,
          ...(pine ? { treeStyle: "pine" as const } : {}),
        },
        0.4,
      )
    )
      saplings++;
  }
  seed = 0xc37a1917;
  for (const [groveIndex, grove] of (woodland.groves ?? []).entries()) {
    let count = 0;
    for (let attempt = 0; attempt < 900 && count < 17; attempt++) {
      const angle = random() * Math.PI * 2,
        radius = Math.sqrt(random());
      const x = grove.x + Math.cos(angle) * radius * grove.radiusX;
      const z = grove.z + Math.sin(angle) * radius * grove.radiusZ;
      // Three broad breaks cross the field. Trunks can interrupt other lines,
      // giving attackers real cover without forming a continuous tree screen.
      if ([-20, 1, 22].some((lane) => Math.abs(z - lane) < 3.2)) continue;
      if (parts.some((b) => b.kind === "tree" && dist(b, { x, z }) < 2.5)) continue;
      const choice = random();
      const treeStyle: Box["treeStyle"] = choice < 0.45 ? "pine" : choice < 0.6 ? "sparse" : choice < 0.9 ? "bare" : "snapped";
      const diameter = 0.65 + random() * 0.25;
      const h = treeStyle === "snapped" ? 3 + random() * 1.7 : 6 + random() * 2.5;
      if (place({ id: `verdun-wood-central-${groveIndex}-${count}`, kind: "tree", x, z, w: diameter, d: diameter, h, treeStyle }, 0.5))
        count++;
    }
  }
  // June 1916: the ground between the lines has been shelled for four months.
  // (Shares: crowns kept in the middle 60 m and toward each line, and stripped
  // middle trunks broken off half way; see verdunStripping.)
  // Most crowns there are gone, leaving bare trunks; a few more survive toward
  // each side's own line. Trunks keep their place and height, so cover is
  // unchanged, but stripped crowns no longer hide soldiers from bots. The roll
  // hashes the tree's id, so the battle's random stream is untouched.
  const front = Math.min(
    ...(map.terrain?.trenchLines ?? []).filter((l) => l.role === "front").flatMap((l) => l.sections.map((s) => Math.abs(s.x))),
    Infinity,
  );
  for (const b of parts) {
    if (b.kind !== "tree" || b.treeStyle === "bare" || b.treeStyle === "snapped" || Math.abs(b.x) > front - 4) continue;
    let h = 2166136261;
    for (const c of b.id!) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    const roll = (h >>> 0) / 4294967296;
    const middle = Math.abs(b.x) < 30;
    const survive = middle ? verdunStripping.middle : verdunStripping.lines;
    // In the middle a share of the stripped trunks are broken off half way.
    if (middle && roll >= 1 - verdunStripping.snapped) {
      b.treeStyle = "snapped";
      b.h = Math.max(3, b.h * 0.5);
    } else if (roll >= survive) b.treeStyle = "bare";
    else if (b.treeStyle === "pine" && roll > survive / 2) b.treeStyle = "sparse";
  }
  // None in the rows in which a side comes back (src/spawn-front.ts), nor a step from them. They are
  // taken out at the end, so that every other tree stays where it stood.
  const rows = Object.values(map.spawn);
  return parts.filter((b) => !rows.some((s) => between((b.x - s.x) * Math.sign(s.x), -1.5 - b.w / 2, 5 + b.w / 2)));
}
// What four months of shelling leaves of the woods between the front lines.
export const verdunStripping = { middle: 0.12, lines: 0.3, snapped: 0.3 };
