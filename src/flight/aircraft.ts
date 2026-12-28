// The machines of the Dawn Patrol as solid shapes: the Bristol F.2B Fighter the
// players sit in, seen from the inside as much as from outside, and the German
// scouts. Nose toward -z, up +y, right +x, the middle of the wings near zero.
import { Shape, tint, type P3, type Tint } from "./shape";

/** Where the crew's eyes are, and what hangs on its own hinge. */
export const brisfit = {
  pilotEye: { x: 0, y: 0.96, z: 0.5 },
  gunnerEye: { x: 0, y: 1.32, z: 1.62 },
  // On the lower wing beside the engine, where he can reach a fire: his feet.
  wing: { x: 1.05, y: -0.62, z: -1.25 },
  ring: { x: 0, y: 0.66, z: 1.62 },
  prop: { x: 0, y: 0.02, z: -3.28 },
  rudder: { x: 0, y: 0.35, z: 4.28 },
  elevator: { x: 0, y: 0.36, z: 4.02 },
  dials: [
    { x: -0.26, y: 0.4, r: 0.075 },
    { x: -0.085, y: 0.43, r: 0.085 },
    { x: 0.1, y: 0.43, r: 0.085 },
    { x: 0.27, y: 0.4, r: 0.07 },
  ],
  dash: -0.14,
};
const olive = "#5b5943",
  linen = "#cdbf98",
  metal = "#6d6f6e",
  wood = "#6b5844",
  dark = "#1c1b19",
  leather = "#4a382b";

// A wing with cloth sagging between its ribs: upper side one colour, underside another.
function wing(
  s: Shape,
  w: { x0: number; x1: number; y: number; z: number; chord: number; rise?: number; tip?: number; top: Tint; under: Tint; rib?: number },
) {
  const bay = w.rib ?? 0.36,
    n = Math.max(2, Math.round((w.x1 - w.x0) / bay)),
    rise = w.rise ?? 0;
  const profile = [0, 0.06, 0.2, 0.42, 0.7, 1],
    camber = [0.012, 0.062, 0.092, 0.086, 0.052, 0.006],
    belly = [-0.012, -0.022, -0.012, 0.002, 0.004, -0.004];
  // Rounded tips: the leading and trailing edges draw together over the last of the span.
  const edge = (x: number) => {
    const out = w.tip ?? 0.9,
      near = Math.min(Math.abs(x - (w.tip === 0 ? 1e9 : w.x0)), Math.abs(w.x1 - x));
    const far = Math.max(Math.abs(w.x0), Math.abs(w.x1)) - Math.abs(x),
      t = Math.min(1, Math.max(0, (Math.min(near + 99, far) + 0.02) / out));
    return Math.sqrt(1 - (1 - t) ** 2);
  };
  const at = (x: number, k: number, over: boolean): P3 => {
    const e = edge(x),
      mid = 0.42,
      f = mid + (profile[k] - mid) * (0.35 + 0.65 * e);
    return [x, w.y + Math.abs(x) * rise + (over ? camber[k] : belly[k]) * w.chord * (0.4 + 0.6 * e), w.z + f * w.chord];
  };
  for (let i = 0; i < n * 2; i++) {
    const a = w.x0 + ((w.x1 - w.x0) * i) / (n * 2),
      b = w.x0 + ((w.x1 - w.x0) * (i + 1)) / (n * 2);
    // Light on the tape over each rib, a little darker where the cloth dips.
    const light = (over: Tint, x: number): Tint => {
      const at = (((x - w.x0) / (w.x1 - w.x0)) * n) % 1,
        k = at < 0.04 || at > 0.96 ? 1.1 : 0.94;
      return [over[0] * k, over[1] * k, over[2] * k];
    };
    for (let k = 0; k + 1 < profile.length; k++) {
      for (const [over, color] of [
        [true, w.top],
        [false, w.under],
      ] as const) {
        const p = [at(a, k, over), at(b, k, over), at(b, k + 1, over), at(a, k + 1, over)] as const,
          slope = (p[3][1] - p[0][1]) / Math.max(0.01, p[3][2] - p[0][2]);
        const lean = (((a + b) / 2 - w.x0) / (w.x1 - w.x0)) * n,
          roll = (lean % 1 < 0.5 ? -1 : 1) * 0.05;
        const normal: P3 = over ? [roll, 1, -slope] : [roll, -1, slope];
        const l = Math.hypot(...normal),
          m: P3 = [normal[0] / l, normal[1] / l, normal[2] / l];
        const i0 = s.vertex(p[0], m, light(color, a));
        s.vertex(p[1], m, light(color, b));
        s.vertex(p[2], m, light(color, b));
        s.vertex(p[3], m, light(color, a));
        if (over) s.indices.push(i0, i0 + 2, i0 + 1, i0, i0 + 3, i0 + 2);
        else s.indices.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
      }
    }
  }
}
/** Whose machine she is: the cloth from above and below, and the rings of her roundels from the outside in. */
export interface Livery {
  top: string;
  under: string;
  rings: readonly [string, string, string];
}
const british: Livery = { top: olive, under: linen, rings: ["#22315f", "#e9e4d6", "#a8261d"] };
/** Clear varnished linen, and the cocarde. */
export const french: Livery = { top: "#b9a676", under: "#cfc194", rings: ["#a8261d", "#e9e4d6", "#2d4a86"] };
const rings = (s: Shape, at: P3, facing: P3, r: number, colours: Livery["rings"]) => {
  const step = 0.006;
  [
    [colours[0], 1],
    [colours[1], 0.68],
    [colours[2], 0.36],
  ].forEach(([c, k], i) =>
    s.disc(
      [at[0] + facing[0] * step * i, at[1] + facing[1] * step * i, at[2] + facing[2] * step * i],
      facing,
      r * (k as number),
      tint(c as string),
      24,
    ),
  );
};
// The straight-sided cross of April 1918 on its white border, on a wing or a side.
const cross = (s: Shape, at: P3, up: "y" | "x", side: number, r: number) => {
  const plate = (a: number, b: number, lift: number, c: string) => {
    const k = side * lift;
    const v = (i: number, j: number): P3 =>
      up === "y" ? [at[0] + i * a, at[1] + k, at[2] + j * b] : [at[0] + k, at[1] + j * b, at[2] + i * a];
    const round = [v(-1, 1), v(1, 1), v(1, -1), v(-1, -1)] as const,
      n: P3 = up === "y" ? [0, side, 0] : [side, 0, 0];
    const turned = up === "y" ? side > 0 : side < 0;
    if (turned) s.quad(round[0], round[1], round[2], round[3], tint(c), n);
    else s.quad(round[3], round[2], round[1], round[0], tint(c), n);
  };
  plate(r, r * 0.3, 0.006, "#e4e0d2");
  plate(r * 0.3, r, 0.007, "#e4e0d2");
  plate(r * 0.94, r * 0.2, 0.012, "#171614");
  plate(r * 0.2, r * 0.94, 0.013, "#171614");
};
/** A ring of points round a body: half as wide and as high as given, squarer the larger `square`. */
function hoop(z: number, y: number, w: number, h: number, square = 0.5, sides = 16): P3[] {
  return Array.from({ length: sides }, (_, i) => {
    const t = (-i / sides) * Math.PI * 2,
      c = Math.cos(t),
      n = Math.sin(t),
      e = 1 - square * 0.75;
    return [Math.sign(c) * Math.abs(c) ** e * w, y + Math.sign(n) * Math.abs(n) ** e * h, z] as P3;
  });
}
const wire = (s: Shape, a: P3, b: P3) => s.tube(a, b, 0.007, tint("#8d8f8c"), 3);
const strut = (s: Shape, a: P3, b: P3, r = 0.032) => s.tube(a, b, r, tint(wood), 6);

export function brisfitBody(livery: Livery = british) {
  const s = new Shape(),
    skin = tint(livery.top),
    pale = tint(livery.under),
    roundel = (on: Shape, at: P3, facing: P3, r: number) => rings(on, at, facing, r, livery.rings);
  // Radiator and cowling, then the cloth-covered body running down to a knife edge at the tail.
  const cowl = tint(metal);
  s.loft(
    [
      hoop(-3.12, 0, 0.4, 0.44, 0.35, 20),
      hoop(-3.02, 0, 0.45, 0.49, 0.35, 20),
      hoop(-2.4, 0, 0.47, 0.5, 0.4, 20),
      hoop(-1.4, 0, 0.47, 0.5, 0.5, 20),
    ],
    (j) => (j === 0 ? tint("#57595a") : cowl),
  );
  s.disc([0, 0, -3.125], [0, 0, -1], 0.4, tint("#24272a"), 20);
  for (let i = -3; i <= 3; i++) s.box(i * 0.1, 0, -3.13, 0.018, 0.66, 0.015, tint("#5d6061"));
  // Louvres and seams along the cowling, and the gun's trough on top of it.
  for (const side of [-1, 1]) for (let i = 0; i < 6; i++) s.box(side * 0.472, 0.12, -2.35 + i * 0.13, 0.014, 0.2, 0.05, tint("#494c4d"));
  s.tube([0, 0.5, -3.05], [0, 0.5, -1.3], 0.05, tint("#2a2b2b"), 8);
  s.tube([0, 0.5, -3.2], [0, 0.5, -3.02], 0.022, tint("#17181a"), 8, 0.022, true);
  // Exhausts low down each side.
  for (const side of [-1, 1]) {
    s.tube([side * 0.5, 0.18, -2.4], [side * 0.53, 0.14, -0.5], 0.052, tint("#5a4238"), 8);
    for (let i = 0; i < 6; i++) s.tube([side * 0.44, 0.2, -2.4 + i * 0.2], [side * 0.5, 0.18, -2.4 + i * 0.2], 0.03, tint("#4a3a33"), 6);
  }
  // From the cowling to just before the pilot; between there and behind the gunner the top is open.
  const back = (z: number) => {
    const t = Math.max(0, (z + 1.4) / 5.9);
    return { w: 0.47 * (1 - t) + 0.04 * t, h: 0.5 * (1 - t) + 0.1 * t, y: 0.26 * t };
  };
  const ring = (z: number) => {
    const b = back(z);
    return hoop(z, b.y, b.w, b.h, 0.75, 20);
  };
  s.loft([-1.4, -1.0, -0.6, -0.22].map(ring), skin);
  s.loft([2.12, 2.6, 3.2, 3.8, 4.35].map(ring), skin);
  // The open length: sides and floor, with the leather-edged coaming round the top.
  const open = (z: number) => {
    const all = ring(z);
    return all.filter((p) => p[1] < back(z).y + back(z).h * 0.82);
  };
  const along = [-0.22, 0.2, 0.6, 1.0, 1.4, 1.8, 2.12];
  const start = (r: P3[]) => {
    // Begin at the top of one side and go round underneath.
    const right = r.filter((p) => p[0] >= 0).sort((a, b) => b[1] - a[1]),
      left = r.filter((p) => p[0] < 0).sort((a, b) => a[1] - b[1]);
    return [...right, ...left];
  };
  const hull = along.map((z) => start(open(z)));
  s.loft(hull, skin, false);
  // Inside: the frame shows, varnished, against bare cloth.
  const inner = hull.map((r) => r.map((p) => [p[0] * 0.97, p[1] + 0.012, p[2]] as P3).reverse());
  s.loft(inner, tint("#a58f66", 0.75), false);
  for (const z of along) {
    const b = back(z);
    for (const side of [-1, 1]) s.box(side * b.w * 0.93, b.y - 0.02, z, 0.03, b.h * 1.6, 0.035, tint("#8a6238"));
  }
  for (const side of [-1, 1])
    for (const y of [-0.2, 0.18]) s.tube([side * 0.43, y, -0.2], [side * 0.34, y + 0.06, 2.1], 0.016, tint("#8a6238"), 5);
  // Coaming: a padded roll round the pilot's cockpit.
  const roll = (from: number, to: number) => {
    for (const side of [-1, 1]) {
      const a = back(from),
        b = back(to);
      s.tube([side * a.w * 0.93, a.y + a.h * 0.86, from], [side * b.w * 0.93, b.y + b.h * 0.86, to], 0.034, tint(leather), 7);
    }
  };
  roll(-0.05, 0.95);
  roll(0.95, 2.12);
  // Decking in front of the pilot, humped up to his windscreen, and between the two cockpits.
  const hump = (z: number, h: number): P3[] =>
    Array.from({ length: 9 }, (_, i) => {
      const t = Math.PI * (i / 8),
        b = back(z);
      return [Math.cos(t) * b.w * 0.98, b.y + b.h * 0.72 + Math.sin(t) * h, z] as P3;
    });
  s.loft([hump(-1.42, 0.16), hump(-0.9, 0.24), hump(-0.22, 0.3), hump(-0.1, 0.3)], skin, false);
  s.loft([hump(1.0, 0.2), hump(1.12, 0.22)], skin, false);
  s.loft([hump(2.08, 0.16), hump(2.5, 0.16), hump(3.3, 0.08), hump(4.2, 0.02)], skin, false);
  // His dashboard: a wooden board with the dials let into it, and switches under them.
  s.box(0, 0.36, brisfit.dash - 0.03, 0.84, 0.34, 0.03, tint("#4a3c30"));
  for (const d of brisfit.dials) {
    s.tube([d.x, d.y, brisfit.dash - 0.02], [d.x, d.y, brisfit.dash + 0.012], d.r + 0.012, tint("#b08a45"), 18);
    s.disc([d.x, d.y, brisfit.dash + 0.008], [0, 0, 1], d.r, tint("#141312"), 18);
    for (let i = 0; i < 10; i++) {
      const t = Math.PI * (1.25 - (i / 9) * 1.5);
      s.box(d.x + Math.cos(t) * d.r * 0.8, d.y + Math.sin(t) * d.r * 0.8, brisfit.dash + 0.012, 0.008, 0.008, 0.002, tint("#e8dfc4"));
    }
  }
  for (const x of [-0.12, -0.04, 0.05, 0.14])
    s.tube([x, 0.27, brisfit.dash], [x, 0.285, brisfit.dash + 0.035], 0.009, tint("#c2a25a"), 6, 0.012, true);
  // Compass on a shelf, the stick with its spade grip, rudder bar, throttle quadrant.
  s.tube([0, 0.2, 0.0], [0, 0.26, 0.0], 0.06, tint("#8a6b34"), 12, 0.06, true);
  s.tube([0, -0.42, 0.28], [0, 0.02, 0.24], 0.014, tint(dark), 6);
  s.tube([-0.05, 0.06, 0.24], [0.05, 0.06, 0.24], 0.014, tint(dark), 6);
  s.box(-0.36, 0.14, 0.16, 0.04, 0.09, 0.14, tint("#806030"));
  s.tube([-0.33, 0.18, 0.16], [-0.31, 0.27, 0.1], 0.009, tint("#c2a25a"), 5, 0.014, true);
  // Windscreen frame, and the ring and bead he sights by.
  for (const side of [-1, 1]) s.tube([side * 0.17, 0.74, -0.26], [side * 0.14, 0.9, -0.18], 0.0035, tint(dark), 4);
  s.tube([-0.14, 0.9, -0.18], [0.14, 0.9, -0.18], 0.0035, tint(dark), 4);
  s.tube([0, 0.74, -1.05], [0, 0.89, -1.05], 0.007, tint(dark), 4);
  for (const [r, n] of [
    [0.075, 20],
    [0.03, 12],
  ] as const)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2,
        b = ((i + 1) / n) * Math.PI * 2;
      s.tube([Math.cos(a) * r, 0.96 + Math.sin(a) * r, -1.05], [Math.cos(b) * r, 0.96 + Math.sin(b) * r, -1.05], 0.0045, tint(dark), 4);
    }
  s.tube([0, 0.7, -1.9], [0, 0.945, -1.9], 0.006, tint(dark), 4);
  s.ball([0, 0.955, -1.9], 0.013, 0.013, 0.013, tint(dark), 6, 4);
  // Wings: the upper high enough for him to see out under it, the lower hung clear below the body.
  const top = 1.78,
    low = -0.92,
    chord = 1.68,
    z1 = -1.98,
    z2 = -1.5;
  wing(s, { x0: -5.95, x1: 5.95, y: top, z: z1, chord, rise: 0.03, top: skin, under: pale });
  wing(s, { x0: -5.95, x1: 5.95, y: low, z: z2, chord, rise: 0.03, top: skin, under: pale });
  for (const side of [-1, 1]) {
    for (const x of [2.45, 4.75]) {
      const u = top + x * 0.03,
        l = low + x * 0.03 + 0.1;
      strut(s, [side * x, l, z2 + 0.2], [side * x, u, z1 + 0.22]);
      strut(s, [side * x, l, z2 + 1.18], [side * x, u, z1 + 1.2]);
      wire(s, [side * x, l, z2 + 0.2], [side * x, u, z1 + 1.2]);
      const inner = x === 2.45 ? 0.45 : 2.45;
      for (const dz of [0.21, 1.19]) {
        wire(s, [side * inner, low + inner * 0.03 + 0.1, z2 + dz], [side * x, u, z1 + dz]);
        wire(s, [side * inner, top + inner * 0.03, z1 + dz], [side * x, l, z2 + dz]);
      }
    }
    // Centre section struts, body to upper wing and lower wing to body.
    strut(s, [side * 0.42, 0.42, -1.55], [side * 0.62, top, z1 + 0.22], 0.026);
    strut(s, [side * 0.42, 0.42, -0.62], [side * 0.62, top, z1 + 1.2], 0.026);
    strut(s, [side * 0.4, low + 0.1, -1.3], [side * 0.36, -0.42, -1.4], 0.03);
    strut(s, [side * 0.4, low + 0.1, -0.35], [side * 0.36, -0.42, -0.3], 0.03);
    // Undercarriage.
    strut(s, [side * 0.42, low, -1.35], [side * 0.72, -1.42, -1.55], 0.034);
    strut(s, [side * 0.42, low, -0.65], [side * 0.72, -1.42, -1.45], 0.034);
    s.tube([side * 0.75, -1.42, -1.5], [side * 0.87, -1.42, -1.5], 0.34, tint("#2b2927"), 18, 0.34, true);
    s.tube([side * 0.74, -1.42, -1.5], [side * 0.88, -1.42, -1.5], 0.24, tint(linen, 0.8), 18, 0.24, true);
    // Tailplane, with its wire bracing.
    wing(s, { x0: side > 0 ? 0.05 : -1.95, x1: side > 0 ? 1.95 : -0.05, y: 0.36, z: 3.28, chord: 0.78, top: skin, under: pale, tip: 0.7 });
    wire(s, [side * 1.4, 0.38, 3.7], [0, 1.05, 4.0]);
    wire(s, [side * 1.4, 0.36, 3.7], [side * 0.05, 0.02, 4.0]);
    roundel(s, [side * 4.55, top + 4.55 * 0.03 + 0.165, z1 + 0.74], [0, 1, 0], 0.6);
    roundel(s, [side * 4.55, low + 4.55 * 0.03 - 0.03, z2 + 0.74], [0, -1, 0], 0.6);
    const b = back(2.85);
    roundel(s, [side * (b.w + 0.012), b.y, 2.85], [side, 0, 0], 0.23);
  }
  s.tube([-0.72, -1.42, -1.5], [0.72, -1.42, -1.5], 0.032, tint(metal), 7);
  // Fin, and the skid under the tail.
  s.tri([0.018, 0.42, 3.35], [0.018, 0.42, 4.28], [0.018, 1.1, 4.22], skin, [1, 0, 0]);
  s.tri([-0.018, 0.42, 4.28], [-0.018, 0.42, 3.35], [-0.018, 1.1, 4.22], skin, [-1, 0, 0]);
  strut(s, [0, 0.05, 4.0], [0, -0.38, 4.5], 0.03);
  // The Scarff ring round the gunner's cockpit.
  const r = brisfit.ring;
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2,
      b = ((i + 1) / 28) * Math.PI * 2;
    s.tube(
      [Math.cos(a) * 0.43, r.y - 0.02, r.z + Math.sin(a) * 0.46],
      [Math.cos(b) * 0.43, r.y - 0.02, r.z + Math.sin(b) * 0.46],
      0.026,
      tint("#3a3c3b"),
      6,
    );
  }
  // Spare drums on their pegs, and the bombs under the lower wing are the view's own.
  for (const side of [-1, 1])
    for (const z of [1.35, 1.75]) s.tube([side * 0.36, 0.2, z], [side * 0.31, 0.2, z], 0.1, tint("#2b2c2b"), 12, 0.1, true);
  return s;
}
/** The rudder in its three stripes, hung at its front edge; and both elevators. */
export function brisfitRudder() {
  const s = new Shape(),
    stripe = (z0: number, z1: number, h0: number, h1: number, c: string) => {
      for (const side of [-1, 1]) {
        const x = side * 0.02;
        const v: P3[] = [
          [x, -0.3, z0],
          [x, -0.3, z1],
          [x, h1, z1],
          [x, h0, z0],
        ];
        if (side < 0) s.quad(v[0], v[1], v[2], v[3], tint(c), [side, 0, 0]);
        else s.quad(v[3], v[2], v[1], v[0], tint(c), [side, 0, 0]);
      }
    };
  stripe(0, 0.24, 0.86, 0.92, "#22315f");
  stripe(0.24, 0.46, 0.92, 0.8, "#e9e4d6");
  stripe(0.46, 0.68, 0.8, 0.42, "#a8261d");
  return s;
}
export function brisfitElevator(livery: Livery = british) {
  const s = new Shape();
  for (const side of [-1, 1])
    wing(s, {
      x0: side > 0 ? 0.12 : -1.9,
      x1: side > 0 ? 1.9 : -0.12,
      y: 0,
      z: 0.03,
      chord: 0.52,
      top: tint(livery.top),
      under: tint(livery.under),
      tip: 0.4,
    });
  return s;
}
export function propeller(r = 1.45) {
  const s = new Shape();
  for (const side of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const a = 0.12 + ((r - 0.12) * i) / 6,
        b = 0.12 + ((r - 0.12) * (i + 1)) / 6,
        w = 0.07 + 0.05 * Math.sin((i / 6) * Math.PI),
        w2 = 0.07 + 0.05 * Math.sin(((i + 1) / 6) * Math.PI) * (i === 5 ? 0 : 1);
      const t = 0.05;
      s.quad(
        [side * a, w * side, -t],
        [side * b, w2 * side, -t * 0.5],
        [side * b, -w2 * side, t * 0.5],
        [side * a, -w * side, t],
        tint("#4f3118"),
      );
      s.quad(
        [side * a, -w * side, t],
        [side * b, -w2 * side, t * 0.5],
        [side * b, w2 * side, -t * 0.5],
        [side * a, w * side, -t],
        tint("#5f3d20"),
      );
    }
  s.tube([0, 0, -0.12], [0, 0, 0.1], 0.12, tint("#4a4d4e"), 12, 0.14, true);
  return s;
}
/** Leather helmet, goggles, muffler and shoulders, looking toward -z; his eyes at the middle of it. */
export function airman(gunner = false) {
  const s = new Shape();
  s.ball([0, 0.02, 0.02], 0.115, 0.14, 0.13, tint("#4a2f1c"), 14, 9);
  s.ball([0, -0.02, -0.035], 0.092, 0.11, 0.105, tint("#c39a78"), 12, 8);
  for (const side of [-1, 1]) s.tube([side * 0.042, 0.015, -0.12], [side * 0.042, 0.015, -0.15], 0.036, tint("#2a2119"), 10, 0.034, true);
  for (const side of [-1, 1]) s.disc([side * 0.042, 0.015, -0.152], [0, 0, -1], 0.028, tint("#8fa3a5"), 10);
  s.tube([0, -0.19, 0.02], [0, -0.11, 0.01], 0.1, tint("#d8cfb4"), 10, 0.085);
  s.loft(
    [0, 1, 2, 3].map((i) => {
      const y = -0.17 - i * 0.14,
        w = [0.12, 0.23, 0.25, 0.22][i],
        d = [0.1, 0.14, 0.17, 0.16][i];
      return Array.from({ length: 14 }, (_, k) => {
        const t = (k / 14) * Math.PI * 2;
        return [Math.cos(t) * w, y, Math.sin(t) * d + 0.03] as P3;
      });
    }),
    tint("#3f2b1c"),
  );
  if (gunner)
    for (const side of [-1, 1]) {
      s.tube([side * 0.23, -0.3, 0], [side * 0.2, -0.36, -0.28], 0.055, tint("#3f2b1c"), 8);
      s.tube([side * 0.2, -0.36, -0.28], [side * 0.05, -0.24, -0.48], 0.045, tint("#3f2b1c"), 8);
    }
  return s;
}
/** The gunner's Lewis, muzzle toward -z, its middle at zero: no cooling jacket up here, the wind does that. */
export function ringGun() {
  const s = new Shape(),
    steel = tint("#2b2d2f"),
    worn = tint("#44474a"),
    mouth = tint(dark);
  // Body, barrel over gas cylinder, and the sleeve that holds the two together.
  s.box(0, 0, 0.07, 0.062, 0.088, 0.46, steel, worn);
  s.box(0, 0.05, 0.16, 0.04, 0.016, 0.26, worn);
  s.tube([0, 0.012, -0.15], [0, 0.012, -0.8], 0.0165, steel, 12, 0.0145, true);
  s.tube([0, -0.03, -0.15], [0, -0.03, -0.66], 0.0145, worn, 10, 0.0145, true);
  for (const z of [-0.22, -0.44, -0.64]) s.box(0, -0.009, z, 0.036, 0.07, 0.022, steel);
  s.tube([0, 0.012, -0.77], [0, 0.012, -0.86], 0.021, mouth, 12, 0.026, true);
  // The post the drum turns on.
  s.tube([0, 0.04, -0.02], [0, 0.066, -0.02], 0.018, worn, 10);
  // Ring at the front and bead by his eye: the middle of the ring is where it shoots.
  s.tube([0, 0.03, -0.62], [0, 0.138, -0.62], 0.0045, steel, 6);
  for (const r of [0.062, 0.02])
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2,
        b = ((i + 1) / 24) * Math.PI * 2;
      s.tube([Math.cos(a) * r, 0.2 + Math.sin(a) * r, -0.62], [Math.cos(b) * r, 0.2 + Math.sin(b) * r, -0.62], 0.0032, steel, 4);
    }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4,
      c = Math.cos(a),
      n = Math.sin(a);
    s.tube([c * 0.02, 0.2 + n * 0.02, -0.62], [c * 0.062, 0.2 + n * 0.062, -0.62], 0.0022, steel, 3);
  }
  // Two upright grips with the trigger between them.
  s.box(0, -0.028, 0.33, 0.2, 0.022, 0.024, worn);
  s.box(0, 0.04, 0.33, 0.2, 0.016, 0.02, worn);
  s.box(0, 0, 0.31, 0.05, 0.075, 0.04, steel);
  for (const side of [-1, 1]) {
    s.tube([side * 0.088, -0.092, 0.345], [side * 0.088, 0.046, 0.345], 0.0185, tint("#6b4527"), 10, 0.0165, true);
    s.box(side * 0.088, -0.028, 0.335, 0.028, 0.026, 0.03, worn);
  }
  // The cradle it pivots in.
  s.box(0, -0.065, -0.05, 0.05, 0.05, 0.09, worn);
  s.tube([-0.05, -0.085, -0.05], [0.05, -0.085, -0.05], 0.016, steel, 8, 0.016, true);
  return s;
}
/** Where the drum sits and the cocking handle slides, and its two grips, left first. */
export const ringGunParts = {
  drum: [0, 0.064, -0.02],
  handle: [0.034, 0.0, 0.1],
  grips: [
    [-0.088, -0.024, 0.345],
    [0.088, -0.024, 0.345],
  ],
  cradle: { x: 0, y: -0.085, z: -0.05 },
} as const;
/** The ninety-seven-round drum, ribbed, with the leather strap he lifts it by. */
export function ringDrum() {
  const s = new Shape(),
    steel = tint("#33363a"),
    rib = tint("#4a4e52");
  s.tube([0, 0, 0], [0, 0.058, 0], 0.104, steel, 26, 0.104, true);
  s.tube([0, 0.058, 0], [0, 0.066, 0], 0.045, rib, 16, 0.04, true);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    s.at(0, 0, 0, a, () => s.box(0.1045, 0.03, 0, 0.004, 0.052, 0.01, rib));
  }
  const strap = tint("#5d412a");
  s.tube([-0.05, 0.06, 0], [-0.025, 0.084, 0], 0.007, strap, 5);
  s.tube([-0.025, 0.084, 0], [0.025, 0.084, 0], 0.007, strap, 5);
  s.tube([0.025, 0.084, 0], [0.05, 0.06, 0], 0.007, strap, 5);
  return s;
}
export function ringHandle() {
  const s = new Shape();
  s.tube([0, 0, 0], [0.045, 0, 0], 0.007, tint("#4a4e52"), 6, 0.009, true);
  return s;
}
/** What turns on the ring with him: the toothed inner ring, its clamp and the feet of the bow that carries the gun. */
export const ringFeet = [
  { x: -0.25, y: 0.05, z: -0.35 },
  { x: 0.25, y: 0.05, z: -0.35 },
] as const;
export function ringMount() {
  const s = new Shape(),
    steel = tint("#4b4e4d"),
    worn = tint("#6d706c");
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2,
      b = ((i + 1) / 28) * Math.PI * 2;
    s.tube([Math.cos(a) * 0.43, 0.025, Math.sin(a) * 0.43], [Math.cos(b) * 0.43, 0.025, Math.sin(b) * 0.43], 0.02, steel, 6);
  }
  for (const f of ringFeet) {
    s.box(f.x, f.y - 0.01, f.z, 0.06, 0.05, 0.07, worn);
    s.tube([f.x - 0.035, f.y, f.z], [f.x + 0.035, f.y, f.z], 0.017, steel, 8, 0.017, true);
  }
  return s;
}
/** One leg of the bow, a metre of it toward -z. */
export function ringLeg() {
  const s = new Shape();
  s.tube([0, 0, 0], [0, 0, -1], 0.0145, tint("#565a59"), 8, 0.0125, true);
  return s;
}
/** What leaps out of a machine gun's muzzle at each round. */
export function gunFlash() {
  const s = new Shape(),
    hot: Tint = [1, 0.86, 0.5],
    warm: Tint = [1, 0.42, 0.1];
  s.tube([0, 0, 0], [0, 0, -0.14], 0.012, hot, 8, 0.036);
  s.tube([0, 0, -0.14], [0, 0, -0.42], 0.036, warm, 8, 0.002);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    s.tube([0, 0, -0.03], [Math.cos(a) * 0.12, Math.sin(a) * 0.12, -0.12], 0.014, warm, 5, 0.002);
  }
  return s;
}

/** How each is painted: body, nose, wings above and below, and the rudder. */
const paint = {
  albatros: { body: "#b98d4d", nose: "#7d2b22", top: "#5f5a52", under: "#8d9aa0", tail: "#b98d4d" },
  black: { body: "#1b1a1c", nose: "#bdb6a6", top: "#201f22", under: "#3a393d", tail: "#e4ded0" },
  triplane: { body: "#a3201a", nose: "#2a2a29", top: "#a3201a", under: "#c0463c", tail: "#e6e1d3" },
  brother: { body: "#23588f", nose: "#d9a92c", top: "#23588f", under: "#6f9cc0", tail: "#d9a92c" },
};
/** Albatros D.V and Fokker Dr.I, in the paint of whoever flies it. */
export function scoutBody(kind: keyof typeof paint) {
  const s = new Shape(),
    look = paint[kind],
    three = kind === "triplane" || kind === "brother";
  if (!three) {
    const ply = tint(look.body),
      top = tint(look.top),
      under = tint(look.under);
    // A shark of a body in varnished ply, round everywhere.
    const rings = [
      [-3.2, 0, 0.1, 0.1],
      [-3.05, 0, 0.3, 0.32],
      [-2.6, 0, 0.42, 0.46],
      [-1.6, 0, 0.45, 0.54],
      [-0.4, 0, 0.43, 0.56],
      [0.8, 0.04, 0.35, 0.46],
      [2.2, 0.08, 0.22, 0.32],
      [3.4, 0.12, 0.1, 0.2],
      [3.9, 0.14, 0.03, 0.12],
    ].map(([z, y, w, h]) => hoop(z, y, w, h, 0.12, 16));
    s.loft(rings, (j) => (j < 2 ? tint(look.nose) : ply));
    s.tube([-0.12, 0.52, -2.3], [-0.12, 0.52, -0.7], 0.05, tint("#2b2c2c"), 8);
    s.tube([0.12, 0.52, -2.3], [0.12, 0.52, -0.7], 0.05, tint("#2b2c2c"), 8);
    s.box(0, 0.6, -1.9, 0.2, 0.24, 0.9, tint("#3a3b3a"));
    wing(s, { x0: -4.5, x1: 4.5, y: 1.0, z: -1.9, chord: 1.5, rise: 0.01, top, under });
    wing(s, { x0: -4.35, x1: 4.35, y: -0.62, z: -1.55, chord: 0.95, rise: 0.03, top, under });
    for (const side of [-1, 1]) {
      strut(s, [side * 3.3, -0.45, -1.2], [side * 3.3, 1.05, -1.6], 0.035);
      strut(s, [side * 3.3, -0.45, -1.2], [side * 3.3, 1.05, -0.75], 0.035);
      wire(s, [side * 0.4, -0.5, -1.2], [side * 3.3, 1.0, -1.5]);
      wire(s, [side * 0.4, 0.95, -1.4], [side * 3.3, -0.45, -1.2]);
      strut(s, [side * 0.35, 0.4, -1.7], [side * 0.5, 1.0, -1.6], 0.026);
      strut(s, [side * 0.35, 0.4, -0.8], [side * 0.5, 1.0, -0.7], 0.026);
      cross(s, [side * 3.7, 1.0 + 0.037 + 0.14, -1.18], "y", 1, 0.5);
      cross(s, [side * 3.5, -0.62 + 0.1 - 0.02, -1.1], "y", -1, 0.38);
      cross(s, [side * 0.27, 0.06, 1.7], "x", side, 0.3);
    }
    wing(s, { x0: -1.6, x1: 1.6, y: 0.16, z: 2.9, chord: 1.15, top, under, tip: 1.2 });
  } else {
    const red = tint(look.body),
      pale = tint(look.under);
    const rings = [
      [-2.75, 0, 0.44, 0.44, 0],
      [-2.2, 0, 0.47, 0.47, 0],
      [-1.8, 0, 0.42, 0.46, 0.5],
      [-0.3, 0, 0.38, 0.46, 0.7],
      [1.2, 0.06, 0.25, 0.33, 0.8],
      [2.9, 0.12, 0.05, 0.16, 0.8],
    ].map(([z, y, w, h, q]) => hoop(z, y, w, h, q, 16));
    s.loft(rings, red);
    s.disc([0, 0, -2.7], [0, 0, -1], 0.42, tint(look.nose), 16);
    for (let i = 0; i < 9; i++) {
      const t = (i / 9) * Math.PI * 2;
      s.tube([Math.cos(t) * 0.1, Math.sin(t) * 0.1, -2.72], [Math.cos(t) * 0.38, Math.sin(t) * 0.38, -2.72], 0.05, tint("#5b5e5e"), 6);
    }
    for (const [y, z, half] of [
      [1.12, -2.3, 3.6],
      [0.32, -2.0, 3.2],
      [-0.48, -1.75, 2.9],
    ] as const)
      wing(s, { x0: -half, x1: half, y, z, chord: 1.0, top: red, under: pale, rib: 0.3, tip: 0.5 });
    for (const side of [-1, 1]) {
      s.box(side * 2.5, 0.35, -1.55, 0.04, 1.6, 0.2, tint(kind === "brother" ? "#173a5e" : "#5c1512"));
      cross(s, [side * 2.85, 1.12 + 0.105, -1.85], "y", 1, 0.42);
      cross(s, [side * 2.3, -0.48 - 0.02, -1.35], "y", -1, 0.38);
      cross(s, [side * 0.27, 0.05, 1.2], "x", side, 0.27);
      strut(s, [side * 0.35, 0.42, -1.8], [side * 0.55, 1.12, -1.9], 0.025);
    }
    s.tube([-0.14, 0.5, -2.2], [-0.14, 0.5, -0.9], 0.045, tint("#1f2020"), 8);
    s.tube([0.14, 0.5, -2.2], [0.14, 0.5, -0.9], 0.045, tint("#1f2020"), 8);
    wing(s, { x0: -1.35, x1: 1.35, y: 0.18, z: 2.3, chord: 0.95, top: red, under: pale, tip: 1 });
  }
  // Fin and rudder, undercarriage, and the man in it.
  const white = tint(look.tail),
    tail = three ? 2.75 : 3.4;
  for (const side of [-1, 1]) {
    const x = side * 0.02,
      v: P3[] = [
        [x, 0.2, tail - 0.5],
        [x, 0.1, tail + 0.85],
        [x, 0.85, tail + 0.8],
        [x, 0.95, tail + 0.25],
      ];
    if (side < 0) s.quad(v[0], v[1], v[2], v[3], white, [side, 0, 0]);
    else s.quad(v[3], v[2], v[1], v[0], white, [side, 0, 0]);
    cross(s, [x, 0.5, tail + 0.4], "x", side, 0.24);
    strut(s, [side * 0.35, -0.4, -1.6], [side * 0.7, -1.25, -1.75], 0.032);
    strut(s, [side * 0.35, -0.4, -0.8], [side * 0.7, -1.25, -1.65], 0.032);
    s.tube([side * 0.72, -1.25, -1.7], [side * 0.84, -1.25, -1.7], 0.33, tint("#2b2927"), 16, 0.33, true);
  }
  s.tube([-0.7, -1.25, -1.7], [0.7, -1.25, -1.7], 0.03, tint(metal), 6);
  s.at(0, 0.82, three ? -0.35 : 0.0, 0, () => {
    const man = airman();
    for (let i = 0; i < man.positions.length / 3; i++) {
      s.vertex(
        [man.positions[i * 3], man.positions[i * 3 + 1], man.positions[i * 3 + 2]],
        [man.normals[i * 3], man.normals[i * 3 + 1], man.normals[i * 3 + 2]],
        [man.colors[i * 4], man.colors[i * 4 + 1], man.colors[i * 4 + 2]],
      );
    }
    const base = s.positions.length / 3 - man.positions.length / 3;
    for (const k of man.indices) s.indices.push(base + k);
  });
  return s;
}

/** A Drachen on its cable: the long gasbag, its three lobes aft and the basket slung below. */
export function balloonBody() {
  const s = new Shape(),
    cloth = tint("#b9ad84"),
    shade = tint("#8f8562");
  const rings = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12,
      z = -10 + t * 20,
      r = 4.3 * Math.sqrt(Math.max(0.0001, 1 - (2 * t - 1) ** 2)) ** 0.8;
    return hoop(z, Math.sin(t * 2) * 0.3, r, r, 0, 20);
  });
  s.loft(rings, (_, k) => (k % 5 === 0 ? shade : cloth));
  s.ball([0, -3.4, 8.2], 1.6, 1.9, 4.2, cloth, 12, 8);
  for (const side of [-1, 1]) s.ball([side * 3.6, 0.6, 8], 1.9, 0.9, 3.4, cloth, 12, 8);
  for (const side of [-1, 1]) cross(s, [side * 4.32, 0.2, -1], "x", side, 1.6);
  for (const side of [-1, 1]) for (const z of [-3, 1.5]) s.tube([side * 2.6, -3.2, z], [side * 0.35, -9.6, -0.6], 0.03, tint("#4b4636"), 3);
  s.box(0, -10.1, -0.6, 1.1, 1, 1.1, tint("#7d5f38"));
  s.ball([0.1, -9.3, -0.6], 0.2, 0.25, 0.2, tint("#5b5b4a"), 8, 6);
  return s;
}
