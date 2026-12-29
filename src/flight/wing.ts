// A biplane's wing as solid shape: doped cloth hanging a little between its
// ribs, the sewn tape over each rib, the spars showing through, the gap in
// front of the ailerons, and the markings painted on the cloth itself.
// `fine` is for whoever is near enough to touch it; the plain one has the
// same outline with a third of the triangles, for machines farther off.
import { tint, type P3, type Shape, type Tint } from "./shape";

export interface Wing {
  x0: number;
  x1: number;
  /** Height at the middle, front edge, and depth from front to back. */
  y: number;
  z: number;
  chord: number;
  /** Metres up for each metre out. */
  rise?: number;
  /** How far in from the end the rounding starts. */
  tip?: number;
  top: Tint;
  under: Tint;
  /** Metres between ribs. */
  rib?: number;
  /** From where to where, out from the middle, the aileron runs. */
  aileron?: readonly [number, number];
  /** The back edge is a wire that the cloth has pulled in between the ribs. */
  wired?: boolean;
  /** The side people are near enough to see the stitching on. */
  sewn?: "top" | "under";
}

const nearStations = [0, 0.045, 0.12, 0.145, 0.28, 0.48, 0.715, 0.735, 1],
  farStations = [0, 0.06, 0.25, 0.5, 0.725, 1];
const profile = [0, 0.06, 0.2, 0.42, 0.7, 1],
  camber = [0.012, 0.062, 0.092, 0.086, 0.052, 0.006],
  belly = [-0.012, -0.022, -0.012, 0.002, 0.004, -0.004];
/** A smooth line through a table of heights along the chord. */
function through(table: readonly number[], f: number) {
  let i = 0;
  while (i < profile.length - 2 && f > profile[i + 1]) i++;
  const slope = (j: number) => {
    const a = Math.max(0, j - 1),
      b = Math.min(profile.length - 1, j + 1);
    return (table[b] - table[a]) / (profile[b] - profile[a]);
  };
  const w = profile[i + 1] - profile[i],
    t = (f - profile[i]) / w,
    q = t * t,
    c = q * t;
  return (2 * c - 3 * q + 1) * table[i] + (c - 2 * q + t) * w * slope(i) + (3 * q - 2 * c) * table[i + 1] + (c - q) * w * slope(i + 1);
}
const noise = (n: number) => {
  const s = Math.sin(n * 12.9898 + 4.1) * 43758.5453;
  return s - Math.floor(s);
};
const times = (c: Tint, k: number): Tint => [c[0] * k, c[1] * k, c[2] * k];

/** Half the width of the tape over a rib, and of the dark line down each side of it. */
const tape = 0.02,
  seam = 0.006;
const bays = (w: Wing) => Math.max(2, Math.round((w.x1 - w.x0) / (w.rib ?? 0.36)));

/** The cloth's surface: `f` from the front edge (0) to the back (1); `lift` stands off it. */
function onWing(w: Wing, x: number, f: number, over: boolean, lift = 0, sag = 0): P3 {
  // Rounded tips: the front and back edges draw together over the last of the span.
  const far = Math.max(Math.abs(w.x0), Math.abs(w.x1)) - Math.abs(x),
    t = Math.min(1, Math.max(0, (far + 0.006) / (w.tip ?? 0.9))),
    e = Math.sqrt(1 - (1 - t) ** 2),
    mid = 0.42,
    // Pulled in between ribs along a wire back edge.
    back = w.wired && f === 1 ? 1 - sag * 0.045 : f,
    along = mid + (back - mid) * (0.22 + 0.78 * e),
    thick = w.chord * (0.4 + 0.6 * e),
    dip = sag * 0.0085 * Math.sin(Math.PI * Math.min(1, f * 1.05)) * thick;
  return [
    x,
    w.y + Math.abs(x) * (w.rise ?? 0) + through(over ? camber : belly, f) * thick + (over ? lift - dip : dip - lift),
    w.z + along * w.chord,
  ];
}

export function wing(s: Shape, w: Wing, fine = true) {
  const n = bays(w),
    bay = (w.x1 - w.x0) / n,
    stations = fine ? nearStations : farStations;
  // Strips across the span: where each starts, what it is, and how far the cloth hangs there.
  type Strip = { x: number; kind: "tape" | "seam" | "cloth"; rib: number; sag: number };
  const strips: Strip[] = [];
  for (let i = 0; i < n; i++) {
    const x = w.x0 + bay * i;
    if (!fine) {
      strips.push({ x, kind: "cloth", rib: i, sag: (i % 2) * 0.5 });
      continue;
    }
    strips.push(
      { x: i ? x - tape : x, kind: "tape", rib: i, sag: 0 },
      { x: x + tape, kind: "seam", rib: i, sag: 0 },
      { x: x + tape + seam, kind: "cloth", rib: i, sag: 0.12 },
      { x: x + bay / 2, kind: "cloth", rib: i, sag: 1 },
      { x: x + bay - tape - seam, kind: "seam", rib: i, sag: 0.12 },
    );
  }
  const end = { x: w.x1, kind: "tape", rib: n, sag: 0 } as Strip;
  if (fine) strips.push({ ...end, x: w.x1 - tape });
  strips.push(end);
  const hinged = (a: number, b: number) => {
    const x = Math.abs((a + b) / 2);
    return !!w.aileron && x > w.aileron[0] && x < w.aileron[1];
  };
  for (let i = 0; i + 1 < strips.length; i++) {
    const a = strips[i],
      b = strips[i + 1],
      // No two panels took the dope alike.
      own = 0.95 + noise(a.rib * 3.7 + w.y) * 0.1;
    for (const over of [true, false]) {
      const base = over ? w.top : w.under;
      for (let k = 0; k + 1 < stations.length; k++) {
        const f0 = stations[k],
          f1 = stations[k + 1],
          gap = fine && k === nearStations.length - 3,
          p = [
            onWing(w, a.x, f0, over, 0, a.sag),
            onWing(w, b.x, f0, over, 0, b.sag),
            onWing(w, b.x, f1, over, 0, b.sag),
            onWing(w, a.x, f1, over, 0, a.sag),
          ] as const;
        // How it leans, front to back and from the rib down into the hollow.
        const u: P3 = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]],
          v: P3 = [p[3][0] - p[0][0], p[3][1] - p[0][1], p[3][2] - p[0][2]],
          c: P3 = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]],
          l = (Math.hypot(...c) || 1) * (c[1] < 0 === over ? -1 : 1),
          m: P3 = [c[0] / l, c[1] / l, c[2] / l];
        // Darker in the hollow, lighter over the spars and the front edge, oily and trodden at the back.
        const shade = (q: Strip, f: number) => {
          if (gap) return hinged(a.x, b.x) ? 0.2 : a.kind === "cloth" ? 1.12 : 1.2;
          // From below the light comes through the cloth and the ribs stand dark against it.
          if (!over && a.kind !== "cloth") return 0.62;
          if (a.kind === "seam") return 0.45;
          if (a.kind === "tape") return 1.3 - f * 0.12;
          if (fine && k === 2) return 1.16;
          return own * (1.08 - q.sag * 0.26) * (f < 0.05 ? 1.2 : f === 1 ? 0.8 : 1);
        };
        const i0 = s.vertex(p[0], m, times(base, shade(a, f0)));
        s.vertex(p[1], m, times(base, shade(b, f0)));
        s.vertex(p[2], m, times(base, shade(b, f1)));
        s.vertex(p[3], m, times(base, shade(a, f1)));
        if (over) s.indices.push(i0, i0 + 2, i0 + 1, i0, i0 + 3, i0 + 2);
        else s.indices.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
      }
    }
  }
  if (!fine) return;
  if (w.sewn) {
    const over = w.sewn === "top",
      thread = times(over ? w.top : w.under, 0.34);
    for (let i = 1; i < n; i++) {
      const x = w.x0 + bay * i;
      // The cord that ties the cloth to the rib, a hand apart; and half a rib between, at the front.
      for (let f = 0.1; f < 0.97; f += 0.11 / w.chord) patch(s, w, x - 0.012, x + 0.012, f, f + 0.006 / w.chord, over, 0.003, thread, [f]);
    }
    for (let i = 0; i < n; i++) {
      const x = w.x0 + bay * (i + 0.5);
      patch(s, w, x - 0.013, x + 0.013, 0.012, 0.12, over, 0.004, times(over ? w.top : w.under, 1.16), [0.012, 0.045]);
      if (noise(i * 5.3 + w.y * 7) > 0.7) mend(s, w, x, 0.3 + noise(i * 2.9) * 0.32, over);
      // Where two widths of cloth are joined, a line of running stitch.
      else if (i % 2)
        for (let f = 0.17; f < 0.7; f += 0.05 / w.chord) patch(s, w, x - 0.003, x + 0.003, f, f + 0.03 / w.chord, over, 0.004, thread, [f]);
    }
  }
  if (!w.aileron) return;
  // The ends of each aileron, its hinges, and the horn its cable pulls on.
  const dark = times(w.top, 0.2),
    steel = tint("#4b4d4c");
  for (const side of [-1, 1]) {
    for (const out of w.aileron)
      for (const over of [true, false]) {
        const x = side * out;
        patch(s, w, x - 0.011, x + 0.011, 0.72, 1, over, 0.004, dark, [0.72, 0.86]);
      }
    const [a, b] = w.aileron;
    for (const k of [0.08, 0.5, 0.92]) {
      const at = onWing(w, side * (a + (b - a) * k), 0.725, true, 0.006);
      s.box(at[0], at[1], at[2], 0.05, 0.014, 0.1, steel);
    }
    for (const over of [true, false]) {
      const at = onWing(w, side * (a + (b - a) * 0.36), 0.77, over, 0);
      s.tube(at, [at[0], at[1] + (over ? 0.13 : -0.13), at[2] - 0.02], 0.014, steel, 5, 0.007);
    }
  }
}

/** A piece laid on the cloth, bent with it at each of `cuts` along the chord. */
function patch(
  s: Shape,
  w: Wing,
  x0: number,
  x1: number,
  f0: number,
  f1: number,
  over: boolean,
  lift: number,
  color: Tint,
  cuts: readonly number[] = [f0, ...nearStations.filter((f) => f > f0 + 0.01 && f < f1 - 0.01)],
) {
  const n: P3 = [0, over ? 1 : -1, 0];
  cuts.forEach((f, i) => {
    const g = cuts[i + 1] ?? f1,
      a = onWing(w, x0, f, over, lift),
      b = onWing(w, x1, f, over, lift),
      c = onWing(w, x1, g, over, lift),
      d = onWing(w, x0, g, over, lift);
    if (over) s.quad(d, c, b, a, color, n);
    else s.quad(a, b, c, d, color, n);
  });
}

/** A hole somebody has sewn a square of new cloth over. */
function mend(s: Shape, w: Wing, x: number, f: number, over: boolean) {
  const cloth = over ? w.top : w.under,
    half = 0.05,
    deep = 0.055 / w.chord,
    put = (grow: number, lift: number, k: number) =>
      patch(s, w, x - half - grow, x + half + grow, f - deep - grow / w.chord, f + deep + grow / w.chord, over, lift, times(cloth, k), [
        f - deep - grow / w.chord,
        f,
      ]);
  put(0.006, 0.006, 0.45);
  put(0, 0.008, 1.22);
}

/** Boards to tread on where the wing meets the body, with battens across them. */
export function treads(s: Shape, w: Wing, x0: number, x1: number) {
  const board = tint("#6a5238"),
    batten = tint("#a98a5d");
  for (const side of [-1, 1]) {
    const a = Math.min(side * x0, side * x1),
      b = Math.max(side * x0, side * x1);
    patch(s, w, a, b, 0.2, 0.94, true, 0.008, board);
    for (let f = 0.26; f < 0.93; f += 0.1) {
      const at = onWing(w, (a + b) / 2, f, true, 0.014);
      s.box(at[0], at[1], at[2], b - a - 0.03, 0.02, 0.035, batten);
    }
  }
}

/** Paint follows the cloth: the ribs show through whatever is painted over them. */
const painted = (w: Wing, x: number) => {
  const bay = (w.x1 - w.x0) / bays(w),
    off = Math.abs((((x - w.x0) / bay + 0.5) % 1) - 0.5) * bay;
  return off < tape + 0.002 ? 1.14 : off < tape + seam + 0.002 ? 0.66 : 1;
};
/** The places across a wing between `a` and `b` where the paint's shade changes. */
function seams(w: Wing, a: number, b: number) {
  const bay = (w.x1 - w.x0) / bays(w),
    out = [a];
  for (let i = Math.ceil((a - w.x0) / bay - 0.2); w.x0 + i * bay < b + 0.05; i++)
    for (const k of [-tape - seam, -tape, tape, tape + seam]) {
      const x = w.x0 + i * bay + k;
      if (x > a + 0.004 && x < b - 0.004) out.push(x);
    }
  return [...out, b];
}
const chordAt = (w: Wing, z: number) => (z - w.z) / w.chord;

/** Rings from the outside in, painted on a wing's upper or under side round (x, z). */
export function roundelOn(s: Shape, w: Wing, x: number, z: number, r: number, colours: readonly string[], over: boolean, fine = true) {
  [1, 0.68, 0.36].forEach((k, i) => {
    const big = r * k,
      color = tint(colours[i]),
      lift = (fine ? 0.006 : 0.016) + i * 0.006;
    // Strips across the span, cut to the circle.
    const cuts = new Set(fine ? seams(w, x - big, x + big) : [x - big, x + big]);
    for (let j = 1; j < 14; j++) cuts.add(x - big * Math.cos((j / 14) * Math.PI));
    const at = [...cuts].sort((a, b) => a - b),
      half = (q: number) => Math.sqrt(Math.max(0, big * big - (q - x) ** 2));
    for (let j = 0; j + 1 < at.length; j++) {
      const a = at[j],
        b = at[j + 1],
        c = fine ? times(color, painted(w, (a + b) / 2)) : color,
        rows = fine ? 6 : 4;
      for (let q = 0; q < rows; q++) {
        const v = (px: number, e: number) => onWing(w, px, chordAt(w, z + half(px) * (e * 2 - 1)), over, lift),
          p = [v(a, q / rows), v(b, q / rows), v(b, (q + 1) / rows), v(a, (q + 1) / rows)] as const;
        if (over) s.quad(p[3], p[2], p[1], p[0], c, [0, 1, 0]);
        else s.quad(p[0], p[1], p[2], p[3], c, [0, -1, 0]);
      }
    }
  });
}
/** The straight-sided cross on its white border, painted on a wing. */
export function crossOn(s: Shape, w: Wing, x: number, z: number, r: number, over: boolean, fine = true) {
  const plate = (a: number, b: number, lift: number, colour: string) => {
    const at = fine ? seams(w, x - a, x + a) : [x - a, x + a],
      f0 = chordAt(w, z - b),
      f1 = chordAt(w, z + b);
    for (let j = 0; j + 1 < at.length; j++)
      patch(s, w, at[j], at[j + 1], f0, f1, over, lift, times(tint(colour), fine ? painted(w, (at[j] + at[j + 1]) / 2) : 1));
  };
  plate(r, r * 0.3, 0.006, "#e4e0d2");
  plate(r * 0.3, r, 0.007, "#e4e0d2");
  plate(r * 0.94, r * 0.2, 0.012, "#171614");
  plate(r * 0.2, r * 0.94, 0.013, "#171614");
}
