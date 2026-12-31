import { asOneProp } from "./prop-settle";
import type { BeyondPiece } from "./beyond-models";
import type { BackdropBox } from "./backdrop";
import { groundHeight, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import { dressed } from "./map-traits";

// Gallipoli out of graybox (polish E5 PR 1): holly-oak scrub in a few
// shapes, dugouts terraced into the gully sides with blanket doors, sandbag
// terrace walls, the dumps of ammunition boxes and tins behind each line, and
// the paths trodden up Monash Valley. Presentation only: nothing here
// collides or changes what the simulation reads.

const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 4.1414) * 43758.5453;
  return s - Math.floor(s);
};
export const gallipoliDressed = (map: MapDefinition) => dressed(map, "gallipoli-scrub");
// Linear multiplier for the soil on steep cut faces (src/environment-surface.ts):
// lifts the brown earth toward the pale ochre clay of the Anzac gullies.
export const gallipoliCutTint: [number, number, number] = [1.32, 1.22, 1.0];

// Kermes (holly) oak: dense, dark, prickly bushes knee to chest high, the
// scrub that covered the Anzac gullies (its shapes: "scrub", src/foliage.ts).
export const hollyOakTints = { dark: "#46532f", mid: "#566238", dry: "#7a7348" } as const;

// ---------------------------------------------------------------------------
// Monash Valley runs north to south behind Plugge's Plateau
// (src/gallipoli-terrain.ts); its centre line wanders with z.
export const monashCentre = (z: number) => -21 + 2.5 * Math.sin(z * 0.06);

// Paths trodden by the traffic up from the beach: up Shrapnel Gully into
// Monash Valley and along its floor, and up the two lanes toward the ridge.
// Worn into the ground texture (src/ground-surface.ts).
export function gallipoliPaths(): Vec[][] {
  const valley: Vec[] = [];
  for (let z = -30; z <= 30; z += 5) valley.push({ x: monashCentre(z) + Math.sin(z * 0.4) * 0.8, z });
  return [
    valley,
    // Shrapnel Gully, from the cove into the valley's south end.
    [
      { x: -74, z: 20 },
      { x: -60, z: 19 },
      { x: -46, z: 20 },
      { x: -34, z: 22 },
      { x: valley[valley.length - 1].x, z: 26 },
    ],
    // Up the north lane from North Beach.
    [
      { x: -76, z: -12 },
      { x: -64, z: -18 },
      { x: -52, z: -30 },
      { x: -38, z: -34 },
      { x: monashCentre(-30), z: -30 },
    ],
    // Out of the valley's head toward the Nek and Lone Pine.
    [
      { x: monashCentre(-30), z: -30 },
      { x: -12, z: -36 },
      { x: -2, z: -40 },
    ],
    [
      { x: monashCentre(30), z: 30 },
      { x: -10, z: 36 },
      { x: 0, z: 40 },
    ],
  ];
}

// Dugouts cut into the valley's sides: a terrace of spoil, a sandbag wall
// along its edge, a timber frame and a blanket hung as the door. Facing
// across the valley.
export type Dugout = { x: number; z: number; floor: number; facing: 1 | -1 };
export function gallipoliDugouts(map: MapDefinition): Dugout[] {
  if (!gallipoliDressed(map)) return [];
  const out: Dugout[] = [];
  for (const z of [-26, -19, -11, -3, 5, 12, 20, 27])
    for (const facing of [1, -1] as const) {
      // The west wall faces east (+1); the east wall west (-1).
      const c = monashCentre(z),
        floor = groundHeight(c, z, map);
      if (hash(z * 3.1 + facing) < 0.25) continue; // not every spot
      const at = (off: number) => groundHeight(c - facing * off, z, map);
      // The back of a bench cut in the hillside (the terraces under Quinn's
      // Post), where there is one: level in front and rising behind.
      let off = 3;
      while (off < 12 && !(at(off) - floor > 1.4 && at(off) - at(off - 1.4) < 0.3 && at(off + 1.2) - at(off) > 0.9)) off += 0.25;
      // Else cut into the slope itself, the terrace at this height.
      if (off >= 12) for (off = 3; off < 12 && at(off) - floor < 1.4; ) off += 0.25;
      if (off < 12) out.push({ x: c - facing * off, z, floor: at(off) - 0.15, facing });
    }
  return out;
}
export function dugoutParts(g: Dugout): BackdropBox[] {
  const f = g.facing,
    out: BackdropBox[] = [],
    k = Math.round(g.x * 13 + g.z * 7);
  const bag = ["#9a8a66", "#8c7c5a", "#a39370"];
  // Spoil terrace thrown out in front, mostly buried in the slope.
  out.push({ x: g.x + f * 0.82, y: g.floor - 1.58, z: g.z, w: 1.66, h: 1.6, d: 2.76, color: "#86704f" });
  // Held up by whatever came off the lighters: planks and flattened tins behind stakes.
  for (let i = 0; i < 7; i++) {
    const y = g.floor - 1.56 + i * 0.226,
      tint = (n: number) => ["#7b6444", "#6a563b", "#8a7352", "#75706a", "#5f4e37"][Math.floor(hash(k + i * 3.7 + n) * 5)];
    out.push({
      x: g.x + f * 1.67,
      y,
      z: g.z + (hash(k + i) - 0.5) * 0.12,
      w: 0.045,
      h: 0.2 + hash(k + i * 5) * 0.02,
      d: 2.86,
      lean: (hash(k + i * 2) - 0.5) * 0.08,
      color: tint(0),
    });
    for (const s of [-1, 1])
      out.push({ x: g.x + f * (0.82 + hash(k + i + s) * 0.06), y, z: g.z + s * 1.4, w: 1.66, h: 0.2, d: 0.045, color: tint(s) });
  }
  for (const z of [-1.2, -0.35, 0.45, 1.25])
    out.push({ x: g.x + f * 1.73, y: g.floor - 1.62, z: g.z + z, w: 0.09, h: 1.72 + hash(k + z) * 0.14, d: 0.09, color: "#54432f" });
  // Sandbag cheek walls running back into the slope either side of the door,
  // stepping down as the ground rises, so the dugout sits in the hillside.
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const courses = 6 - i;
      for (let c = 0; c < courses; c++)
        out.push({
          x: g.x - f * (0.15 + i * 0.5 + (c % 2) * 0.12),
          y: g.floor - 0.05 + c * 0.245,
          z: g.z + s * (0.82 + (hash(k + c * 5 + i) - 0.5) * 0.05),
          w: 0.56,
          h: 0.29,
          d: 0.38,
          yaw: (hash(k + s * 9 + i + c * 3) - 0.5) * 0.2,
          shape: "bag",
          color: bag[(i + c + (s > 0 ? 1 : 0)) % 3],
        });
    }
  // Sandbag wall along the terrace edge, two courses, one gap.
  for (let i = 0; i < 5; i++) {
    if (i === 2) continue;
    for (const c of [0, 1])
      out.push({
        x: g.x + f * 1.6,
        y: g.floor + c * 0.19,
        z: g.z + (i - 2) * 0.56 + c * 0.12,
        w: 0.36,
        h: 0.24,
        d: 0.58,
        yaw: (hash(k + i + c * 7) - 0.5) * 0.2,
        shape: "bag",
        color: bag[(i + c) % 3],
      });
  }
  // The doorway: dark mouth, posts, lintel and the blanket.
  out.push({ x: g.x - f * 0.05, y: g.floor, z: g.z, w: 0.1, h: 1.45, d: 1.1, color: "#1d1a15" });
  for (const s of [-1, 1]) out.push({ x: g.x + f * 0.05, y: g.floor, z: g.z + s * 0.6, w: 0.12, h: 1.55, d: 0.12, color: "#5d4b36" });
  out.push({ x: g.x + f * 0.05, y: g.floor + 1.5, z: g.z, w: 0.16, h: 0.14, d: 1.45, color: "#5d4b36" });
  out.push({
    x: g.x + f * 0.1,
    y: g.floor + 0.15,
    z: g.z + (hash(k) - 0.5) * 0.1,
    w: 0.03,
    h: 1.32,
    d: 0.95,
    color: hash(k * 2) < 0.5 ? "#6b5e4a" : "#5a5550",
  });
  // A roof of iron sheet or groundsheet from the lintel back to the slope,
  // earthed over and weighted with bags.
  out.push({
    x: g.x - f * 0.75,
    y: g.floor + 1.5,
    z: g.z,
    w: 2.0,
    h: 0.05,
    d: 2.0,
    lean: -f * 0.1,
    color: hash(k * 3) < 0.5 ? "#6d6a5f" : "#4e5340",
  });
  out.push({ x: g.x - f * 1.0, y: g.floor + 1.52, z: g.z, w: 1.3, h: 0.12, d: 1.8, lean: -f * 0.1, color: "#8f7a57" });
  out.push({ x: g.x - f * 0.2, y: g.floor + 1.55, z: g.z - 0.5, w: 0.34, h: 0.2, d: 0.52, shape: "bag", color: bag[0] });
  out.push({ x: g.x - f * 0.3, y: g.floor + 1.55, z: g.z + 0.55, w: 0.34, h: 0.2, d: 0.52, shape: "bag", color: bag[2] });
  return out;
}

// Dumps behind each side's lines: ammunition boxes stacked by the beach and
// in the valley, biscuit tins, and heaps of empty jam and bully-beef tins. The
// Ottoman dump sits on the reverse slope behind their rear line.
export type Dump = { x: number; z: number; team: "blue" | "red" };
export const gallipoliDumps: Dump[] = [
  { x: -80, z: -36, team: "blue" },
  { x: -80, z: 22, team: "blue" },
  { x: -79, z: 52, team: "blue" },
  { x: -18, z: -16, team: "blue" },
  { x: -22, z: 14, team: "blue" },
  { x: 88, z: -24, team: "red" },
  { x: 90, z: 22, team: "red" },
  { x: 98, z: -14, team: "red" },
];
export function dumpParts(map: MapDefinition, d: Dump): BackdropBox[] {
  const out: BackdropBox[] = [],
    k = Math.round(d.x * 31 + d.z * 17);
  const y = (dx: number, dz: number) => groundHeight(d.x + dx, d.z + dz, map) - 0.02;
  const box = d.team === "blue" ? ["#5a5a44", "#6a6448"] : ["#5b5040", "#6b5d45"];
  // Ammunition boxes, a low stack of two layers.
  for (let i = 0; i < 6; i++) {
    const dx = (i % 3) * 0.5 - 0.5,
      dz = Math.floor(i / 3) * 0.32 - 0.16;
    out.push({ x: d.x + dx, y: y(dx, dz), z: d.z + dz, w: 0.46, h: 0.22, d: 0.28, yaw: (hash(k + i) - 0.5) * 0.12, color: box[i % 2] });
  }
  for (let i = 0; i < 3; i++)
    out.push({
      x: d.x + (i - 1) * 0.5,
      y: y((i - 1) * 0.5, 0) + 0.22,
      z: d.z,
      w: 0.46,
      h: 0.22,
      d: 0.28,
      yaw: (hash(k + 10 + i) - 0.5) * 0.2,
      color: box[(i + 1) % 2],
    });
  // Biscuit tins (square, bright) and a heap of empties beside the stack.
  for (let i = 0; i < 3; i++)
    out.push({
      x: d.x + 1.2,
      y: y(1.2, (i - 1) * 0.3),
      z: d.z + (i - 1) * 0.3,
      w: 0.26,
      h: 0.3,
      d: 0.26,
      yaw: hash(k + 20 + i),
      color: "#8e8a7c",
    });
  for (let i = 0; i < 14; i++) {
    const a = hash(k + 30 + i) * Math.PI * 2,
      r = Math.sqrt(hash(k + 50 + i)) * 0.7,
      dx = -1.3 + Math.cos(a) * r,
      dz = Math.sin(a) * r;
    out.push({
      x: d.x + dx,
      y: y(dx, dz) + (r < 0.3 ? 0.08 : 0),
      z: d.z + dz,
      w: 0.08,
      h: 0.1,
      d: 0.08,
      yaw: hash(k + 70 + i) * 3,
      lean: hash(k + 90 + i) < 0.5 ? 1.5 : 0,
      color: i % 3 ? "#7c7466" : "#9a6b3a",
    });
  }
  return out;
}

// Where the landmark pieces stand, as offsets from their flags. The map puts
// the cover (posts, tower, trees) here; the dressing below adds the rest.
export const landmarkSpots = {
  // A, Table Top: brush-roofed shelters and a line of bell tents behind the outpost.
  shelters: [
    [11, -10],
    [11, 10],
    [-2, -12],
  ],
  tents: [
    [-7, -17],
    [-2.5, -17.5],
    [2, -17],
    [6.5, -16.5],
  ],
  // B, Owen's Gully: the sniper hides on the spurs, the spring and its dead tree.
  snipers: [
    [-6, -13],
    [-4, 14],
  ],
  spring: [-9, 2],
  snag: [-12, 6],
  // C, Quinn's Post: the sandbag tower behind the ANZAC line.
  quinnsTower: [-19, 1],
  // D, Lone Pine: the pine and its felled companions.
  lonePine: [-10, 5],
  stumps: [
    [-6, -6],
    [-12, -2],
    [-4, 10],
    [-14, 8],
    [8, -14],
    [6, 18],
  ],
  // E, The Nek: stepped Ottoman sandbag nests on the front lip, either side of the flag.
  nekNests: [
    [-5, -14],
    [-5, 15],
  ],
  // F, Baby 700: the machine-gun redoubt north of the trench.
  redoubt: [5, -17],
  // G, Chunuk Bair: the summit cairn and signal staff; The Farm on the shelf below.
  cairn: [10, -8],
  farm: [10, 17],
  // H, Scrubby Knoll: Kemal's headquarters tent, the observation post, and
  // the telephone line running back east toward the reserves.
  hqTent: [12, -10],
  lookout: [10, 8],
} as const;
type Flag = { id: string; x: number; z: number };
const at = (sectors: Flag[], id: string, [dx, dz]: readonly [number, number] | readonly number[]) => {
  const f = sectors.find((s) => s.id === id)!;
  return { x: f.x + dx, z: f.z + dz };
};
export function gallipoliLandmarkClearings(sectors: Flag[]) {
  const s = landmarkSpots;
  return [
    ...s.shelters.map((p) => ({ ...at(sectors, "A", p), r: 2.6 })),
    ...s.tents.map((p) => ({ ...at(sectors, "A", p), r: 2.4 })),
    { ...at(sectors, "B", s.spring), r: 3 },
    { ...at(sectors, "B", s.snag), r: 2 },
    { ...at(sectors, "C", s.quinnsTower), r: 2.6 },
    { ...at(sectors, "D", s.lonePine), r: 2.5 },
    ...s.nekNests.map((p) => ({ ...at(sectors, "E", p), r: 2.6 })),
    { ...at(sectors, "F", s.redoubt), r: 3.6 },
    { ...at(sectors, "G", s.cairn), r: 2.4 },
    { ...at(sectors, "G", s.farm), r: 6.5 },
    { ...at(sectors, "H", s.hqTent), r: 4 },
    { ...at(sectors, "H", s.lookout), r: 2.6 },
  ];
}

export function landmarkDressing(map: MapDefinition, rock: boolean): BackdropBox[] {
  const out: BackdropBox[] = [],
    s = landmarkSpots,
    flags = map.sectors;
  const y = (x: number, z: number) => groundHeight(x, z, map) - 0.03;
  // A: the shelters' roofs of cut holly-oak over a pole frame, and the tents,
  // weathered canvas on a pole, guy pegs and a door flap.
  for (const [i, p] of s.shelters.entries()) {
    const { x, z } = at(flags, "A", p),
      top = y(x, z) + 1.7,
      k = i * 7 + 3;
    for (const dz of [-1.1, 1.1]) out.push({ x, y: top - 0.02, z: z + dz, w: 2.9, h: 0.1, d: 0.1, color: "#5a4a36" });
    for (let j = 0; j < 5; j++)
      out.push({
        x: x + (j - 2) * 0.62,
        y: top + 0.04,
        z: z + (hash(k + j) - 0.5) * 0.3,
        w: 0.95,
        h: 0.32,
        d: 3.0,
        yaw: (hash(k + j * 3) - 0.5) * 0.3,
        shape: "crown",
        color: j % 2 ? hollyOakTints.dry : hollyOakTints.mid,
      });
    // A ration box and a blanket roll in the shade.
    out.push({ x: x - 0.5, y: y(x - 0.5, z), z: z + 0.3, w: 0.5, h: 0.3, d: 0.32, yaw: 0.2, color: "#6a6448" });
    out.push({ x: x + 0.6, y: y(x + 0.6, z), z: z - 0.4, w: 0.9, h: 0.22, d: 0.25, yaw: -0.3, color: "#6b5e4a" });
  }
  for (const [i, p] of s.tents.entries()) {
    const { x, z } = at(flags, "A", p),
      foot = y(x, z),
      k = i * 11 + 5;
    out.push({ x, y: foot - 0.05, z, w: 3.3, h: 0.5, d: 3.3, yaw: hash(k) * 0.4, color: i % 2 ? "#9a8f72" : "#a49a7b" });
    out.push({
      x,
      y: foot + 0.4,
      z,
      w: 3.4,
      h: 2.4,
      d: 3.4,
      yaw: hash(k) * 0.4 + Math.PI / 4,
      shape: "spire",
      color: i % 2 ? "#a69c7e" : "#b0a686",
    });
    out.push({ x, y: foot + 2.6, z, w: 0.06, h: 0.35, d: 0.06, color: "#5a4a36" });
    out.push({ x: x - 1.45, y: foot + 0.02, z: z + 0.1, w: 0.04, h: 1.0, d: 0.75, lean: 0.35, color: "#a39778" });
  }
  // B: steel loophole plates on the sniper hides, and the spring: a pool in
  // a ring of stones, kerosene-tin water cans set out to fill.
  for (const p of s.snipers) {
    const { x, z } = at(flags, "B", p),
      north = p[1] < 0 ? 1 : -1;
    for (const dz of [-0.6, 0.6]) {
      const px = x - 1.25,
        pz = z + dz;
      out.push({ x: px, y: y(px, pz) + 0.72, z: pz, w: 0.06, h: 0.5, d: 0.62, color: "#3d3f3c" });
      out.push({ x: px - 0.035, y: y(px, pz) + 0.88, z: pz, w: 0.02, h: 0.12, d: 0.08, color: "#121210" });
    }
    out.push({
      x: x - 1.6,
      y: y(x - 1.6, z + north * 1.1) + 0.8,
      z: z + north * 1.1,
      w: 0.04,
      h: 0.55,
      d: 0.04,
      lean: 0.3,
      color: "#4a4a44",
    });
  }
  {
    const { x, z } = at(flags, "B", s.spring),
      foot = y(x, z);
    out.push({ x, y: foot + 0.01, z, w: 2.2, h: 0.04, d: 1.6, yaw: 0.3, color: "#3e4a4c" });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2,
        sx = x + Math.cos(a) * 1.3,
        sz = z + Math.sin(a) * 1.0;
      out.push({
        x: sx,
        y: y(sx, sz) - 0.05,
        z: sz,
        w: 0.36,
        h: 0.22 + hash(i + 40) * 0.12,
        d: 0.3,
        yaw: a,
        color: i % 3 ? "#8d8573" : "#a29a86",
      });
    }
    for (let i = 0; i < 6; i++) {
      const cx = x + 1.9 + (i % 3) * 0.3,
        cz = z - 0.5 + Math.floor(i / 3) * 0.32;
      out.push({ x: cx, y: y(cx, cz), z: cz, w: 0.24, h: 0.35, d: 0.24, yaw: hash(i + 60) * 0.3, color: i % 2 ? "#7f8076" : "#8c8b7c" });
    }
  }
  // C: wire-netting bomb screens on poles along the front lip of Quinn's
  // ANZAC trench, leaning out to catch the bombs, and a loophole plate in the tower.
  {
    const c = at(flags, "C", [0, 0]);
    const line = map.terrain?.trenchLines?.find(
      (l) => l.team === "blue" && l.sections.some((q) => Math.abs(q.z - c.z) < 12 && q.x > c.x - 20 && q.x < c.x - 10),
    );
    if (line) {
      const half = line.floor?.half ?? 1,
        offset = line.floor?.offset ?? 0;
      for (const q of line.sections)
        for (let z = q.z - q.length / 2 + 1.2; z <= q.z + q.length / 2 - 1.2; z += 2.4) {
          const lip = q.x + offset + half + 0.25,
            base = groundHeight(lip + 0.5, z, map) - 0.1;
          for (const dz of [-1.1, 1.1]) out.push({ x: lip, y: base, z: z + dz, w: 0.08, h: 2.1, d: 0.08, lean: -0.35, color: "#5d4b36" });
          for (let r = 0; r < 6; r++) {
            const t = 0.35 + r * 0.33;
            out.push({ x: lip + Math.sin(0.35) * t, y: base + Math.cos(0.35) * t, z, w: 0.015, h: 0.015, d: 2.2, color: "#2f302c" });
          }
          for (let r = 0; r < 8; r++)
            out.push({
              x: lip + Math.sin(0.35) * 0.35,
              y: base + 0.33,
              z: z - 0.95 + r * 0.27,
              w: 0.015,
              h: 1.7,
              d: 0.015,
              lean: -0.35,
              color: "#2f302c",
            });
        }
    }
    // The tower's bags, course on course and staggered, over the cover box.
    const t = at(flags, "C", s.quinnsTower),
      foot = y(t.x, t.z),
      bag = ["#9a8a66", "#8c7c5a", "#a39370"];
    for (let c = 0; c < 10; c++)
      for (const [nx, nz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        for (let j = 0; j < 4; j++) {
          const along = -0.75 + j * 0.5 + (c % 2 ? 0.25 : 0);
          if (along > 0.8) continue;
          out.push({
            x: t.x + nx * 1.03 + nz * along,
            y: foot + c * 0.26,
            z: t.z + nz * 1.03 + nx * along,
            w: nx ? 0.24 : 0.54,
            h: 0.3,
            d: nx ? 0.54 : 0.24,
            shape: "bag",
            yaw: (hash(c * 17 + j + nx * 3 + nz * 5) - 0.5) * 0.08,
            color: bag[(c + j) % 3],
          });
        }
    out.push({ x: t.x + 1.1, y: foot + 1.9, z: t.z, w: 0.06, h: 0.5, d: 0.62, color: "#3d3f3c" });
    out.push({ x: t.x + 1.13, y: foot + 2.08, z: t.z, w: 0.02, h: 0.12, d: 0.08, color: "#121210" });
  }
  northDressing(map, out, y);
  if (rock) sphinx(map, out);
  return out;
}

// The Sphinx: the eroded sandstone spur over the north end of Anzac Cove,
// standing up off Plugge's Plateau beyond the edge of the field, a pale
// layered pinnacle every ANZAC on the beach steered by.
export const sphinxAt = { x: -62, z: -80 };
function sphinxStands(map: MapDefinition) {
  const { x, z } = sphinxAt;
  // Sunk well into the lowest ground under it, so no edge floats on the slope.
  let foot = Infinity;
  for (let dx = -9; dx <= 9; dx += 3) for (let dz = -7; dz <= 7; dz += 3) foot = Math.min(foot, groundHeight(x + dx, z + dz, map));
  return { x, y: foot - 2.5, z, yaw: 0.5 };
}
/** The same rock made in Blender (art/far_sea.py). */
export const sphinxPiece = (map: MapDefinition): BeyondPiece => ({
  file: "far_sea",
  name: "sphinx",
  ...sphinxStands(map),
  paint: { earth: "#93815b", trim: "#c0ac82" },
});
function sphinx(map: MapDefinition, out: BackdropBox[]) {
  const { x, y: foot, z, yaw } = sphinxStands(map);
  const along = (t: number) => ({ x: x + Math.cos(yaw) * t, z: z - Math.sin(yaw) * t });
  // Scree fans round the foot.
  for (const [t, w] of [
    [-5, 13],
    [3, 11],
    [9, 7],
  ]) {
    const p = along(t);
    out.push({ x: p.x, y: foot, z: p.z, w, h: 7, d: w * 0.8, yaw, shape: "crown", color: "#a8946c" });
  }
  // One massif along the spine, broken into eroded points: a tall one over
  // the sea and lesser ones leaning off it.
  const mid = along(0);
  out.push({ x: mid.x, y: foot + 1, z: mid.z, w: 24, h: 11, d: 10, yaw, shape: "crown", color: "#b8a077" });
  for (const [t, w, h, d, lean, color] of [
    [1.5, 13, 20, 8, -0.04, "#cdb98f"],
    [-5, 11, 15, 7.5, 0.1, "#bfa77d"],
    [6.5, 8, 12, 6, -0.16, "#c5af85"],
    [-10, 9, 9, 6.5, 0.18, "#ae966d"],
  ] as const) {
    const p = along(t);
    out.push({ x: p.x, y: foot + 3, z: p.z, w, h, d, yaw: yaw + t * 0.02, lean, shape: "spire", color });
  }
}

function northDressing(map: MapDefinition, out: BackdropBox[], y: (x: number, z: number) => number) {
  const s = landmarkSpots,
    flags = map.sectors;
  // F: the gun on its sandbag shelf.
  {
    const { x, z } = at(flags, "F", s.redoubt),
      foot = y(x, z);
    out.push({ x: x - 1.6, y: foot + 1.9, z, w: 1.1, h: 0.12, d: 0.12, color: "#22231f" });
    out.push({ x: x - 0.9, y: foot + 1.75, z, w: 0.5, h: 0.28, d: 0.24, color: "#2c2d28" });
    for (const dz of [-0.25, 0.25])
      out.push({ x: x - 1.05, y: foot + 1.55, z: z + dz, w: 0.05, h: 0.3, d: 0.05, lean: 0.4, color: "#2c2d28" });
    for (let i = 0; i < 4; i++)
      out.push({
        x: x + 0.4 + (i % 2) * 0.5,
        y: foot + Math.floor(i / 2) * 0.22,
        z: z + 1.0,
        w: 0.46,
        h: 0.22,
        d: 0.28,
        yaw: hash(i + 80) * 0.2,
        color: "#5b5040",
      });
  }
  // G: the signal staff in its cairn, and The Farm's ruined hut roof timbers.
  {
    const { x, z } = at(flags, "G", s.cairn),
      foot = y(x, z);
    out.push({ x, y: foot + 1.6, z, w: 0.12, h: 6.5, d: 0.12, color: "#5d4b36" });
    out.push({ x, y: foot + 7.4, z, w: 0.06, h: 0.06, d: 1.6, color: "#5d4b36" });
    out.push({ x, y: foot + 6.4, z: z + 0.5, w: 0.02, h: 0.8, d: 0.9, lean: 0.15, color: "#d8d2c0" });
    const f = at(flags, "G", s.farm);
    for (let i = 0; i < 3; i++)
      out.push({
        // Fallen at one end: the foot on the hut's floor, the head on its west wall.
        x: f.x - 1.5,
        y: y(f.x - 1.5, f.z + 0.8 + i * 0.7) - 0.05,
        z: f.z + 0.8 + i * 0.7,
        w: 0.14,
        h: 3.1,
        d: 0.14,
        yaw: (hash(i + 90) - 0.5) * 0.2,
        lean: 0.9 + (hash(i + 95) - 0.5) * 0.08,
        color: "#4a3d2e",
      });
  }
  // H: Kemal's headquarters marquee, the lookout's platform, and the
  // telephone line on poles back to the rear.
  {
    const { x, z } = at(flags, "H", s.hqTent),
      foot = y(x, z),
      canvas = "#a59b7c";
    out.push({ x, y: foot - 0.05, z, w: 5.0, h: 1.6, d: 3.6, color: canvas });
    out.push({ x, y: foot + 1.5, z, w: 5.1, h: 1.1, d: 3.7, shape: "spire", color: "#b0a686" });
    out.push({ x: x - 2.52, y: foot, z, w: 0.04, h: 1.4, d: 1.1, color: "#2a2620" });
    out.push({ x: x - 3.4, y: foot, z: z - 1.2, w: 0.9, h: 0.75, d: 0.6, color: "#5b4a36" });
    const l = at(flags, "H", s.lookout),
      lf = y(l.x, l.z);
    out.push({ x: l.x, y: lf + 2.9, z: l.z, w: 2.4, h: 0.14, d: 2.4, color: "#5d4b36" });
    for (const sgn of [-1, 1]) out.push({ x: l.x + sgn * 1.15, y: lf + 3.04, z: l.z, w: 0.08, h: 0.9, d: 2.3, color: "#6b583f" });
    out.push({ x: l.x - 1.15, y: lf + 3.6, z: l.z, w: 0.06, h: 0.4, d: 0.3, color: "#2c2d28" });
    for (const dz of [0.33, 0.87]) out.push({ x: l.x + 1.35, y: lf - 0.4, z: l.z + dz, w: 0.07, h: 3.6, d: 0.07, color: "#5d4b36" });
    for (let r = 0; r < 9; r++)
      out.push({ x: l.x + 1.35, y: lf + 0.15 + r * 0.32, z: l.z + 0.6, w: 0.06, h: 0.05, d: 0.5, color: "#5d4b36" });
    let last: { x: number; z: number; top: number } | undefined;
    for (let px = x + 8; px < 102; px += 11) {
      const pz = z - 4 + Math.sin(px * 0.13) * 2,
        top = y(px, pz) + 4.6;
      out.push({ x: px, y: top - 4.6, z: pz, w: 0.16, h: 4.6, d: 0.16, lean: (hash(px) - 0.5) * 0.08, color: "#5a4a36" });
      out.push({ x: px, y: top - 0.35, z: pz, w: 0.08, h: 0.08, d: 1.0, color: "#5a4a36" });
      if (last) {
        // A wire from the last crossarm to this one: a thin box laid over on its side.
        const dx = px - last.x,
          dz = pz - last.z,
          len = Math.hypot(dx, dz),
          rise = top - last.top;
        out.push({
          x: last.x,
          y: last.top - 0.32,
          z: last.z,
          w: 0.015,
          h: Math.hypot(len, rise),
          d: 0.015,
          yaw: Math.atan2(-dz, dx),
          lean: -Math.atan2(len, rise),
          color: "#252520",
        });
      }
      last = { x: px, z: pz, top };
    }
  }
}

// Dugouts and landmark pieces stand built (`fixed`); the dumps' boxes and tins
// lie loose and settle on shelled ground (src/prop-settle.ts).
/** `rock`: with the Sphinx, where its model has not come. */
export function gallipoliDressingParts(map: MapDefinition, rock = true): { fixed: BackdropBox[]; loose: BackdropBox[] } {
  if (!gallipoliDressed(map)) return { fixed: [], loose: [] };
  return {
    fixed: [...gallipoliDugouts(map).flatMap((d, i) => asOneProp(dugoutParts(d), 1000 + i)), ...landmarkDressing(map, rock)],
    loose: gallipoliDumps.flatMap((d) => dumpParts(map, d)),
  };
}
export function gallipoliDressingBoxes(map: MapDefinition): BackdropBox[] {
  const { fixed, loose } = gallipoliDressingParts(map);
  return [...fixed, ...loose];
}
