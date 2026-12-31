// How the garrison lives in Fort Vaux: coats and helmets on their pegs, rifles
// in the racks, bedding, bread and wine, timber shoring under the galleries
// that shells have loosened, and the pipes along the walls. All of it hugs a wall, lies on
// furniture or hangs overhead: nothing here collides, so nothing stands where
// a man would walk into it. Fetched only with the fort (src/render/fort.ts).
import type { BackdropBox } from "./backdrop";
import { inFortRect, type FortRect } from "./fort-vaux-map";
import { faces, wallAt, wallFace, type Face } from "./fort-marks";
import { sackings, wools } from "./garrison-models";
import type { Box, MapDefinition } from "./map";
import type { PartPlace } from "./painted-parts";

const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 7.177) * 43758.5453;
  return s - Math.floor(s);
};
/** The cut arches under every vault: how far each stands from the middle of the room, and its size. */
export const vaultArches = { width: 0.56, drop: 0.24, off: 0.2, pier: 0.2, offsets: [-7, -3.3, 3.3, 7] };
const wool = ["#4d585f", "#566168", "#454f56", "#575c50"],
  timber = ["#6b5337", "#5c4730", "#765d3f"];

/** Stands one of the Blender pieces of art/garrison.py. */
export type StandPiece = (piece: string, place: PartPlace) => void;

/** The boxes it is all drawn with. With `piece`, what there is a model for goes to that instead. */
export function fortLife(map: MapDefinition, piece?: StandPiece): BackdropBox[] {
  const fort = map.fort;
  if (!fort) return [];
  const out: BackdropBox[] = [],
    walls = map.boxes.filter((b) => b.id?.startsWith("fort-wall-")),
    furniture = map.boxes.filter((b) => b.kind === "wood");
  let k = 0;
  const r = () => hash(++k);
  // A piece against a wall: `along` it, `off` its face, w along the wall and d out from it.
  const hang = (f: Face, floor: number, along: number, y: number, off: number, w: number, h: number, d: number, color: string, more = {}) =>
    out.push({
      x: f.x + f.nx * (wallFace + off) - f.nz * along,
      y: floor + y,
      z: f.z + f.nz * (wallFace + off) + f.nx * along,
      w: f.nx ? d : w,
      h,
      d: f.nx ? w : d,
      color,
      ...more,
    });
  // The same for a piece with its back to the wall.
  const pin = (what: string, f: Face, floor: number, along: number, y: number, off = 0, more: PartPlace = {}) =>
    piece?.(what, {
      x: f.x + f.nx * (wallFace + off) - f.nz * along,
      y: floor + y,
      z: f.z + f.nz * (wallFace + off) + f.nx * along,
      yaw: Math.atan2(f.nx, f.nz),
      ...more,
    });
  // A greatcoat by its collar: shoulders, arms hanging, the skirts swinging wider below the belt.
  const coat = (f: Face, floor: number, at: number, color: string) => {
    const long = 0.92 + r() * 0.14,
      foot = 1.76 - long;
    if (piece) {
      const wide = 0.84 + (long - 0.92) * 0.5;
      pin(long > 0.985 ? "coat_a" : "coat_b", f, floor, at, 1.86, 0.02, {
        scale: [wide, 0.94 + (long - 0.92) * 0.6, 0.95],
        dye: wools[wool.indexOf(color)],
      });
      return;
    }
    hang(f, floor, at, 1.66, 0.08, 0.15, 0.12, 0.1, color);
    hang(f, floor, at, 1.6, 0.085, 0.31, 0.1, 0.11, color);
    hang(f, floor, at, foot + 0.4, 0.09, 0.28, long - 0.52, 0.12, color);
    hang(f, floor, at, foot + 0.2, 0.09, 0.31, 0.22, 0.13, color);
    hang(f, floor, at, foot, 0.09, 0.35, 0.22, 0.14, color);
    hang(f, floor, at, foot + 0.4, 0.09, 0.285, 0.04, 0.128, "#33291f");
    for (const s of [-1, 1]) {
      hang(f, floor, at + s * 0.175, 1.04, 0.1, 0.095, 0.62, 0.11, color);
      hang(f, floor, at + s * 0.175, 1.02, 0.1, 0.1, 0.1, 0.118, "#3b444a");
    }
  };
  // Whether a wall runs `half` metres each way of a face, with no way through it.
  const unbroken = (f: Face, half: number) =>
    [-half, -half / 2, half / 2, half].every((a) => wallAt(walls, f.x - f.nx * 0.15 - f.nz * a, f.z - f.nz * 0.15 + f.nx * a));
  const clear = (f: Face, reach: number) =>
    !furniture.some((b) => Math.abs(b.x - f.x) < b.w / 2 + reach && Math.abs(b.z - f.z) < b.d / 2 + reach) &&
    !fort.stairs.some((s) => inFortRect(f, { x0: s.x0 - 1, x1: s.x1 + 1, z0: s.z0 - 1, z1: s.z1 + 1 }));

  for (const room of fort.rooms) {
    const y = room.y,
      // The piers of the vault stand out from the walls it springs from (src/render/fort-stone.ts).
      onPier = (f: Face, along: number) =>
        !!room.vault && !!f.nz && vaultArches.offsets.some((o) => Math.abs(f.x - f.nz * along - (room.x0 + room.x1) / 2 - o) < 0.5);
    for (const f of faces(room, walls, 2.4)) {
      if (!unbroken(f, 1.05)) continue;
      const roll = r();
      if (roll < 0.5) {
        // A peg rail: greatcoats, helmets over them, a haversack or a water bottle.
        if (piece) pin("rail", f, y, 0, 1.865);
        else hang(f, y, 0, 1.82, 0.02, 1.9, 0.09, 0.035, timber[k % 3]);
        for (let i = 0; i < 5; i++) {
          const at = -0.76 + i * 0.38,
            what = r();
          if (onPier(f, at)) continue;
          if (!piece) hang(f, y, at, 1.79, 0.06, 0.03, 0.03, 0.09, "#3a3129");
          if (what < 0.5) {
            coat(f, y, at, wool[Math.floor(r() * 4)]);
            const covered = r() < 0.6;
            if (piece) {
              if (covered) pin("helmet", f, y, at, 1.95, 0.01, { yaw: Math.atan2(f.nx, f.nz) + (hash(k) - 0.5) * 0.5 });
              if (hash(k + 0.5) < 0.22) pin("boots", f, y, at, 0.022, 0.18, { yaw: Math.atan2(f.nx, f.nz) + (hash(k) - 0.5) * 0.4 });
            } else if (covered) hang(f, y, at, 1.84, 0.12, 0.25, 0.15, 0.29, "#4f5a60", { shape: "crown" });
          } else if (piece) {
            if (what < 0.88) pin(what < 0.75 ? "haversack" : "bidon", f, y, at, 1.87, 0.02);
          } else if (what < 0.75) {
            hang(f, y, at, 1.36, 0.07, 0.27, 0.23, 0.1, "#6f6650");
            hang(f, y, at, 1.45, 0.075, 0.28, 0.15, 0.115, "#7a7058");
            hang(f, y, at, 1.55, 0.04, 0.025, 0.26, 0.02, "#5c5443");
          } else if (what < 0.88) hang(f, y, at, 1.4, 0.08, 0.17, 0.24, 0.09, "#4c565c", { shape: "bag" });
        }
      } else if (roll < 0.72 && clear(f, 0.7)) {
        // A rack of Lebels.
        if (piece) pin("rack", f, y, 0, 0.02);
        else {
          for (const h of [0.32, 1.08]) hang(f, y, 0, h, 0.11, 1.5, 0.07, 0.1, timber[k % 3]);
          hang(f, y, 0, 0, 0.16, 1.5, 0.05, 0.32, timber[(k + 1) % 3]);
        }
        for (let i = 0; i < 7; i++) {
          const at = -0.62 + i * 0.205;
          if (r() < 0.2 || onPier(f, at)) continue;
          if (piece) {
            pin("rifle", f, y, at, 0.08);
            continue;
          }
          hang(f, y, at, 0.05, 0.19, 0.045, 0.78, 0.09, "#5a3a22");
          hang(f, y, at, 0.8, 0.17, 0.028, 0.52, 0.03, "#2b2c2b");
        }
      } else if (roll < 0.9 && clear(f, 0.8)) {
        // Sacks of bread and flour, or boxes of cartridges, stacked on the floor.
        const sacks = r() < 0.5;
        for (let row = 0; row < 3; row++)
          for (let i = 0; i < 3 - row; i++) {
            const at = (i - (2 - row) / 2) * 0.62 + (r() - 0.5) * 0.06;
            if (piece) {
              const yaw = Math.atan2(f.nx, f.nz) + (r() - 0.5) * 0.14;
              if (sacks)
                pin(k % 2 ? "sack_a" : "sack_b", f, y, at, 0.02 + row * 0.235, 0.24, {
                  yaw: yaw + (k % 4 > 1 ? Math.PI : 0),
                  dye: sackings[k % 3],
                });
              else pin("cartridges", f, y, at, 0.02 + row * 0.27, 0.22, { yaw });
            } else if (sacks)
              hang(f, y, at, row * 0.23, 0.24, 0.64, 0.28, 0.42, ["#a5946e", "#97875f", "#b0a07a"][k % 3], {
                shape: "bag",
                yaw: (r() - 0.5) * 0.14,
              });
            else {
              hang(f, y, at, row * 0.27, 0.22, 0.54, 0.26, 0.34, ["#6d5a3c", "#7c6847", "#61513a"][k % 3], { yaw: (r() - 0.5) * 0.1 });
              hang(f, y, at, row * 0.27 + 0.1, 0.22, 0.56, 0.05, 0.36, "#4c3f2c", { yaw: 0 });
            }
          }
      }
    }
    // The boards of the barracks: the seams between them, and where one board meets the next.
    if (room.id === "barracks") {
      for (let z = room.z0 + 0.4, n = 0; z < room.z1 - 0.2; z += 0.21, n++) {
        out.push({ x: (room.x0 + room.x1) / 2, y: y + 0.0405, z, w: room.x1 - room.x0 - 0.4, h: 0.002, d: 0.014, color: "#1d140c" });
        for (let x = room.x0 + 0.4 + hash(n) * 3; x < room.x1 - 0.3; x += 3)
          out.push({ x, y: y + 0.0405, z: z + 0.105, w: 0.014, h: 0.002, d: 0.2, color: "#1d140c" });
      }
    }
    // Straw, torn paper and dressings trodden into the floor, thickest by the walls.
    for (let i = 0; i < 46; i++) {
      const x = room.x0 + 0.5 + r() * (room.x1 - room.x0 - 1),
        side = r(),
        z = side < 0.4 ? room.z0 + 0.4 + r() * 1.7 : side < 0.8 ? room.z1 - 0.4 - r() * 1.7 : room.z0 + 0.5 + r() * (room.z1 - room.z0 - 1);
      if (fort.stairs.some((s) => inFortRect({ x, z }, s))) continue;
      const straw = r() < 0.7;
      for (let j = 0; j < (straw ? 4 : 1); j++)
        out.push({
          x: x + (r() - 0.5) * 0.3,
          y: y + 0.042 + j * 0.002,
          z: z + (r() - 0.5) * 0.3,
          w: straw ? 0.22 + r() * 0.16 : 0.15,
          h: 0.004,
          d: straw ? 0.012 : 0.2,
          yaw: r() * 6,
          color: straw ? "#a48c55" : "#b9b29c",
        });
    }
  }
  // On the bunks: a rolled greatcoat for a pillow, a blanket thrown back, a mess tin. On the tables: bread, bottles, candles.
  for (const b of furniture) {
    // The models have these on them already (src/garrison-models.ts).
    if (piece) break;
    const base = b.baseY ?? 0,
      feature = b.architecture?.feature;
    if (feature === "bed") {
      const end = r() < 0.5 ? -1 : 1;
      out.push(
        { x: b.x + end * 0.72, y: base + 0.66, z: b.z, w: 0.3, h: 0.24, d: 0.78, yaw: (r() - 0.5) * 0.2, shape: "bag", color: wool[k % 4] },
        {
          x: b.x - end * 0.25,
          y: base + 0.68,
          z: b.z + (r() - 0.5) * 0.1,
          w: 1.15,
          h: 0.14,
          d: 0.96,
          yaw: (r() - 0.5) * 0.16,
          shape: "bag",
          color: ["#7d745c", "#6a6f62", "#857a66"][k % 3],
        },
      );
      for (const dz of [0, 0.13])
        out.push({
          x: b.x - end * 0.85,
          y: base,
          z: b.z + 0.1 + dz,
          w: 0.28,
          h: 0.2,
          d: 0.1,
          yaw: r() * 0.3,
          shape: "bag",
          color: "#33271d",
        });
    } else if (feature === "workbench") {
      const top = base + b.h,
        put = (dx: number, dz: number, w: number, h: number, d: number, color: string, more = {}) =>
          out.push({ x: b.x + dx * b.w, y: top, z: b.z + dz * b.d, w, h, d, yaw: r() * 6, color, ...more });
      put(0.12, 0.15, 0.34, 0.13, 0.17, "#8a6236", { shape: "bag" });
      put(0.3, -0.2, 0.085, 0.25, 0.085, "#2c3b2a");
      put(0.36, 0.1, 0.085, 0.25, 0.085, "#35302a");
      put(0.02, -0.25, 0.13, 0.09, 0.13, "#8b8c84");
      put(-0.32, 0.28, 0.045, 0.11, 0.045, "#d9cfae");
      put(-0.38, -0.12, 0.24, 0.006, 0.32, "#c3b999");
      put(-0.1, 0.3, 0.2, 0.008, 0.28, "#b7ad8d");
    }
  }
  // Shoring under the gallery roofs: two props and a cap beam, wedged tight.
  for (const [i, p] of fort.passages.entries()) {
    const w = p.x1 - p.x0,
      d = p.z1 - p.z0,
      alongX = w >= d,
      long = Math.max(w, d),
      wide = Math.min(w, d);
    if (long < 5.5) continue;
    for (let at = 1.6 + hash(i) * 1.2; at < long - 1.2; at += 3.1) {
      const x = alongX ? p.x0 + at : (p.x0 + p.x1) / 2,
        z = alongX ? (p.z0 + p.z1) / 2 : p.z0 + at,
        reach = wide / 2,
        sides = [-1, 1].map((s): Face => (alongX ? { x, z: z + s * reach, nx: 0, nz: -s } : { x: x + s * reach, z, nx: -s, nz: 0 }));
      if (!sides.every((f) => unbroken(f, 0.5) && clear(f, 0.3)) || fort.rooms.some((room) => inFortRect({ x, z }, room))) continue;
      const floor = fort.levels.gallery,
        tint = timber[k % 3];
      if (piece) {
        for (const f of sides) pin("shore", f, floor, 0, 0.02);
        piece("cap", { x, y: floor + 2.66, z, yaw: alongX ? 0 : Math.PI / 2, scale: [1, 0.95, wide - 0.4] });
        r();
        continue;
      }
      for (const f of sides) hang(f, floor, 0, 0, 0.09, 0.17, 2.66, 0.17, tint);
      out.push({
        x,
        y: floor + 2.64,
        z,
        w: alongX ? 0.21 : wide - 0.4,
        h: 0.2,
        d: alongX ? wide - 0.4 : 0.21,
        color: timber[(k + 1) % 3],
      });
      for (const f of sides) hang(f, floor, 0.13, 2.5, 0.09, 0.12, 0.15, 0.2, "#4b3b29");
      r();
    }
    // A water pipe and a telephone line run the length of one wall, clipped every couple of metres.
    const side = hash(i * 3.3) < 0.5 ? -1 : 1,
      along = (s: number): Face =>
        alongX
          ? { x: p.x0 + s, z: side < 0 ? p.z0 : p.z1, nx: 0, nz: -side }
          : { x: side < 0 ? p.x0 : p.x1, z: p.z0 + s, nx: -side, nz: 0 };
    for (let s = 0.75; s < long - 0.5; s += 1.5) {
      const f = along(s);
      if (!unbroken(f, 0.72)) continue;
      if (piece) {
        pin("pipe", f, fort.levels.gallery, 0, 2.3);
        continue;
      }
      hang(f, fort.levels.gallery, 0, 2.3, 0.06, 1.5, 0.07, 0.07, "#4d4a42");
      hang(f, fort.levels.gallery, 0.5, 2.27, 0.05, 0.05, 0.13, 0.1, "#35322c");
      hang(f, fort.levels.gallery, 0, 2.18, 0.025, 1.5, 0.018, 0.018, "#1d1b18");
    }
  }
  return out;
}

/** Where broken stone lies: along the foot of the walls, and most of it round the breach. `size` is across, in metres. */
export function fallenStones(map: MapDefinition): { x: number; y: number; z: number; size: number; seed: number }[] {
  const fort = map.fort;
  if (!fort) return [];
  const out: { x: number; y: number; z: number; size: number; seed: number }[] = [];
  let k = 500;
  const r = () => hash(++k);
  const heap = (space: FortRect, y: number, walls: Box[], chance: number, most: number) => {
    for (const f of faces(space, walls, 1.7)) {
      if (r() > chance || fort.stairs.some((s) => inFortRect(f, s))) continue;
      const n = 3 + Math.floor(r() * 6);
      for (let i = 0; i < n; i++) {
        const along = (r() - 0.5) * 1.3,
          off = wallFace + 0.05 + r() ** 2 * 0.5,
          size = 0.06 + r() ** 2.5 * most;
        const x = f.x + f.nx * off - f.nz * along,
          z = f.z + f.nz * off + f.nx * along;
        if (inFortRect({ x, z }, { x0: space.x0 + 0.15, x1: space.x1 - 0.15, z0: space.z0 + 0.15, z1: space.z1 - 0.15 }))
          out.push({ x, y, z, size, seed: k });
      }
    }
  };
  const up = map.boxes.filter((b) => b.id?.startsWith("fort-wall-")),
    down = map.boxes.filter((b) => b.id?.startsWith("fort-low-wall-"));
  for (const room of fort.rooms) heap(room, room.y, up, room.id === "breach" ? 0.95 : 0.28, room.id === "breach" ? 0.42 : 0.24);
  for (const p of fort.passages) heap(p, fort.levels.gallery, up, 0.24, 0.24);
  for (const room of fort.lowRooms) heap(room, room.y, down, 0.4, 0.3);
  heap(fort.yard, fort.levels.gallery, up, 0.55, 0.36);
  return out;
}
