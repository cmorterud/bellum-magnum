// What the siege has left inside Fort Vaux, and where dust falls from its
// ceilings. Only the fort's own drawing needs these (src/render/fort.ts), so
// they stay out of the download every map shares.
import type { BackdropBox } from "./backdrop";
import { fortLevels, inFortRect, type FortLayout, type FortRect } from "./fort-vaux-map";
import type { Box, MapDefinition } from "./map";

const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 2.333) * 43758.5453;
  return s - Math.floor(s);
};

// ---------------------------------------------------------------------------
// Where dust can fall from: the joints of the passage ceilings and the
// vaults' crowns, every few metres.
export type DustPoint = { x: number; y: number; z: number; floor: number };
const levelUnder = (y: number) => (y > fortLevels.gallery ? fortLevels.gallery : fortLevels.cistern);
export function dustPoints(fort: FortLayout, vaultHeight: (fraction: number) => number): DustPoint[] {
  const out: DustPoint[] = [];
  for (const c of fort.ceilings)
    for (let x = c.x - c.w / 2 + 1; x < c.x + c.w / 2; x += 3.2)
      for (let z = c.z - c.d / 2 + 1; z < c.z + c.d / 2; z += 3.2)
        out.push({ x, y: (c.baseY ?? 0) - 0.02, z, floor: levelUnder(c.baseY ?? 0) });
  for (const room of [...fort.rooms, ...fort.lowRooms].filter((r) => r.vault))
    for (let x = room.x0 + 1.5; x < room.x1; x += 3.5)
      for (let z = room.z0 + 1.5; z < room.z1; z += 3)
        out.push({ x, y: room.y + vaultHeight((z - room.z0) / (room.z1 - room.z0)) - 0.05, z, floor: room.y });
  return out;
}

// ---------------------------------------------------------------------------
// Static marks of the siege, drawn as one vertex-coloured mesh: cracks and
// water stains on the walls, soot round the breached entry, empty water tins
// in the Cistern, and sandbag barricades hard against the gallery walls.
export const wallAt = (walls: Box[], x: number, z: number) =>
  walls.some((b) => Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2);
export type Face = { x: number; z: number; nx: number; nz: number };
// Points on the inner faces of the walls of a space, every `step` metres.
export function faces(space: FortRect, walls: Box[], step: number): Face[] {
  const out: Face[] = [];
  for (let x = space.x0 + step / 2; x < space.x1; x += step) {
    if (wallAt(walls, x, space.z0 - 0.15)) out.push({ x, z: space.z0, nx: 0, nz: 1 });
    if (wallAt(walls, x, space.z1 + 0.15)) out.push({ x, z: space.z1, nx: 0, nz: -1 });
  }
  for (let z = space.z0 + step / 2; z < space.z1; z += step) {
    if (wallAt(walls, space.x0 - 0.15, z)) out.push({ x: space.x0, z, nx: 1, nz: 0 });
    if (wallAt(walls, space.x1 + 0.15, z)) out.push({ x: space.x1, z, nx: -1, nz: 0 });
  }
  return out;
}
// A thin plate laid flat on a wall face, `out` metres proud of it.
// Walls are 0.4 m strips centred on each space's edge, so their faces stand
// 0.2 m inside it.
export const wallFace = 0.2;
const plate = (f: Face, along: number, y: number, w: number, h: number, color: string, out = 0.012): BackdropBox => ({
  x: f.x + f.nx * (wallFace + out) - f.nz * along,
  y,
  z: f.z + f.nz * (wallFace + out) + f.nx * along,
  w: f.nx ? 0.012 : w,
  h,
  d: f.nx ? w : 0.012,
  color,
});
export function siegeMarks(map: MapDefinition): BackdropBox[] {
  const fort = map.fort;
  if (!fort) return [];
  const { gallery, cistern: low } = fortLevels;
  const up = map.boxes.filter((b) => b.id?.startsWith("fort-wall-")),
    down = map.boxes.filter((b) => b.id?.startsWith("fort-low-wall-"));
  let out: BackdropBox[] = [];
  const spaces = [...fort.rooms, ...fort.passages],
    lowSpaces = [...fort.lowRooms, ...fort.lowPassages];
  let k = 0;
  const weather = (space: FortRect, walls: Box[]) => {
    for (const f of faces(space, walls, 2.6)) {
      const r = (n: number) => hash(++k * 1.7 + n);
      // Keep marks out of doorways' frames: only where the wall runs on both sides.
      if (!wallAt(walls, f.x - f.nx * 0.15 - f.nz * 0.8, f.z - f.nz * 0.15 + f.nx * 0.8)) continue;
      if (!wallAt(walls, f.x - f.nx * 0.15 + f.nz * 0.8, f.z - f.nz * 0.15 - f.nx * 0.8)) continue;
      const roll = r(0);
      if (roll < 0.34) {
        // A seep: dark streaks running down from the ceiling, greener at the foot.
        const w = 0.3 + r(1) * 0.5,
          top = 2.8,
          long = 0.9 + r(2) * 1.4;
        out.push(plate(f, 0, top - long, w, long, "#3d3f37"));
        out.push(plate(f, (r(3) - 0.5) * w * 0.5, top - long * 1.25, w * 0.35, long * 0.35, "#33392f", 0.014));
        out.push(plate(f, 0, 0.03, w * 1.3, 0.22, "#3a4234", 0.013));
      } else if (roll < 0.62) {
        // A crack: a zigzag of short dark strokes down the plaster.
        let y = 2.7 - r(4) * 0.4,
          along = (r(5) - 0.5) * 0.8;
        for (let i = 0; i < 6 && y > 0.6; i++) {
          const len = 0.18 + r(6 + i) * 0.22;
          out.push(plate(f, along, y - len, 0.025, len, "#2b2a26"));
          along += (r(20 + i) - 0.5) * 0.22;
          y -= len * 0.9;
        }
        // Plaster flaked off round its head.
        out.push(plate(f, along * 0.3, 2.35, 0.4 + r(30) * 0.3, 0.3, "#6f6c63", 0.011));
      }
    }
  };
  // Everything is placed above its own floor, and lifted to it.
  const kept: BackdropBox[] = [];
  const settle = (floor: number, plan: FortRect[]) => {
    const inside = (b: BackdropBox) => plan.some((r) => inFortRect(b, { x0: r.x0 + 0.1, x1: r.x1 - 0.1, z0: r.z0 + 0.1, z1: r.z1 - 0.1 }));
    // Drop anything that ran past a corner into the masonry, and anything in the water or on a stair.
    for (const b of out)
      if (inside(b) && !(floor === low && inFortRect(b, fort.water) && b.y < 0.1) && !fort.stairs.some((s) => inFortRect(b, s)))
        kept.push({ ...b, y: b.y + floor });
    out = [];
  };
  for (const space of lowSpaces) weather(space, down);
  // Empty water tins (bidons) in the Cistern: the water ran out, three days.
  const cistern = fort.lowRooms.find((r) => r.id === "cistern");
  if (cistern)
    for (const [cx, cz] of [
      [-6.6, 6],
      [6.6, -6],
      [7.2, 5.6],
    ]) {
      for (let i = 0; i < 7; i++) {
        const a = hash(++k) * Math.PI * 2,
          d = Math.sqrt(hash(++k)) * 0.5;
        out.push({
          x: cx + Math.cos(a) * d,
          y: 0.18,
          z: cz + Math.sin(a) * d,
          w: 0.16,
          h: 0.24,
          d: 0.1,
          yaw: hash(++k) * 3,
          lean: hash(++k) < 0.4 ? 1.45 : 0,
          color: i % 3 ? "#5f6458" : "#6d6352",
        });
      }
    }
  settle(low, lowSpaces);
  for (const space of spaces) weather(space, up);
  // Soot round the breached entry: the flamethrower attacks came in here.
  const breach = fort.rooms.find((r) => r.id === "breach");
  if (breach)
    for (const f of faces(breach, up, 1.2)) {
      // Ragged blooms, heaviest up under the ceiling where the smoke rolled.
      for (let i = 0; i < 3; i++) {
        const r = (n: number) => hash(++k * 2.3 + n);
        if (r(0) < 0.3) continue;
        const w = 0.35 + r(1) * 0.7,
          h = 0.3 + r(2) * 0.7,
          y = 2.85 - h - r(3) * r(3) * 1.6;
        out.push(plate(f, (r(4) - 0.5) * 0.9, y, w, h, i ? "#2f2b26" : "#24221f", 0.013 + i * 0.001));
      }
    }
  // Barricades: low sandbag walls hard against a gallery wall, half a passage
  // wide at most, so the way through stays open (none of this collides).
  for (const [i, p] of fort.passages.entries()) {
    const w = p.x1 - p.x0,
      d = p.z1 - p.z0,
      long = Math.max(w, d),
      alongX = w >= d;
    if (long < 7 || hash(i * 9.1) < 0.45) continue;
    const t = 0.35 + hash(i * 3.7) * 0.3,
      cx = alongX ? p.x0 + w * t : (p.x0 + p.x1) / 2,
      cz = alongX ? (p.z0 + p.z1) / 2 : p.z0 + d * t;
    const side = hash(i * 4.4) < 0.5 ? -1 : 1,
      across = (alongX ? d : w) / 2 - 0.42;
    for (let row = 0; row < 3; row++)
      for (let j = 0; j < 3 - (row === 2 ? 1 : 0); j++) {
        const offset = side * (across - j * 0.42),
          lift = row * 0.21,
          jitter = (hash(i * 31 + row * 7 + j) - 0.5) * 0.08;
        out.push({
          x: alongX ? cx + jitter : cx + offset,
          y: lift,
          z: alongX ? cz + offset : cz + jitter,
          w: alongX ? 0.36 : 0.54,
          h: 0.25,
          d: alongX ? 0.54 : 0.36,
          shape: "bag",
          color: (row + j) % 2 ? "#7a6d55" : "#6c604a",
        });
      }
  }
  settle(gallery, [...spaces, fort.yard]);
  return kept;
}
