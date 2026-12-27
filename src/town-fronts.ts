// The fronts of a town's houses, close enough to touch: sash windows behind
// their frames with lace drawn across, louvred shutters, panelled doors under
// fanlights, shop fronts with awnings, gutters, lamps and the odd flag of
// August 1914. Drawn on the wall's one collision box and never deep enough to
// be taken for cover.
import type { ArchitectureMesh, ArchitectureSurface } from "./architecture-geometry";
import { kitStory } from "./house-kit";
import type { Box } from "./map";
import { scatterHash } from "./ground-scatter";
import { letteringStrokes, letteringWidth } from "./sign-letters";
import { rgb, shaded, tile, WallFaces, type P3, type RGB } from "./wall-faces";

export type FrontPalette = { wall: string; trim: string; wood: string; roof: string; wallSurface?: "brick" | "iron" };
type Sheet = (surface: ArchitectureSurface) => ArchitectureMesh;

const linen = "#e6e0cf",
  sash = "#dcd8c8",
  glassTint = "#46545a",
  iron = "#33383a";
const awnings = [
  ["#8c3a30", "#e8e0c8"],
  ["#3f5f52", "#e8e0c8"],
  ["#46587c", "#e8e0c8"],
  ["#a8823c", "#efe6cf"],
];
const trades = [
  "CAFE",
  "TAILLEUR",
  "MODES",
  "LAITERIE",
  "CORDONNIER",
  "PATISSERIE",
  "BIERES",
  "VINS",
  "TISSUS",
  "BIJOUTIER",
  "CIGARES",
  "IMPRIMERIE",
];

const shutterPaint = (p: FrontPalette, pick: number) => [p.wood, "#4e6b5c", "#6c7f86", "#7a5a44"][Math.floor(pick * 4)];

/** Mons's houses (cityPalettes, src/city-dressing.ts, and the Hainaut brick ones). */
const inTown = (b: Box) => /^(hainaut|mons)-/.test(b.architecture!.style ?? "");
const houseNumber = (b: Box) => {
  let n = 7;
  for (const c of b.architecture!.building) n = (Math.imul(n, 31) + c.charCodeAt(0)) & 0xffff;
  return n;
};

/** One face of a wall, to hang things on: `u` along it, `y` from the wall's foot, `out` from its surface. */
export class Front {
  private readonly faces = new Map<ArchitectureSurface, WallFaces>();
  private readonly alongX: boolean;
  private readonly half: number;
  readonly length: number;
  readonly seed: number;
  constructor(
    private readonly b: Box,
    readonly side: -1 | 1,
    private readonly sheet: Sheet,
  ) {
    this.alongX = b.w > b.d;
    this.half = Math.min(b.w, b.d) / 2;
    this.length = Math.max(b.w, b.d);
    this.seed = Math.round((this.alongX ? b.x : b.z) * 17 + (this.alongX ? b.z : b.x) * 43) + side;
  }
  /** A draw of chance 0..1 that is always the same for this wall. */
  chance(k: number, n = 0) {
    return scatterHash(this.seed, k, n, 61);
  }
  private on(surface: ArchitectureSurface) {
    let f = this.faces.get(surface);
    if (!f) this.faces.set(surface, (f = new WallFaces(this.sheet(surface), this.alongX)));
    return f;
  }
  // Left to right as the street reads it.
  private at(u: number, y: number, out: number): P3 {
    return [u, y - this.b.h / 2, this.side * (this.half + out)];
  }
  /** Which way along the wall is right, for someone who looks at it. */
  get right() {
    return this.alongX ? this.side : -this.side;
  }
  /** True where a blast's hole (src/wall-holes.ts) has taken this piece of the front. */
  gone(u0: number, u1: number, y0: number, y1: number) {
    return !!this.b.architecture?.holes?.some(
      (q) => Math.hypot(Math.max(u0 - q.u, 0, q.u - u1), Math.max(y0 - q.v, 0, q.v - y1)) < q.r * 1.12,
    );
  }
  /** A flat shape on the wall. */
  plate(surface: ArchitectureSurface, tint: string | RGB, points: [number, number][], out: number, shade = 1) {
    const us = points.map((p) => p[0]),
      ys = points.map((p) => p[1]);
    if (this.gone(Math.min(...us), Math.max(...us), Math.min(...ys), Math.max(...ys))) return;
    const c = shaded(typeof tint === "string" ? rgb(tint) : tint, shade),
      [foot, head] = [Math.min(...ys), Math.max(...ys)];
    this.on(surface).face(
      points.map(([u, y]) => this.at(u, y, out)),
      [0, 0, this.side],
      // Glass gives back the houses opposite below and the sky above.
      surface === "glass" ? ys.map((y) => shaded(c, 0.6 + (0.75 * (y - foot)) / (head - foot || 1))) : c,
      (p) => [p[0] / tile, p[1] / tile],
    );
  }
  /** Something with thickness: its front and its four edges. */
  panel(surface: ArchitectureSurface, tint: string, u0: number, u1: number, y0: number, y1: number, from: number, to: number, shade = 1) {
    if (this.gone(u0, u1, y0, y1)) return;
    const f = this.on(surface),
      c = shaded(rgb(tint), shade),
      quad = (points: [number, number, number][], n: P3, k: number, uv: (p: P3) => [number, number]) =>
        f.face(
          points.map(([u, y, o]) => this.at(u, y, o)),
          n,
          shaded(c, k),
          uv,
        );
    quad(
      [
        [u0, y0, to],
        [u1, y0, to],
        [u1, y1, to],
        [u0, y1, to],
      ],
      [0, 0, this.side],
      1,
      (p) => [p[0] / tile, p[1] / tile],
    );
    for (const [u, n] of [
      [u0, -1],
      [u1, 1],
    ])
      quad(
        [
          [u, y0, from],
          [u, y0, to],
          [u, y1, to],
          [u, y1, from],
        ],
        [n, 0, 0],
        0.86,
        (p) => [p[2] / tile, p[1] / tile],
      );
    for (const [y, n, k] of [
      [y0, -1, 0.6],
      [y1, 1, 1.08],
    ])
      quad(
        [
          [u0, y, from],
          [u1, y, from],
          [u1, y, to],
          [u0, y, to],
        ],
        [0, n, 0],
        k,
        (p) => [p[0] / tile, p[2] / tile],
      );
  }
  /** Any flat piece, seen from both sides: cloth, an awning, a bracket. */
  sheetOf(surface: ArchitectureSurface, tint: string, points: [u: number, y: number, out: number][], shade = 1) {
    const p = points.map((q) => this.at(...q)),
      a = p[1].map((v, i) => v - p[0][i]),
      b = p[p.length - 1].map((v, i) => v - p[0][i]),
      n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      l = Math.hypot(...n) || 1;
    for (const s of [1, -1])
      this.on(surface).face(p, n.map((v) => (v / l) * s) as P3, shaded(rgb(tint), shade * (n[1] * s < 0 ? 0.62 : 1)), (q) => [
        (q[0] + q[2]) / tile,
        (q[1] + q[2]) / tile,
      ]);
  }
  /** Painted capitals, their middle at (u, y), read from the street. */
  letters(
    text: string,
    u: number,
    y: number,
    high: number,
    width: number,
    tint: string,
    out: number,
    surface: ArchitectureSurface = "plaster",
  ) {
    const wide = letteringWidth(text),
      size = Math.min(high, width / wide),
      r = this.right;
    if (this.gone(u - (wide * size) / 2, u + (wide * size) / 2, y - size / 2, y + size / 2)) return;
    for (const stroke of letteringStrokes(text))
      this.plate(
        surface,
        tint,
        stroke.map(([a, b]) => [u + r * (a - wide / 2) * size, y + (b - 0.5) * size]),
        out,
      );
  }
}

const goods = ["#b98a4a", "#8a4a38", "#cfc4a4", "#5f7358", "#41566a", "#9a7a52"];
const box = (u0: number, u1: number, y0: number, y1: number): [number, number][] => [
  [u0, y0],
  [u1, y0],
  [u1, y1],
  [u0, y1],
];
const band = (from: number, to: number, n: number) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);

// A pointed or a round arch over a width, from its springing line.
function archOutline(u: number, wide: number, foot: number, spring: number, rise: number): [number, number][] {
  const over = band(1, -1, 10).map((t): [number, number] => [u + (t * wide) / 2, spring + rise * (1 - Math.abs(t) ** 1.7) ** 0.75]);
  return [[u - wide / 2, foot], [u + wide / 2, foot], ...over];
}

/** A sash window on a blind wall: glass, frame, lace, sill and head. */
function sashWindow(
  f: Front,
  p: FrontPalette,
  u: number,
  y: number,
  wide: number,
  tall: number,
  k: number,
  plain: boolean,
  broken: boolean,
) {
  const brick = p.wallSurface === "brick",
    l = u - wide / 2,
    r = u + wide / 2,
    top = y + tall;
  // The brick or stone round it stands proud, so that the glass lies back.
  for (const [a, b] of [
    [l - 0.13, l],
    [r, r + 0.13],
  ])
    f.panel(brick ? "brick" : "plaster", brick ? p.wall : p.trim, a, b, y, top, 0, 0.07, brick ? 1.12 : 1);
  f.plate(
    "glass",
    glassTint,
    [
      [l, y],
      [r, y],
      [r, top],
      [l, top],
    ],
    0.014,
    broken ? 0.3 : 0.8 + f.chance(k, 1) * 0.35,
  );
  if (broken) {
    // What a blast left of the panes, still in the putty.
    for (let i = 0; i < 6; i++) {
      const a = l + (i / 6) * wide,
        up = i % 2 ? y : top,
        way = i % 2 ? 1 : -1;
      f.plate(
        "glass",
        "#a9b8ba",
        [
          [a, up],
          [a + wide / 6, up],
          [a + wide * (0.04 + f.chance(k, 10 + i) * 0.1), up + way * tall * (0.08 + f.chance(k, 20 + i) * 0.22)],
        ],
        0.02,
      );
    }
  } else {
    // Lace looped back to either side, or a blind half down.
    const drawn = f.chance(k, 2);
    if (drawn < 0.62)
      for (const s of [-1, 1]) {
        const edge = s < 0 ? l : r;
        f.plate(
          "plaster",
          linen,
          [
            [edge, top],
            [edge - s * wide * 0.46, top],
            [edge - s * wide * 0.36, top - tall * 0.4],
            [edge - s * wide * 0.12, top - tall * 0.62],
            [edge - s * wide * 0.2, y],
            [edge, y],
          ],
          0.022,
          0.6,
        );
      }
    else if (drawn < 0.8)
      f.plate(
        "plaster",
        "#c9b98e",
        [
          [l, top - tall * (0.3 + f.chance(k, 3) * 0.4)],
          [r, top - tall * (0.3 + f.chance(k, 3) * 0.4)],
          [r, top],
          [l, top],
        ],
        0.022,
        0.75,
      );
  }
  const wood = (a: number, b: number, c: number, d: number, out = 0.04) => f.panel("wood", sash, a, b, c, d, 0.004, out);
  wood(l, l + 0.055, y, top);
  wood(r - 0.055, r, y, top);
  wood(l, r, top - 0.06, top);
  wood(l, r, y, y + 0.07);
  wood(u - 0.022, u + 0.022, y, top, 0.034);
  wood(l, r, y + tall * 0.6, y + tall * 0.6 + 0.05, 0.05);
  if (!plain) wood(l, r, y + tall * 0.3 - 0.015, y + tall * 0.3 + 0.015, 0.032);
  // Sill and head.
  f.panel("plaster", p.trim, l - 0.19, r + 0.19, y - 0.11, y, 0, 0.13);
  if (!plain) for (const s of [l - 0.08, r - 0.02]) f.panel("plaster", p.trim, s, s + 0.1, y - 0.22, y - 0.11, 0, 0.08, 0.9);
  if (brick) {
    // A flat arch of bricks on end, with its keystone.
    const n = plain ? 5 : 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n - 0.5) * (wide + 0.1),
        b = ((i + 1) / n - 0.5) * (wide + 0.1),
        splay = 1.14,
        key = i === (n - 1) / 2 && !plain;
      f.plate(
        key ? "plaster" : "brick",
        key ? p.trim : p.wall,
        [
          [u + a, top],
          [u + b, top],
          [u + b * splay, top + 0.25],
          [u + a * splay, top + 0.25],
        ],
        key ? 0.075 : 0.05,
        key ? 1 : 0.92 + (i % 2) * 0.3,
      );
    }
    f.panel("plaster", p.trim, l - 0.13, r + 0.13, top - 0.01, top + 0.012, 0, 0.055, 0.7);
  } else {
    f.panel("plaster", p.trim, l - 0.13, r + 0.13, top, top + 0.17, 0, 0.07);
    if (!plain) f.panel("plaster", p.trim, l - 0.22, r + 0.22, top + 0.17, top + 0.24, 0, 0.14, 1.05);
  }
}

/** A pair of louvred shutters folded back either side of an opening. */
export function shutters(f: Front, tint: string, u: number, y: number, wide: number, tall: number, k: number) {
  const leaf = Math.min(0.42, wide / 2);
  for (const s of [-1, 1]) {
    // Now and then one hangs crooked or has gone.
    if (f.chance(k, 30 + s) < 0.06) continue;
    const a = u + s * (wide / 2 + 0.14),
      b = a + s * leaf,
      l = Math.min(a, b),
      r = Math.max(a, b);
    f.panel("wood", tint, l, r, y, y + tall, 0.01, 0.045, 0.82);
    for (const [x0, x1, y0, y1] of [
      [l, l + 0.07, y, y + tall],
      [r - 0.07, r, y, y + tall],
      [l + 0.07, r - 0.07, y, y + 0.1],
      [l + 0.07, r - 0.07, y + tall * 0.48, y + tall * 0.48 + 0.09],
      [l + 0.07, r - 0.07, y + tall - 0.09, y + tall],
    ])
      f.panel("wood", tint, x0, x1, y0, y1, 0.045, 0.065);
    const slats = Math.round(tall / 0.085);
    for (let i = 1; i < slats; i++) {
      const at = y + (i / slats) * tall;
      if (at < y + 0.12 || at > y + tall - 0.12 || Math.abs(at - y - tall * 0.52) < 0.07) continue;
      f.plate(
        "wood",
        tint,
        [
          [l + 0.075, at],
          [r - 0.075, at],
          [r - 0.075, at + 0.05],
          [l + 0.075, at + 0.05],
        ],
        0.053,
        1.22,
      );
    }
  }
}

/** A panelled street door in its stone surround, with a fanlight and a step. */
function streetDoor(f: Front, p: FrontPalette, u: number, wide: number, tall: number, k: number, plain: boolean) {
  const l = u - wide / 2,
    r = u + wide / 2,
    light = plain ? 0 : 0.42,
    leaf = tall - light;
  for (const [a, b] of [
    [l - 0.17, l],
    [r, r + 0.17],
  ]) {
    f.panel("plaster", p.trim, a, b, 0, tall, 0, 0.09);
    if (!plain) f.panel("plaster", p.trim, a - 0.03, b + 0.03, 0, 0.24, 0, 0.12, 0.94);
  }
  f.panel("plaster", p.trim, l - 0.2, r + 0.2, tall, tall + 0.2, 0, 0.11);
  if (!plain) f.panel("plaster", p.trim, l - 0.3, r + 0.3, tall + 0.2, tall + 0.29, 0, 0.24, 1.05);
  f.plate(
    "wood",
    p.wood,
    [
      [l, 0],
      [r, 0],
      [r, leaf],
      [l, leaf],
    ],
    0.012,
    0.9,
  );
  const raised = (a: number, b: number, c: number, d: number) => {
    f.panel("wood", p.wood, a, b, c, d, 0.012, 0.03, 1.18);
    f.plate(
      "wood",
      p.wood,
      [
        [a + 0.05, c + 0.05],
        [b - 0.05, c + 0.05],
        [b - 0.05, d - 0.05],
        [a + 0.05, d - 0.05],
      ],
      0.034,
      0.78,
    );
  };
  for (const [a, b] of [
    [l + 0.07, u - 0.04],
    [u + 0.04, r - 0.07],
  ]) {
    raised(a, b, 0.16, leaf * 0.36);
    raised(a, b, leaf * 0.41, leaf - 0.1);
  }
  f.panel("wood", "#a08a52", u + (f.chance(k, 4) < 0.5 ? -0.1 : 0.06), u + (f.chance(k, 4) < 0.5 ? -0.06 : 0.1), 1.02, 1.1, 0.012, 0.09);
  if (light) {
    f.plate(
      "glass",
      glassTint,
      [
        [l, leaf + 0.05],
        [r, leaf + 0.05],
        [r, tall],
        [l, tall],
      ],
      0.01,
      0.9,
    );
    f.panel("wood", sash, l, r, leaf, leaf + 0.06, 0.004, 0.05);
    for (const t of [-0.25, 0, 0.25]) f.panel("wood", sash, u + t * wide - 0.015, u + t * wide + 0.015, leaf + 0.05, tall, 0.004, 0.028);
  }
  f.panel("plaster", "#9a9b93", l - 0.24, r + 0.24, -0.1, 0.13, 0, 0.34);
}

/** A shop: big panes over a panelled stall riser, a painted fascia and an awning. */
function shopFront(f: Front, p: FrontPalette, u0: number, u1: number, door: number, k: number) {
  const riser = 0.62,
    head = 2.36,
    sign = 2.86,
    [stripe, cream] = awnings[Math.floor(f.chance(k, 5) * awnings.length)];
  const paint = [p.wood, "#2f3d36", "#4a2a26", "#28344a"][Math.floor(f.chance(k, 6) * 4)];
  f.plate(
    "wood",
    paint,
    [
      [u0, 0],
      [u1, 0],
      [u1, sign],
      [u0, sign],
    ],
    0.012,
    0.8,
  );
  const edges = [u0, ...[-0.62, 0.62].map((t) => door + t), u1].sort((a, b) => a - b);
  for (const e of edges) f.panel("wood", paint, e - 0.08, e + 0.08, 0, head, 0.01, 0.1);
  for (let i = 0; i < 3; i++) {
    const a = edges[i] + 0.08,
      b = edges[i + 1] - 0.08,
      entry = i === 1;
    if (b - a < 0.2) continue;
    if (entry) {
      f.plate(
        "glass",
        glassTint,
        [
          [a + 0.1, 0.95],
          [b - 0.1, 0.95],
          [b - 0.1, head - 0.12],
          [a + 0.1, head - 0.12],
        ],
        0.03,
        0.9,
      );
      f.panel("wood", paint, a + 0.1, b - 0.1, 0.14, 0.82, 0.012, 0.034, 1.25);
      f.panel("wood", "#a08a52", a + 0.03, a + 0.07, 1, 1.24, 0.012, 0.08);
      continue;
    }
    f.panel("wood", paint, a + 0.06, b - 0.06, 0.12, riser - 0.1, 0.012, 0.03, 1.25);
    f.panel("wood", paint, a - 0.02, b + 0.02, riser - 0.06, riser, 0.01, 0.13, 1.1);
    f.plate(
      "glass",
      glassTint,
      [
        [a, riser],
        [b, riser],
        [b, head],
        [a, head],
      ],
      0.02,
      0.75 + f.chance(k, 40 + i) * 0.4,
    );
    // Goods on two shelves behind the glass, dim in the shade of the shop.
    for (const [row, y] of [riser + 0.03, riser + 0.62].entries()) {
      f.plate("wood", "#5a4632", box(a, b, y - 0.03, y), 0.024, 0.6);
      for (let j = 0, x = a + 0.1; j < 14 && x < b - 0.2; j++) {
        const n = 50 + i * 100 + row * 30 + j,
          wide = 0.07 + f.chance(k, n) * 0.17,
          high = 0.1 + f.chance(k, n + 1000) * 0.26;
        if (f.chance(k, n + 2000) < 0.8)
          f.plate(
            "plaster",
            goods[Math.floor(f.chance(k, n + 3000) * goods.length)],
            box(x, Math.min(b, x + wide), y, y + high),
            0.028,
            0.5,
          );
        x += wide + 0.02 + f.chance(k, n + 4000) * 0.08;
      }
    }
    for (const t of band(a, b, Math.max(1, Math.round((b - a) / 0.9))).slice(1, -1))
      f.panel("wood", paint, t - 0.02, t + 0.02, riser, head, 0.02, 0.05);
  }
  f.panel("wood", paint, u0 - 0.05, u1 + 0.05, head, sign, 0.01, 0.09, 1.05);
  f.panel("wood", paint, u0 - 0.12, u1 + 0.12, sign, sign + 0.09, 0, 0.22, 1.2);
  const words = trades[Math.floor(f.chance(k, 7) * trades.length)];
  f.letters(words, (u0 + u1) / 2, (head + sign) / 2, 0.27, (u1 - u0) * 0.8, "#e2cf98", 0.094);
  if (f.chance(k, 8) > 0.66) return;
  // The awning, let down over the pavement above a man's head.
  const strips = Math.max(4, Math.round((u1 - u0) / 0.34)),
    y0 = head + 0.02,
    y1 = 2.02,
    reach = 0.95;
  if (f.gone(u0, u1, y1, y0)) return;
  for (let i = 0; i < strips; i++) {
    const a = u0 + (i / strips) * (u1 - u0),
      b = u0 + ((i + 1) / strips) * (u1 - u0),
      tint = i % 2 ? cream : stripe;
    f.sheetOf("plaster", tint, [
      [a, y0, 0.1],
      [b, y0, 0.1],
      [b, y1, reach],
      [a, y1, reach],
    ]);
    f.sheetOf(
      "plaster",
      tint,
      [
        [a, y1, reach],
        [b, y1, reach],
        [b, y1 - 0.13, reach],
        [(a + b) / 2, y1 - 0.2, reach],
        [a, y1 - 0.13, reach],
      ],
      0.92,
    );
  }
}

/** A flag hung out from an upstairs window on its pole, slack in the heat. */
function hungFlag(f: Front, u: number, y: number) {
  if (f.gone(u - 0.1, u + 0.1, y - 0.2, y + 0.2)) return;
  const tip: [number, number] = [y + 0.85, 1.35];
  f.sheetOf("wood", "#5c4630", [
    [u - 0.02, y, 0],
    [u + 0.02, y, 0],
    [u + 0.02, tip[0], tip[1]],
    [u - 0.02, tip[0], tip[1]],
  ]);
  for (const [i, tint] of ["#25221f", "#d9a62e", "#a8322c"].entries()) {
    const a = 0.3 + i * 0.31,
      b = a + 0.31,
      along = (t: number): [number, number] => [y + (tip[0] - y) * (t / 1.35), t],
      drop = 0.95;
    const [ya, oa] = along(a),
      [yb, ob] = along(b);
    f.sheetOf("plaster", tint, [
      [u, ya, oa],
      [u, yb, ob],
      [u + 0.07, yb - drop, ob - 0.1],
      [u + 0.05, ya - drop, oa - 0.04],
    ]);
  }
}

function lampBracket(f: Front, u: number, y: number) {
  f.panel("wood", iron, u - 0.02, u + 0.02, y, y + 0.05, 0, 0.62);
  f.sheetOf("wood", iron, [
    [u, y - 0.42, 0.01],
    [u, y - 0.36, 0.01],
    [u, y, 0.5],
    [u, y - 0.06, 0.5],
  ]);
  f.panel("glass", "#d8cf9e", u - 0.09, u + 0.09, y - 0.38, y - 0.08, 0.44, 0.62, 1.1);
  f.panel("wood", iron, u - 0.13, u + 0.13, y - 0.08, y, 0.4, 0.66);
}

function rainPipe(f: Front, u: number, y0: number, y1: number) {
  f.panel("wood", "#545d5a", u - 0.05, u + 0.05, y0, y1, 0.02, 0.12);
  for (let y = y0 + 0.5; y < y1; y += 1.4) f.panel("wood", "#454d4a", u - 0.075, u + 0.075, y, y + 0.06, 0, 0.135);
}

/** The whole front of a house that cannot be entered (src/shell-house.ts). */
export function houseFront(b: Box, p: FrontPalette, sheet: Sheet, stage: number) {
  const a = b.architecture!,
    fa = a.facade!,
    f = new Front(b, a.exterior!, sheet),
    story = b.h / fa.stories,
    bay = f.length / fa.bays,
    brick = p.wallSurface === "brick",
    shop = !fa.back && fa.stories > 1 && f.chance(1) < 0.42,
    leaves = !fa.back && f.chance(2) < 0.5,
    paint = shutterPaint(p, f.chance(3));
  if (shop) shopFront(f, p, -f.length / 2 + 0.45, f.length / 2 - 0.45, -f.length / 2 + ((fa.door ?? 1) + 0.5) * bay, 100);
  for (let s = shop ? 1 : 0; s < fa.stories; s++)
    for (let i = 0; i < fa.bays; i++) {
      const u = -f.length / 2 + (i + 0.5) * bay,
        k = 10 + s * 10 + i;
      if (s === 0 && fa.door === i) {
        streetDoor(f, p, u, fa.back ? 0.95 : 1.1, 2.45, k, !!fa.back);
        continue;
      }
      const wide = fa.back ? 0.9 : 1.05,
        tall = fa.back ? 1.2 : s === fa.stories - 1 && fa.stories > 2 ? 1.3 : 1.6,
        y = s * story + story * 0.34;
      sashWindow(f, p, u, y, wide, tall, k, !!fa.back, stage > 0 && f.chance(k, 9) < 0.8);
      if (leaves && bay > 2.2) shutters(f, paint, u, y, wide, tall, k);
      if (!fa.back && s > 0 && f.chance(k, 6) < 0.16) {
        // A box of geraniums on the sill.
        f.panel("wood", "#6b5038", u - wide * 0.45, u + wide * 0.45, y, y + 0.16, 0.02, 0.2);
        for (let q = 0; q < 16; q++) {
          const bloom = q % 4 === 3,
            x = u + (f.chance(k, 60 + q) - 0.5) * wide * 0.84,
            o = 0.05 + f.chance(k, 80 + q) * 0.15,
            h = y + 0.16 + (bloom ? 0.1 : 0.02) + f.chance(k, 100 + q) * 0.08,
            r = bloom ? 0.035 : 0.075,
            lean = (f.chance(k, 120 + q) - 0.5) * 0.08;
          // A leaf hangs over the edge of the box; a bloom stands above them.
          f.sheetOf("plaster", bloom ? "#a5362b" : ["#4f6632", "#5f7539", "#43582d"][q % 3], [
            [x - r, h, o],
            [x + lean, h - r * 1.1, o + (bloom ? 0.02 : 0.09)],
            [x + r, h + lean * 0.4, o + 0.02],
            [x - lean, h + r * 1.1, o - 0.02],
          ]);
        }
      }
    }
  if (fa.back) {
    rainPipe(f, f.length / 2 - 0.3, 0.1, b.h - 0.1);
    return;
  }
  // Plinth, string courses and the eaves on their row of blocks.
  if (!shop) {
    f.panel("stone", "#5d6466", -f.length / 2, f.length / 2, -0.05, 0.52, 0, 0.05);
    f.panel("stone", "#6d7476", -f.length / 2, f.length / 2, 0.52, 0.58, 0, 0.075, 1.1);
  }
  for (let s = 1; s < fa.stories; s++) f.panel("plaster", p.trim, -f.length / 2, f.length / 2, s * story, s * story + 0.12, 0, 0.07);
  f.panel(brick ? "brick" : "plaster", brick ? p.wall : p.trim, -f.length / 2, f.length / 2, b.h - 0.42, b.h - 0.34, 0, 0.05);
  const blocks = Math.round(f.length / 0.42);
  for (let i = 0; i < blocks; i++) {
    const u = -f.length / 2 + ((i + 0.5) * f.length) / blocks;
    f.panel(brick ? "brick" : "plaster", brick ? p.wall : p.trim, u - 0.08, u + 0.08, b.h - 0.34, b.h - 0.14, 0, 0.12, 1.08);
  }
  f.panel("plaster", p.trim, -f.length / 2, f.length / 2, b.h - 0.14, b.h, 0, 0.18, 1.05);
  rainPipe(f, f.length / 2 - 0.12, 0.1, b.h - 0.2);
  if (f.chance(4) < 0.3) lampBracket(f, -f.length / 2 + 0.35, Math.min(b.h - 0.6, story + 0.05));
  if (f.chance(5) < 0.24) hungFlag(f, -f.length / 2 + bay * 1.5, story + story * 0.3);
}

/** Shutters beside a window you can climb through, hung from the sill's own box. */
export function openShutters(b: Box, p: FrontPalette, sheet: Sheet) {
  const a = b.architecture!;
  // One choice of shutters for a whole house.
  const house = houseNumber(b),
    city = inTown(b);
  if (city ? scatterHash(house, 1, 2, 62) > 0.55 : !["farm", "cottage", "school", "inn"].includes(a.building)) return;
  const f = new Front(b, a.exterior!, sheet);
  shutters(f, city ? shutterPaint(p, scatterHash(house, 3, 4, 62)) : p.wood, 0, b.h, f.length, 1.25, 3);
}

/** The tall windows of a church or a hall: leaded lights in a stone arch. */
export function tallWindows(b: Box, p: FrontPalette, sheet: Sheet, side: -1 | 1) {
  const fa = b.architecture!.facade!,
    f = new Front(b, side, sheet),
    outside = b.architecture!.exterior === side,
    bay = f.length / fa.bays,
    wide = Math.min(1.5, bay * 0.42),
    foot = b.h * 0.22,
    spring = foot + b.h * 0.42,
    rise = wide * 0.85;
  for (let i = 0; i < fa.bays; i++) {
    const u = -f.length / 2 + (i + 0.5) * bay;
    f.plate("stone", p.trim, archOutline(u, wide + 0.5, foot - 0.16, spring, rise + 0.24), 0.03, 1.02);
    f.plate("stone", p.trim, archOutline(u, wide + 0.2, foot - 0.02, spring, rise + 0.1), 0.05, 0.72);
    f.plate("glass", outside ? glassTint : "#dfe6d6", archOutline(u, wide, foot, spring, rise), 0.056, outside ? 0.85 : 1.15);
    f.panel("stone", p.trim, u - 0.045, u + 0.045, foot, spring + rise * 0.8, 0.05, 0.11);
    for (const y of band(foot, spring, 5).slice(1)) f.panel("iron", iron, u - wide / 2, u + wide / 2, y - 0.012, y + 0.012, 0.05, 0.07);
    for (const s of [-1, 1])
      f.panel("iron", iron, u + (s * wide) / 4 - 0.01, u + (s * wide) / 4 + 0.01, foot, spring + rise * 0.45, 0.05, 0.068);
    f.panel("stone", p.trim, u - wide / 2 - 0.32, u + wide / 2 + 0.32, foot - 0.28, foot - 0.12, 0, 0.16);
  }
}

const adverts = [
  ["CHOCOLAT", "EXTRA FIN"],
  ["SAVON", "DE MENAGE"],
  ["BIERE", "DE MONS"],
  ["CAFE", "TORREFIE"],
  ["CHICOREE", "PURE"],
  ["TABAC", "& CIGARES"],
];
/** An old advertisement painted on the blank end of a terrace, half gone with the weather. */
function paintedWall(b: Box, sheet: Sheet) {
  const f = new Front(b, b.architecture!.exterior!, sheet),
    [big, small] = adverts[Math.floor(f.chance(1) * adverts.length)],
    ground = ["#5a6b78", "#94714a", "#7f5648", "#5c6f60"][Math.floor(f.chance(2) * 4)],
    wide = f.length - 0.5,
    cream = "#d8cfb4",
    foot = b.h * 0.12,
    head = b.h * 0.92;
  // The ground colour, in patches where the rain has thinned it.
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 3; j++) {
      const u = (i / 8 - 0.5) * wide,
        y = foot + ((head - foot) * j) / 3;
      f.plate("plaster", ground, box(u, u + wide / 8, y, y + (head - foot) / 3), 0.012, 0.88 + f.chance(i, j) * 0.2);
    }
  for (const y of [foot + 0.08, head - 0.14]) f.plate("plaster", cream, box(-wide / 2 + 0.1, wide / 2 - 0.1, y, y + 0.05), 0.018, 0.85);
  f.letters(big, 0, foot + (head - foot) * 0.62, 0.8, wide * 0.86, cream, 0.018);
  f.letters(small, 0, foot + (head - foot) * 0.27, 0.4, wide * 0.66, cream, 0.018);
}

// Paper and paint of about 1910, faded: [paper, its stripe, the boards below].
const papers = [
  ["#a9a184", "#8f8a6b", "#5b5140"],
  ["#9b8672", "#a6654f", "#54402f"],
  ["#8d9a8c", "#74856f", "#4a5247"],
  ["#a8946a", "#8d7446", "#5c4a34"],
  ["#93a0a4", "#76878e", "#46525a"],
  ["#b09a8a", "#93735f", "#61493a"],
];
/**
 * The inside of a wall of a house you can enter: boards to the waist, paper to
 * the picture rail, distemper above, and what the family hung there.
 */
function roomWall(b: Box, side: -1 | 1, sheet: Sheet) {
  const a = b.architecture!,
    f = new Front(b, side, sheet),
    house = houseNumber(b),
    [paper, stripe, boards] = papers[(house + a.level * 5) % papers.length],
    // Heads hang from the ceiling; everything else stands on the floor.
    lift = a.wallRow === 2 ? kitStory - b.h : 0,
    waist = 0.92,
    rail = 2.5,
    half = f.length / 2,
    thick = Math.min(b.w, b.d),
    // Finer where a blast has torn the paper, so that the tear follows the hole.
    rows = a.holes?.length ? 5 : 1;
  const cover = (from: number, to: number, out: number, n: number, tints: string[]) => {
    const y0 = Math.max(0, from - lift),
      y1 = Math.min(b.h, to - lift);
    if (y1 - y0 < 0.02) return;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < rows; j++) {
        const y = (k: number) => y0 + ((y1 - y0) * k) / rows;
        f.plate("plaster", tints[i % tints.length], box(-half + (i / n) * f.length, -half + ((i + 1) / n) * f.length, y(j), y(j + 1)), out);
      }
  };
  const along = (y: number, high: number, out: number, tint: string, shade = 1) => {
    if (y - lift < 0 || y + high - lift > b.h) return;
    f.plate("wood", tint, box(-half, half, y - lift, y + high - lift), out, shade);
    f.sheetOf(
      "wood",
      tint,
      [
        [-half, y + high - lift, 0],
        [half, y + high - lift, 0],
        [half, y + high - lift, out],
        [-half, y + high - lift, out],
      ],
      shade * 1.15,
    );
  };
  const panes = Math.max(1, Math.round(f.length / 1.1));
  cover(0, waist, 0.004, panes, [boards]);
  cover(waist, rail, 0.004, panes, [paper]);
  // The stripes run on from panel to panel, a thin one beside a thick.
  const lines = Math.max(1, Math.round(f.length / 0.27)),
    y0 = Math.max(0, waist - lift),
    y1 = Math.min(b.h, rail - lift);
  if (y1 - y0 > 0.02)
    for (let i = 0; i < lines; i++) {
      const u = -half + ((i + 0.5) / lines) * f.length;
      for (const [from, to] of [
        [-0.05, 0.015],
        [0.035, 0.05],
      ])
        f.plate("plaster", stripe, box(u + from, u + to, y0, y1), 0.007);
    }
  cover(rail, kitStory, 0.004, panes, ["#c4bca4"]);
  along(0, 0.16, 0.03, boards, 0.8);
  along(waist - 0.06, 0.07, 0.035, boards, 0.95);
  along(rail, 0.05, 0.03, boards, 0.9);
  if (a.exterior === undefined && side > 0) {
    // The lining of a doorway: its two posts and the board under its head.
    for (const u of [-half - 0.004, half + 0.004])
      f.sheetOf("wood", boards, [
        [u, 0, 0.03],
        [u, b.h, 0.03],
        [u, b.h, -thick - 0.03],
        [u, 0, -thick - 0.03],
      ]);
    if (a.wallRow === 2)
      f.sheetOf("wood", boards, [
        [-half, -0.004, 0.03],
        [half, -0.004, 0.03],
        [half, -0.004, -thick - 0.03],
        [-half, -0.004, -thick - 0.03],
      ]);
  }
  if (a.wallRow !== 0 || b.h < 2 || f.length < 0.9) return;
  // Pictures, each on its cord from the rail.
  const places = f.length > 2.6 ? [-f.length * 0.26, f.length * 0.24] : [0];
  for (const [i, u] of places.entries()) {
    const kind = f.chance(20, i);
    if (kind > 0.62) continue;
    const wide = kind < 0.12 ? 0.3 : 0.42 + f.chance(21, i) * 0.26,
      tall = kind < 0.12 ? 0.42 : 0.34 + f.chance(22, i) * 0.2,
      y = 1.72 - tall / 2;
    if (f.gone(u - wide / 2, u + wide / 2, y, y + tall + 0.4)) continue;
    if (kind < 0.12) {
      f.panel("wood", "#4e3c2b", u - 0.025, u + 0.025, y, y + tall, 0.005, 0.03);
      f.panel("wood", "#4e3c2b", u - 0.13, u + 0.13, y + tall * 0.62, y + tall * 0.62 + 0.05, 0.005, 0.032);
      continue;
    }
    for (const s of [-1, 1])
      if (b.h > rail)
        f.plate(
          "wood",
          "#2f2a22",
          [
            [u + s * wide * 0.4, y + tall],
            [u + s * wide * 0.4 + 0.008, y + tall],
            [u + 0.004, rail],
            [u - 0.004, rail],
          ],
          0.012,
        );
    f.panel("wood", kind < 0.4 ? "#4a3624" : "#8a713d", u - wide / 2, u + wide / 2, y, y + tall, 0.005, 0.035);
    const m = 0.045,
      l = u - wide / 2 + m,
      r = u + wide / 2 - m,
      foot = y + m,
      head = y + tall - m,
      hill = foot + (head - foot) * (0.35 + f.chance(23, i) * 0.2);
    // A brown landscape, or somebody's grandfather.
    f.plate("plaster", kind < 0.4 ? "#8f8f7c" : "#6a5a44", box(l, r, foot, head), 0.037);
    if (kind < 0.4)
      f.plate(
        "plaster",
        "#5c5a3e",
        [
          [l, foot],
          [r, foot],
          [r, hill - 0.03],
          [u + 0.05, hill + 0.04],
          [l, hill],
        ],
        0.039,
      );
    else {
      f.plate("plaster", "#2f2c27", archOutline(u, wide * 0.5, foot, foot + tall * 0.2, tall * 0.18), 0.039);
      f.plate("plaster", "#b59a7c", archOutline(u, wide * 0.22, foot + tall * 0.36, foot + tall * 0.52, tall * 0.1), 0.041);
    }
  }
}

/** Where the board over a door hangs, from the wall's foot: below the capture buildings' porch canopies. */
export const signHeight = (b: Box) => b.h * (b.landmark ? 0.2 : 0.57);

/** Everything drawn by hand on a house's wall. */
export function dressWall(b: Box, p: FrontPalette, sheet: Sheet, stage: number) {
  const a = b.architecture!;
  if (a.facade?.arched) for (const side of [-1, 1] as const) tallWindows(b, p, sheet, side);
  else if (a.facade && a.exterior) houseFront(b, p, sheet, stage);
  if (a.opening === "window" && b.h <= 1.01 && a.exterior && !a.mansard) openShutters(b, p, sheet);
  // The upper storey of a terrace's end wall is two panels: the picture has one of them.
  if (inTown(b) && a.exterior && a.wallRow === 0 && a.level === 1 && !a.opening && !a.facade && b.id?.includes("-party-"))
    if (b.id.endsWith(houseNumber(b) % 2 ? "-a" : "-b") && scatterHash(houseNumber(b), 5, 6, 63) < 0.7) paintedWall(b, sheet);
  if (inTown(b) && !a.ruin && b.id?.startsWith("row-") && a.gableSlope === undefined)
    for (const side of [-1, 1] as const) if (side !== a.exterior) roomWall(b, side, sheet);
  if (a.sign)
    for (const side of a.signBothSides ? ([-1, 1] as const) : [a.exterior ?? -1]) {
      const f = new Front(b, side, sheet);
      f.letters(a.sign, 0, signHeight(b), 0.25, f.length - 0.34, "#e2d7bb", 0.062);
    }
}
