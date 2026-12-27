// Painted lettering for shop fronts, stations and boards: plain memorial
// capitals (docs/ART_STYLE.md), drawn as a sign painter lays them on, with
// thick uprights, thin cross strokes and small serifs.

type Point = [number, number];
// A letter is as wide as its first number says, for a height of 1. Strokes run
// from point to point; a third number makes a stroke thin. Rounds are arcs:
// middle, half width, half height, from and to in quarter turns from the right.
type Line = { line: Point[]; thin?: boolean };
type Round = { round: [x: number, y: number, rx: number, ry: number, from: number, to: number] };
type Glyph = [width: number, ...(Line | Round)[]];
const up = (x: number, y0 = 0, y1 = 1): Line => ({
    line: [
      [x, y0],
      [x, y1],
    ],
  }),
  across = (x0: number, x1: number, y: number): Line => ({
    line: [
      [x0, y],
      [x1, y],
    ],
    thin: true,
  }),
  lean = (x0: number, y0: number, x1: number, y1: number, thin = false): Line => ({
    line: [
      [x0, y0],
      [x1, y1],
    ],
    thin,
  }),
  round = (x: number, y: number, rx: number, ry: number, from = 0, to = 4): Round => ({ round: [x, y, rx, ry, from, to] });

const glyphs: Record<string, Glyph> = {
  A: [0.78, lean(0.04, 0, 0.39, 1, true), lean(0.39, 1, 0.74, 0), across(0.17, 0.6, 0.34)],
  B: [
    0.62,
    up(0.12),
    across(0.12, 0.34, 0.97),
    across(0.12, 0.36, 0.53),
    across(0.12, 0.36, 0.03),
    round(0.32, 0.75, 0.2, 0.22, -1, 1),
    round(0.34, 0.28, 0.24, 0.25, -1, 1),
  ],
  C: [0.78, round(0.44, 0.5, 0.36, 0.47, 0.55, 3.45)],
  D: [0.78, up(0.12), across(0.12, 0.34, 0.97), across(0.12, 0.34, 0.03), round(0.34, 0.5, 0.38, 0.47, -1, 1)],
  E: [0.58, up(0.12), across(0.12, 0.52, 0.97), across(0.12, 0.46, 0.52), across(0.12, 0.54, 0.03)],
  F: [0.54, up(0.12), across(0.12, 0.52, 0.97), across(0.12, 0.45, 0.52)],
  G: [0.82, round(0.44, 0.5, 0.36, 0.47, 0.55, 3.75), up(0.74, 0.08, 0.46)],
  H: [0.8, up(0.12), up(0.68), across(0.12, 0.68, 0.52)],
  I: [0.26, up(0.13)],
  J: [0.44, up(0.3, 0.2, 1), round(0.12, 0.2, 0.18, 0.18, 3, 4)],
  K: [0.72, up(0.12), lean(0.16, 0.42, 0.62, 1, true), lean(0.3, 0.58, 0.68, 0)],
  L: [0.56, up(0.12), across(0.12, 0.54, 0.03)],
  M: [0.94, lean(0.12, 0, 0.16, 1, true), lean(0.16, 1, 0.47, 0.12), lean(0.47, 0.12, 0.78, 1, true), up(0.81)],
  N: [0.82, { ...up(0.12), thin: true }, lean(0.12, 1, 0.7, 0), { ...up(0.7), thin: true }],
  O: [0.88, round(0.44, 0.5, 0.37, 0.47)],
  P: [0.6, up(0.12), across(0.12, 0.34, 0.97), across(0.12, 0.34, 0.45), round(0.32, 0.71, 0.23, 0.26, -1, 1)],
  Q: [0.88, round(0.44, 0.5, 0.37, 0.47), lean(0.46, 0.22, 0.82, -0.12)],
  R: [0.68, up(0.12), across(0.12, 0.34, 0.97), across(0.12, 0.34, 0.47), round(0.32, 0.72, 0.22, 0.25, -1, 1), lean(0.32, 0.47, 0.64, 0)],
  S: [0.56, round(0.28, 0.74, 0.19, 0.23, 0.5, 3), round(0.28, 0.27, 0.21, 0.24, -1.6, 1)],
  T: [0.72, up(0.36), across(0.04, 0.68, 0.97)],
  U: [0.78, up(0.12, 0.34, 1), { ...up(0.66, 0.34, 1), thin: true }, round(0.39, 0.34, 0.27, 0.31, 2, 4)],
  V: [0.76, lean(0.04, 1, 0.38, 0), lean(0.38, 0, 0.72, 1, true)],
  W: [1.06, lean(0.04, 1, 0.3, 0), lean(0.3, 0, 0.53, 0.94, true), lean(0.53, 0.94, 0.78, 0), lean(0.78, 0, 1.02, 1, true)],
  X: [0.74, lean(0.06, 1, 0.68, 0), lean(0.06, 0, 0.66, 1, true)],
  Y: [0.72, lean(0.04, 1, 0.36, 0.46), lean(0.36, 0.46, 0.68, 1, true), up(0.36, 0, 0.48)],
  Z: [0.66, across(0.06, 0.6, 0.97), lean(0.6, 0.97, 0.06, 0.03), across(0.06, 0.62, 0.03)],
  "0": [0.66, round(0.33, 0.5, 0.25, 0.47)],
  "1": [0.36, up(0.2), lean(0.06, 0.8, 0.2, 0.97, true)],
  "2": [0.58, round(0.28, 0.71, 0.21, 0.26, -0.5, 2), lean(0.45, 0.56, 0.06, 0.03, true), across(0.06, 0.54, 0.03)],
  "3": [0.56, round(0.26, 0.74, 0.19, 0.23, -1, 1.8), round(0.26, 0.27, 0.22, 0.24, -1.8, 1)],
  "4": [0.62, up(0.44), lean(0.44, 1, 0.04, 0.3, true), across(0.04, 0.6, 0.3)],
  "5": [0.56, across(0.14, 0.5, 0.97), { ...up(0.14, 0.52, 0.97), thin: true }, round(0.26, 0.31, 0.22, 0.28, -1.8, 1.4)],
  "6": [0.6, round(0.3, 0.3, 0.22, 0.27), lean(0.09, 0.34, 0.42, 0.98, true)],
  "7": [0.56, across(0.04, 0.52, 0.97), lean(0.52, 0.97, 0.2, 0)],
  "8": [0.58, round(0.29, 0.75, 0.17, 0.22), round(0.29, 0.28, 0.22, 0.25)],
  "9": [0.6, round(0.3, 0.7, 0.22, 0.27), lean(0.51, 0.66, 0.18, 0.02, true)],
  ".": [
    0.26,
    {
      line: [
        [0.13, 0],
        [0.13, 0.13],
      ],
    },
  ],
  "'": [
    0.24,
    {
      line: [
        [0.12, 0.72],
        [0.12, 1],
      ],
      thin: true,
    },
  ],
  "-": [0.44, across(0.08, 0.36, 0.45)],
  "&": [0.8, round(0.32, 0.77, 0.16, 0.2), round(0.32, 0.27, 0.26, 0.25, 0.6, 3.6), lean(0.2, 0.68, 0.74, 0)],
};
const thick = 0.15,
  fine = 0.065,
  gap = 0.12,
  space = 0.42;

/** How wide a line of lettering is, for a height of 1. */
export const letteringWidth = (text: string) => [...text].reduce((w, c) => w + (glyphs[c]?.[0] ?? space - gap) + gap, -gap);

/** The strokes of a line of lettering as four-cornered pieces, from its lower left corner, for a height of 1. */
export function letteringStrokes(text: string): Point[][] {
  const out: Point[][] = [];
  let at = 0;
  const stroke = (a: Point, b: Point, wa: number, wb = wa) => {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      n = Math.hypot(dx, dy) || 1,
      px = -dy / n / 2,
      py = dx / n / 2;
    out.push([
      [at + a[0] + px * wa, a[1] + py * wa],
      [at + a[0] - px * wa, a[1] - py * wa],
      [at + b[0] - px * wb, b[1] - py * wb],
      [at + b[0] + px * wb, b[1] + py * wb],
    ]);
  };
  for (const c of text) {
    const glyph = glyphs[c];
    if (!glyph) {
      at += space;
      continue;
    }
    for (const part of glyph.slice(1) as (Line | Round)[]) {
      if ("line" in part) {
        const [a, b] = part.line,
          w = part.thin ? fine : thick;
        stroke(a, b, w);
        // A serif where an upright or a leaning stroke ends on the line.
        if (Math.abs(a[1] - b[1]) > 0.3)
          for (const p of [a, b])
            if (p[1] === 0 || p[1] === 1) stroke([p[0] - w * 0.95, p[1] ? 0.975 : 0.025], [p[0] + w * 0.95, p[1] ? 0.975 : 0.025], 0.05);
        continue;
      }
      const [x, y, rx, ry, from, to] = part.round,
        steps = Math.max(3, Math.ceil((to - from) * 3));
      // A round is thick at its sides and thin at its head and foot.
      const point = (i: number) => {
        const a = ((from + ((to - from) * i) / steps) * Math.PI) / 2;
        return { p: [x + Math.cos(a) * rx, y + Math.sin(a) * ry] as Point, w: fine + (thick - fine) * Math.abs(Math.cos(a)) ** 1.5 };
      };
      for (let i = 0; i < steps; i++) {
        const a = point(i),
          b = point(i + 1);
        stroke(a.p, b.p, a.w, b.w);
      }
    }
    at += glyph[0] + gap;
  }
  return out;
}
