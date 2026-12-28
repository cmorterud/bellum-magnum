// What the depot's buildings and stores are put together from: a plot of
// ground to build on, facing any way, and the parts that many of them share
// (weatherboards, windows, doors, spoked wheels). See src/camp-buildings.ts
// and src/camp-stores.ts.
import type { ArchitectureSurface } from "./architecture-geometry";
import { grainOf, type Joinery, type P3 } from "./joinery";

export const campPaint = {
  creosote: ["#7a5f43", "#725839", "#82674a", "#6c5337"],
  green: ["#6c7a5c", "#657356", "#738263", "#5f6d50"],
  plank: ["#a98e66", "#9d8259", "#b39870", "#95794f"],
  old: ["#8c7350", "#7e6645", "#957b57"],
  post: "#6f5637",
  dark: "#54412b",
  cream: "#e6dcc0",
  white: "#e9e4d5",
  ink: "#2a2a24",
  red: "#b3372c",
  iron: "#7b807a",
  black: "#3c3e3b",
  felt: ["#5f645a", "#585d54", "#656a60"],
  canvas: ["#d6cba8", "#cdc19c", "#dcd2b1", "#c9bd97"],
  sheet: ["#707759", "#687052", "#787f61"],
  service: "#6f7355",
  rope: "#c9b283",
  bed: "#a39b88",
} as const;
export const pick = (list: readonly string[], n: number) => list[Math.floor(grainOf(n) * list.length)];

/** A plot with its own right, up and front. Turned by 0 it faces +z; by a quarter, +x. */
export class Plot {
  private c: number;
  private s: number;
  constructor(
    readonly j: Joinery,
    readonly x: number,
    readonly y: number,
    readonly z: number,
    readonly yaw = 0,
  ) {
    this.c = Math.cos(yaw);
    this.s = Math.sin(yaw);
  }
  at(right: number, up: number, front: number): P3 {
    return [this.x + right * this.c + front * this.s, this.y + up, this.z - right * this.s + front * this.c];
  }
  box(surface: ArchitectureSurface, right: number, up: number, front: number, w: number, h: number, d: number, tint: string, turn = 0) {
    const p = this.at(right, up, front);
    this.j.box(surface, p[0], p[1], p[2], w, h, d, tint, this.yaw + turn);
  }
  beam(surface: ArchitectureSurface, a: P3, b: P3, wide: number, deep: number, tint: string) {
    this.j.beam(surface, this.at(...a), this.at(...b), wide, deep, tint);
  }
  round(surface: ArchitectureSurface, a: P3, b: P3, r: number, tint: string, r1 = r, sides = 7, caps = true) {
    this.j.round(surface, this.at(...a), this.at(...b), r, tint, r1, sides, caps);
  }
  face(surface: ArchitectureSurface, corners: P3[], tint: string, inside: P3, along?: P3) {
    const o = this.at(0, 0, 0),
      way = along && this.at(...along);
    this.j.face(
      surface,
      corners.map((p) => this.at(...p)),
      tint,
      this.at(...inside),
      way && [way[0] - o[0], way[1] - o[1], way[2] - o[2]],
    );
  }
  sheet(surface: ArchitectureSurface, corners: P3[], tint: string) {
    this.j.sheetOf(
      surface,
      corners.map((p) => this.at(...p)),
      tint,
    );
  }
  letters(text: string, right: number, up: number, front: number, high: number, width: number, tint: string, turn = 0) {
    this.j.letters(text, this.at(right, up, front), this.yaw + turn, high, width, tint);
  }
}

/** Lapped boards on the wall from `a` to `b` (right, front), seen from the side away from the middle of the plot. `gable` adds the boards of a pitched end. */
export function weatherboards(
  p: Plot,
  a: [number, number],
  b: [number, number],
  foot: number,
  h: number,
  tints: readonly string[],
  gable = 0,
) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]),
    ux = (b[0] - a[0]) / length,
    uz = (b[1] - a[1]) / length;
  let nx = uz,
    nz = -ux;
  if (nx * (a[0] + b[0]) + nz * (a[1] + b[1]) < 0) [nx, nz] = [-nx, -nz];
  const course = 0.23,
    rows = Math.round((h + gable) / course),
    salt = Math.round(p.x * 7 + p.z * 3 + a[0] * 11 + b[1] * 5);
  for (let r = 0; r < rows; r++) {
    const y0 = foot + r * course,
      y1 = y0 + course,
      over = Math.max(0, y0 + course / 2 - foot - h),
      cut = gable ? (over / gable) * (length / 2) : 0;
    for (let u = cut - grainOf(salt + r) * 2.4, k = 0; u < length - cut; k++) {
      const to = u + 2.6 + grainOf(salt + r * 13 + k) * 1.2,
        s = Math.max(cut, u),
        e = Math.min(length - cut, to);
      if (e - s > 0.03) {
        const point = (t: number, y: number, out: number): P3 => [a[0] + ux * t + nx * out, y, a[1] + uz * t + nz * out],
          inside = point((s + e) / 2, y0 + 0.4, -1),
          tint = pick(tints, salt + r * 5 + k * 3);
        // Each board leans out over the one below, with its lower edge in sight.
        p.face(
          "wood",
          [point(s + 0.005, y0, 0.035), point(e - 0.005, y0, 0.035), point(e - 0.005, y1, 0.008), point(s + 0.005, y1, 0.008)],
          tint,
          inside,
          [ux, 0, uz],
        );
        p.face("wood", [point(s, y0, 0), point(e, y0, 0), point(e, y0, 0.035), point(s, y0, 0.035)], campPaint.dark, point(s, y0 + 1, 0));
      }
      u = to;
    }
  }
}

/** A sash window in a painted frame, `out` from the middle of the plot along one of its four sides. */
export function window(p: Plot, right: number, up: number, front: number, side: "front" | "back" | "left" | "right", w = 0.9, h = 0.95) {
  const turn = { front: 0, right: Math.PI / 2, back: Math.PI, left: -Math.PI / 2 }[side],
    at = p.at(right, up, front),
    q = new Plot(p.j, at[0], at[1], at[2], p.yaw + turn),
    bar = campPaint.cream;
  q.face(
    "glass",
    [
      [-w / 2, 0, 0.05],
      [w / 2, 0, 0.05],
      [w / 2, h, 0.05],
      [-w / 2, h, 0.05],
    ],
    "#8b9a9c",
    [0, 0, -1],
  );
  for (const s of [-1, 1]) q.box("wood", (s * w) / 2, -0.05, 0.05, 0.09, h + 0.1, 0.09, bar);
  q.box("wood", 0, h, 0.06, w + 0.2, 0.1, 0.12, bar);
  q.box("wood", 0, -0.1, 0.08, w + 0.24, 0.08, 0.18, bar);
  q.box("wood", 0, 0, 0.06, 0.035, h, 0.03, bar);
  for (const v of [0.34, 0.68]) q.box("wood", 0, h * v, 0.06, w, 0.03, 0.03, bar);
}

/** A ledged plank door in a frame, with a step before it. */
export function door(p: Plot, right: number, up: number, front: number, side: "front" | "back" | "left" | "right", tint: string, open = 0) {
  const turn = { front: 0, right: Math.PI / 2, back: Math.PI, left: -Math.PI / 2 }[side],
    at = p.at(right, up, front),
    q = new Plot(p.j, at[0], at[1], at[2], p.yaw + turn);
  if (open)
    q.face(
      "wood",
      [
        [-0.5, 0, 0.045],
        [0.5, 0, 0.045],
        [0.5, 2, 0.045],
        [-0.5, 2, 0.045],
      ],
      "#1d1a16",
      [0, 1, -1],
    );
  const hinge = q.at(-0.5, 0, 0.06),
    leaf = new Plot(p.j, hinge[0], hinge[1], hinge[2], q.yaw - open);
  for (let i = 0; i < 5; i++) leaf.box("wood", 0.1 + i * 0.2, 0.02, 0, 0.19, 1.96, 0.045, tint);
  for (const y of [0.3, 1.55]) leaf.box("wood", 0.5, y, 0.035, 0.96, 0.13, 0.03, tint);
  leaf.box("iron", 0.88, 1, 0.045, 0.05, 0.14, 0.05, campPaint.black);
  for (const s of [-1, 1]) q.box("wood", s * 0.57, 0, 0.05, 0.12, 2.08, 0.1, campPaint.cream);
  q.box("wood", 0, 2.02, 0.05, 1.26, 0.12, 0.1, campPaint.cream);
  q.box("wood", 0, -up, 0.45, 1.3, Math.max(0.12, up - 0.12), 0.7, pick(campPaint.old, at[0]));
}

/** A spoked cart wheel standing on the ground, its axle along the plot's right. */
export function cartwheel(p: Plot, right: number, front: number, r: number, tint: string = campPaint.old[0], foot = 0) {
  const n = 14,
    tyre = 0.07,
    felloe = 0.09;
  const ring = (radius: number, i: number, out: number): P3 => {
    const t = (i / n) * Math.PI * 2;
    return [right + out, foot + r + Math.sin(t) * radius, front + Math.cos(t) * radius];
  };
  for (let i = 0; i < n; i++) {
    const middle: P3 = ring(r - felloe / 2, i + 0.5, 0);
    p.face(
      "iron",
      [ring(r, i, -tyre / 2), ring(r, i + 1, -tyre / 2), ring(r, i + 1, tyre / 2), ring(r, i, tyre / 2)],
      campPaint.black,
      middle,
    );
    p.face(
      "wood",
      [
        ring(r - felloe, i, -tyre / 2),
        ring(r - felloe, i + 1, -tyre / 2),
        ring(r - felloe, i + 1, tyre / 2),
        ring(r - felloe, i, tyre / 2),
      ],
      tint,
      middle,
    );
    for (const s of [-1, 1])
      p.face(
        "wood",
        [
          ring(r, i, (s * tyre) / 2),
          ring(r, i + 1, (s * tyre) / 2),
          ring(r - felloe, i + 1, (s * tyre) / 2),
          ring(r - felloe, i, (s * tyre) / 2),
        ],
        tint,
        middle,
      );
  }
  for (let i = 0; i < n; i += 1.4) p.round("wood", ring(0.08, i, 0), ring(r - felloe * 0.8, i, 0), 0.022, tint, 0.022, 4, false);
  p.round("wood", [right - 0.12, foot + r, front], [right + 0.12, foot + r, front], 0.09, tint, 0.09, 8);
}

/** A rough sawn box for stores, its lid battened. */
export function crate(p: Plot, right: number, up: number, front: number, w: number, h: number, d: number, n: number, turn = 0) {
  const tint = pick(campPaint.plank, n);
  p.box("wood", right, up, front, w, h, d, tint, turn);
  for (const s of [-1, 1]) {
    const c = Math.cos(turn),
      t = Math.sin(turn),
      o = s * w * 0.34;
    p.box("wood", right + o * c, up - 0.005, front - o * t, 0.08, h + 0.03, d + 0.03, pick(campPaint.old, n + s), turn);
  }
}

/** Red fire buckets on a rail between two posts. */
export function buckets(p: Plot, right: number, front: number, count = 4) {
  const wide = count * 0.36 + 0.1;
  for (const s of [-1, 1]) p.box("wood", right + (s * wide) / 2, 0, front, 0.09, 1.35, 0.09, campPaint.post);
  p.box("wood", right, 1.24, front, wide + 0.2, 0.1, 0.07, campPaint.post);
  for (let k = 0; k < count; k++) {
    const x = right + (k - (count - 1) / 2) * 0.36;
    p.round("iron", [x, 0.82, front], [x, 1.12, front], 0.1, campPaint.red, 0.14, 8);
  }
}
