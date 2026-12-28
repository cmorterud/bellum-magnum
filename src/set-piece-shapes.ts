// The pieces that make a landmark unmistakable: Albert's leaning Virgin on
// the village church tower, and the great window left standing at Frezenberg.
// Like the rest of src/landmark-shapes.ts, each is picked by its piece's name.
import { gildedVirgin } from "./gilded-virgin";
import { scatterHash } from "./ground-scatter";
import type { Box } from "./map";
import { pointedArch, type Shape, type V } from "./shape-builder";

const lead = "#54595e",
  // The church's own stone, cleaner where it broke.
  stoneTints = ["#ddd6c4", "#cfc6b0", "#e2dccb"];

// The dome the statue stood on: an eight-sided lantern under a leaded cap,
// torn open to its ribs on the side the shell came in.
function dome(s: Shape, half: number, h: number) {
  s.lathe(
    "stone",
    "#d9cfb6",
    [
      [0, half, 5],
      [h * 0.16, half, 5],
      [h * 0.16, half * 0.8, 3],
      [h * 0.42, half * 0.8, 3],
      [h * 0.42, half * 0.95, 3],
      [h * 0.5, half * 0.95, 3],
    ],
    16,
  );
  s.lathe(
    "slate",
    lead,
    [
      [h * 0.5, half * 0.84, 2, 0.8],
      [h * 0.68, half * 0.76],
      [h * 0.84, half * 0.52],
      [h * 0.94, half * 0.26],
      [h, half * 0.24, 2, 0.8],
    ],
    16,
  );
}

/**
 * Where the Virgin's feet are in her box, and how far over she leans from them
 * in radians, about x from upright toward +z: hanging from her pedestal out
 * over the street, or down at last, tumbled once over and on her back with her
 * feet to the square. The fall takes her from one to the other (src/statue-fall.ts).
 */
export const virginStance = (h: number, d: number, lying: boolean) =>
  lying ? { y: h * 0.6, z: d / 2 - 0.3, lean: (265.5 * Math.PI) / 180 } : { y: h * 0.7, z: 0.3 - d / 2, lean: (100 * Math.PI) / 180 };
function virgin(s: Shape, h: number, d: number, lying: boolean) {
  const { y, z, lean } = virginStance(h, d, lying);
  s.posed([0, y, z], lean, () => gildedVirgin(s), "x");
  if (lying) return;
  // The iron the engineers wired her up with, to keep her from falling.
  s.beam("iron", "#3a3936", [0, 0.1, -d / 2 + 0.1], [0, h * 0.6, -d / 2 + 1.9], 0.11);
}

// A heap of the fallen tower: its dressed stones thrown down in a pile round
// their own broken core, a beam or two of the bell frame through them. It is
// steep-sided, so it fills the box men take cover behind.
function towerHeap(s: Shape, id: string, w: number, d: number, h: number) {
  const seed = Number(id.at(-1)) + 3,
    r = (i: number, salt: number) => scatterHash(seed, i, salt, 12),
    // How far out the pile reaches at a share of its height, and that far out at an angle.
    reach = (t: number) => 1 - 0.72 * t ** 1.5,
    at = (a: number, k: number, inset: number): [number, number] => {
      const c = Math.cos(a),
        n = Math.sin(a),
        q = k / (c ** 4 + n ** 4) ** 0.25;
      return [c * q * (w / 2 - inset), n * q * (d / 2 - inset)];
    },
    levels = [-0.05, 0.2, 0.42, 0.62, 0.8, 0.86],
    sides = 18;
  // What shows between the stones: mortar and dust.
  s.skin(
    "plaster",
    "#b9b09c",
    levels.map((t, i) =>
      Array.from({ length: sides }, (_, j) => {
        const [x, z] = at((j / sides) * Math.PI * 2, i === levels.length - 1 ? 0.004 : reach(Math.max(0, t)), 0.2);
        return [x, t * h, z] as V;
      }),
    ),
    levels.map((_, i) => Array.from({ length: sides }, (_, j) => (i ? 0.6 : 0.42) + 0.2 * scatterHash(seed, i * 40 + j, 3, 13))),
  );
  let n = 0;
  const layers = Math.max(3, Math.round(h / 0.27));
  for (let layer = 0; layer <= layers; layer++) {
    const t = layer / layers,
      k = reach(t),
      count = Math.max(3, Math.round(((w + d) * 1.75 * k) / 0.5));
    for (let i = 0; i < count; i++, n++) {
      const a = ((i + r(n, 1) * 0.7 + layer * 0.4) / count) * Math.PI * 2,
        long = 0.34 + r(n, 2) * 0.32,
        high = 0.2 + r(n, 3) * 0.12,
        deep = 0.26 + r(n, 4) * 0.14,
        // Each a little in or out of the pile's face, and lying anyhow; the lowest have rolled flat.
        [x, z] = at(a, k * (0.9 + r(n, 5) * 0.1), long * 0.42),
        yaw = r(n, 6) * Math.PI,
        tilt = (r(n, 7) - 0.5) * (layer ? 0.8 : 0.2),
        y = Math.min(h - high * 0.4, Math.max(high * 0.4, t * h - high * 0.3)),
        half: V = [(Math.cos(yaw) * Math.cos(tilt) * long) / 2, (Math.sin(tilt) * long) / 2, (Math.sin(yaw) * Math.cos(tilt) * long) / 2],
        side: V = [-Math.sin(yaw), (r(n, 8) - 0.5) * (layer ? 0.6 : 0.1), Math.cos(yaw)];
      s.beam(
        "plaster",
        stoneTints[n % 3],
        [x - half[0], y - half[1], z - half[2]],
        [x + half[0], y + half[1], z + half[2]],
        deep,
        high,
        side,
      );
    }
  }
  for (let i = 0; i < 2; i++) {
    const yaw = r(i, 9) * Math.PI,
      out = Math.min(w, d) * 0.46;
    s.beam(
      "wood",
      "#5f4d39",
      [-Math.cos(yaw) * out, h * 0.25, -Math.sin(yaw) * out],
      [Math.cos(yaw) * out, h * (0.82 + i * 0.12), Math.sin(yaw) * out],
      0.2,
      0.17,
    );
  }
}

// The east wall of Frezenberg church: two shoulders, a sill between them and
// the head of a great pointed window over it, its stone bars half shot out.
export const gable = { half: 4.6, light: 2.3, sill: 1.5, spring: 5.4, top: 12.6, headFoot: 8 };
const gableStone = "#a2937c",
  tracery = "#c4b696";
// How high the wall stands at u across it: a gable, its north slope broken away in steps.
export const gableTop = (u: number) => {
  const whole = gable.top - Math.abs(u) * 0.92;
  if (u > -1.2) return whole;
  return whole - [0.3, 1.5, 1.1, 2.6, 2.1, 3.6][Math.min(5, Math.floor((-u - 1.2) / 0.6))];
};
function gablePiece(s: Shape, part: string, w: number, h: number, stage: number) {
  const { half, light, spring, sill, headFoot } = gable,
    top = (u: number) => gableTop(u) * (stage ? 0.6 : 1);
  if (part === "sill") {
    s.slab("stone", gableStone, [-light, light], 6, w, () => [[0, h]], { alongZ: true });
    s.slab("stone", tracery, [-light, light], 1, w + 0.3, () => [[h - 0.22, h]], { alongZ: true });
    return;
  }
  if (part !== "head") {
    const side = part === "north" ? -1 : 1,
      mid = (side * (half + light)) / 2;
    s.posed([0, 0, -mid], 0, () => {
      s.slab("stone", gableStone, side < 0 ? [-half, -light] : [light, half], 12, w, (u) => [[0, Math.min(h, top(u))]], { alongZ: true });
      // A buttress in three weathered steps.
      for (const [y, reach] of [
        [2.6, 0.62],
        [5.2, 0.42],
        [7, 0.22],
      ])
        if (y < h) s.block("stone", tracery, [0, 0, side * (half - 0.55)], [w + reach * 2, y, 0.9], 0.95);
    });
    return;
  }
  // Drawn about its own foot, which stands `headFoot` up the wall.
  s.posed([0, -headFoot, 0], 0, () => {
    s.slab("stone", gableStone, [-light, light], 28, w, (u) => [[pointedArch(u, light, spring), top(u)]], { alongZ: true });
    const bar = (a: [number, number], b: [number, number], thick = 0.17) =>
      s.beam("stone", tracery, [0, a[1], a[0]], [0, b[1], b[0]], thick, 0.26, [0, 0, 1]);
    // The mouldings of the arch itself.
    let last: [number, number] = [-light + 0.08, sill];
    for (let i = 0; i <= 18; i++) {
      const u = -light + 0.08 + ((light * 2 - 0.16) * i) / 18,
        at: [number, number] = [u, pointedArch(u, light, spring) - 0.08];
      bar(last, at, 0.2);
      last = at;
    }
    bar(last, [light - 0.08, sill], 0.2);
    // Three lights under a rose: the north one and a quarter of the rose are gone.
    const wide = (light * 2) / 3;
    bar([wide / 2, sill], [wide / 2, 6.2]);
    bar([-wide / 2, 3.4], [-wide / 2, 6.0]);
    for (const c of [0, wide]) {
      let from: [number, number] = [c - wide / 2, 4.7];
      for (let i = 1; i <= 8; i++) {
        const u = c - wide / 2 + (wide * i) / 8,
          at: [number, number] = [u, pointedArch(u - c, wide / 2, 4.7)];
        bar(from, at, 0.13);
        from = at;
      }
    }
    const rose: [number, number] = [0, 7.3],
      r = 1.02;
    for (let i = 0; i < 16; i++) {
      if (i > 8 && i < 12) continue;
      const a = (i / 16) * Math.PI * 2,
        b = ((i + 1) / 16) * Math.PI * 2;
      bar([rose[0] + Math.cos(a) * r, rose[1] + Math.sin(a) * r], [rose[0] + Math.cos(b) * r, rose[1] + Math.sin(b) * r], 0.16);
    }
    for (const a of [0.2, 1.25, 2.3, 5.4]) bar(rose, [Math.cos(a) * r, rose[1] + Math.sin(a) * r], 0.12);
  });
}

/** Draws the named piece into `s`, foot at y 0 and centred on its box; false when it is none of these. */
export function setPieceShape(s: Shape, b: Pick<Box, "id" | "w" | "d">, h: number, stage: number) {
  const id = b.id ?? "",
    part = /-gable-(north|south|sill|head)$/.exec(id)?.[1];
  if (/church-tower-dome$/.test(id)) dome(s, Math.min(b.w, b.d) / 2, h);
  else if (/church-tower-virgin$/.test(id)) virgin(s, h, b.d, false);
  else if (/fallen-virgin$/.test(id)) virgin(s, h, b.d, true);
  else if (/fallen-tower-\d$/.test(id)) towerHeap(s, id, b.w, b.d, h);
  else if (part) gablePiece(s, part, b.w, h, stage);
  else return false;
  return true;
}
