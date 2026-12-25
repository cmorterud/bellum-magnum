// The pieces that make a landmark unmistakable: Albert's leaning Virgin on
// the village church tower, and the great window left standing at Frezenberg.
// Like the rest of src/landmark-shapes.ts, each is picked by its piece's name.
import type { Box } from "./map";
import { pointedArch, type Shape, type V } from "./shape-builder";

const gilt = "#d9a136",
  giltShade = "#8f6420",
  lead = "#54595e";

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

// Notre-Dame de Brebières, as the shell of January 1915 left her: knocked
// over from the foot, face down over the street, the Child still held out at
// arm's length. She lies along +z from her pedestal at the box's near end.
// `lying`: come down at last, on her side in the rubble.
function leaningVirgin(s: Shape, h: number, d: number, lying = false) {
  const lean = ((lying ? 93 : 100) * Math.PI) / 180,
    foot: V = [0, h * (lying ? 0.62 : 0.7), -d / 2 + 0.3],
    // Half as big again as life, for a figure looked at from across the field.
    size = 1.32;
  const turned = (tint: string, profile: number[][], y = 0, sides = 14) =>
    s.lathe(
      "limewash",
      tint,
      profile.map(([up, r, shade]) => [y + up * size, r * size, 3, shade ?? 1] as [number, number, number, number]),
      sides,
    );
  const limb = (tint: string, a: V, b: V, w: number) =>
    s.beam("limewash", tint, a.map((v) => v * size) as V, b.map((v) => v * size) as V, w * size, w * size);
  s.posed(
    foot,
    lean,
    () => {
      turned(gilt, [
        [0, 0.5, 0.7],
        [0.24, 0.5],
        [0.24, 0.66],
        [0.9, 0.52],
        [1.8, 0.37],
        [2.35, 0.3],
        [2.8, 0.43],
        [3.05, 0.34],
        [3.16, 0.13],
        [3.3, 0.13, 0.8],
        [3.36, 0.23],
        [3.58, 0.25],
        [3.78, 0.1],
      ]);
      // Folds of the robe standing off it, so it has a light and a dark side.
      for (const a of [-0.8, 0.1, 1.1, 2.4, 3.6])
        limb(giltShade, [Math.cos(a) * 0.6, 0.3, Math.sin(a) * 0.6], [Math.cos(a) * 0.36, 2.1, Math.sin(a) * 0.36], 0.13);
      // Arms raised past her head to the Child, whose own are flung wide.
      for (const side of [-1, 1]) {
        limb(gilt, [0, 2.8, side * 0.4], [0, 3.55, side * 0.55], 0.2);
        limb(gilt, [0, 3.5, side * 0.55], [0, 4.2, side * 0.2], 0.17);
      }
      turned(
        gilt,
        [
          [0, 0.12],
          [0.1, 0.22],
          [0.55, 0.17],
          [0.62, 0.08],
          [0.68, 0.15],
          [0.84, 0.15],
          [0.95, 0.04],
        ],
        4.12 * size,
        12,
      );
      limb(gilt, [0, 4.56, -0.72], [0, 4.56, 0.72], 0.14);
    },
    "x",
  );
  if (lying) return;
  // The iron the engineers wired her up with, to keep her from falling.
  s.beam("iron", "#3a3936", [0, 0.1, -d / 2 + 0.1], [0, h * 0.6, -d / 2 + 1.9], 0.11);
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
  else if (/church-tower-virgin$/.test(id)) leaningVirgin(s, h, b.d);
  else if (/fallen-virgin$/.test(id)) leaningVirgin(s, h, b.d, true);
  else if (part) gablePiece(s, part, b.w, h, stage);
  else return false;
  return true;
}
