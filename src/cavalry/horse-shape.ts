// The horse over the bones of src/cavalry/gait.ts, at three levels of detail
// from the same few lines: skins run over rings, then muscle and bone pushed
// out under them. His saddle and bridle are src/cavalry/tack.ts.
import { joints as J, type HorseBone } from "./gait";
import type { P3 } from "./rigid";
import { coat, horse, kinds, mane, plain, SkinBuilder, type Detail, type Knot, type Ring, type Swell, type Tone } from "./skin-builder";
import { tack } from "./tack";

const own = (i: number) => {
  const n = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return n - Math.floor(n);
};
// Shoulder, ribs and haunch, as they stand under a waler's summer coat.
const trunkFlesh: Swell[] = [
  { at: [0.2, 1.2, -0.5], r: [0.12, 0.2, 0.09], h: 0.0297 },
  { at: [0.24, 1.28, -0.36], r: [0.12, 0.1, 0.035], h: -0.0189 },
  { at: [0.24, 1.0, -0.4], r: [0.12, 0.11, 0.1], h: 0.0351 },
  { at: [0.1, 1.0, -0.72], r: [0.08, 0.12, 0.08], h: 0.0324 },
  { at: [0, 1.02, -0.76], r: [0.022, 0.14, 0.08], h: -0.0216 },
  { at: [0, 1.46, -0.3], r: [0.06, 0.06, 0.16], h: 0.0297 },
  { at: [0.25, 1.24, 0.24], r: [0.1, 0.12, 0.06], h: -0.0243 },
  { at: [0.2, 1.36, 0.3], r: [0.07, 0.06, 0.06], h: 0.027 },
  { at: [0.24, 1.2, 0.56], r: [0.12, 0.16, 0.15], h: 0.0405 },
  { at: [0.16, 1.1, 0.84], r: [0.1, 0.16, 0.08], h: 0.03 },
  { at: [0, 1.1, 0.9], r: [0.022, 0.2, 0.08], h: -0.03 },
  { at: [0, 1.42, 0.6], r: [0.018, 0.1, 0.16], h: -0.0135 },
  ...[0, 1, 2, 3, 4].map((i): Swell => ({ at: [0.28, 1.04, -0.12 + i * 0.075], r: [0.1, 0.13, 0.016], h: 0.0047 })),
];
const neckFlesh: Swell[] = [
  { at: [0.1, 1.42, -0.8], r: [0.05, 0.16, 0.04], h: -0.0162 },
  { at: [0.13, 1.45, -0.62], r: [0.08, 0.09, 0.09], h: 0.0189 },
  { at: [0.09, 1.76, -0.9], r: [0.05, 0.06, 0.07], h: 0.0135 },
];
const headFlesh: Swell[] = [
  // Cheek, the ridge down the face, the hollow over the eye, brow, nostril and lip.
  { at: [0.09, 1.76, -1.07], r: [0.05, 0.075, 0.07], h: 0.02 },
  { at: [0.07, 1.74, -1.24], r: [0.03, 0.02, 0.07], h: 0.009 },
  { at: [0.08, 1.91, -1.09], r: [0.03, 0.02, 0.02], h: -0.012 },
  { at: [0.085, 1.875, -1.155], r: [0.03, 0.022, 0.025], h: 0.013 },
  { at: [0.05, 1.63, -1.27], r: [0.03, 0.05, 0.05], h: -0.007 },
  { at: [0.038, 1.542, -1.435], r: [0.022, 0.024, 0.027], h: 0.013 },
  { at: [0.042, 1.535, -1.443], r: [0.01, 0.014, 0.013], h: -0.02 },
  { at: [0.02, 1.455, -1.41], r: [0.04, 0.014, 0.04], h: 0.008 },
];

/** The horse alone: apart from his rider, so that a loose horse or a player's own can go without him. */
export function horseMesh(detail: Detail): SkinBuilder {
  const b = new SkinBuilder(),
    near = detail === "near",
    far = detail === "far",
    sides = near ? 28 : far ? 6 : 12,
    steps = near ? 4 : 1,
    thin = <T>(all: T[], drop: readonly number[]) => (far ? all.filter((_, i) => !drop.includes(i)) : all),
    flesh = (first: number, all: Swell[]) => {
      if (!far) b.sculpt(first, near ? all : all.filter((s) => Math.abs(s.h) > 0.012));
    };
  b.surface = "skin";
  const trunk: Ring[] = [
    { at: [0, 1.17, 0.87], w: 0.07, up: 0.08, down: 0.13, bones: horse("body") },
    { at: [0, 1.15, 0.79], w: 0.175, up: 0.18, down: 0.21, bones: horse("body") },
    { at: [0, 1.16, 0.6], w: 0.25, up: 0.25, down: 0.23, bones: horse("body") },
    { at: [0, 1.16, 0.33], w: 0.265, up: 0.28, down: 0.2, bones: horse("body") },
    { at: [0, 1.13, 0.1], w: 0.275, up: 0.255, down: 0.26, bones: horse("body") },
    { at: [0, 1.11, -0.14], w: 0.285, up: 0.265, down: 0.34, bones: horse("body") },
    { at: [0, 1.12, -0.36], w: 0.255, up: 0.32, down: 0.36, bones: horse("body") },
    { at: [0, 1.14, -0.55], w: 0.22, up: 0.29, down: 0.32, tilt: -0.15, bones: horse("body") },
    { at: [0, 1.15, -0.72], w: 0.16, up: 0.18, down: 0.2, tilt: -0.3, bones: horse("body") },
  ];
  let first = b.next;
  b.body(thin(trunk, [1, 3, 5, 7]), sides, coat(), undefined, steps);
  flesh(first, trunkFlesh);
  const barrel = [first, b.next] as const,
    joined = (from: number) => near && b.weld(barrel, [from, b.next], 0.11);
  // Neck: rings square to its line, up and forward to the poll.
  const lean = 0.72,
    neck: Ring[] = [
      { at: [0, 1.22, -0.46], w: 0.15, up: 0.22, down: 0.17, tilt: lean + 0.15, bones: horse("body", "neck", 0.8) },
      { at: [0, 1.34, -0.6], w: 0.142, up: 0.22, down: 0.215, tilt: lean + 0.1, bones: horse("body", "neck", 0.4) },
      { at: [0, 1.52, -0.74], w: 0.105, up: 0.185, down: 0.185, tilt: lean, bones: horse("neck") },
      { at: [0, 1.7, -0.88], w: 0.082, up: 0.15, down: 0.145, tilt: lean - 0.05, bones: horse("neck") },
      { at: [0, 1.85, -0.99], w: 0.075, up: 0.11, down: 0.12, tilt: lean - 0.2, bones: horse("neck", "head", 0.6) },
    ];
  first = b.next;
  b.body(thin(neck, [1, 3]), Math.max(5, sides - (near ? 6 : 3)), coat(0.98), undefined, near ? 5 : 1);
  flesh(first, neckFlesh);
  joined(first);
  // Head, from the poll down the face to the muzzle.
  const face = -0.75,
    head: Ring[] = [
      { at: [0, 1.92, -0.99], w: 0.07, up: 0.06, down: 0.1, tilt: face, bones: horse("head") },
      { at: [0, 1.86, -1.09], w: 0.088, up: 0.095, down: 0.135, tilt: face, bones: horse("head") },
      { at: [0, 1.77, -1.18], w: 0.08, up: 0.09, down: 0.115, tilt: face, bones: horse("head") },
      { at: [0, 1.65, -1.29], w: 0.06, up: 0.076, down: 0.072, tilt: face, bones: horse("head"), tone: coat(0.9) },
      { at: [0, 1.54, -1.39], w: 0.054, up: 0.066, down: 0.058, tilt: face, bones: horse("head"), tone: coat(0.5) },
      { at: [0, 1.48, -1.445], w: 0.045, up: 0.046, down: 0.046, tilt: face, bones: horse("head"), tone: coat(0.36) },
    ];
  first = b.next;
  b.body(thin(head, [0, 2]), near ? 22 : far ? 5 : 8, coat(), undefined, near ? 5 : 1);
  flesh(first, headFlesh);
  if (!far) features(b, near);
  hair(b, detail);

  // The legs, thick with muscle above and all bone and sinew below.
  const legSides = near ? 14 : far ? 4 : 7,
    legSteps = near ? 3 : 1,
    dark = coat(0.42);
  for (const s of [-1, 1] as const) {
    const L = s < 0 ? "l" : "r",
      at = (p: P3, x = 0, y = 0, z = 0): P3 => [(p[0] + x) * s, p[1] + y, p[2] + z];
    const thigh = `${L}hThigh` as HorseBone,
      gaskin = `${L}hGaskin` as HorseBone,
      cannon = `${L}hCannon` as HorseBone,
      foot = `${L}hHoof` as HorseBone;
    const hind: Knot[] = [
      // The whole haunch, croup to buttock, narrows down to the gaskin without a step.
      { at: at(J.hip, -0.03, 0.12, 0.04), r: 0.13, bones: horse("body", thigh, 0.8), flat: 0.7 },
      { at: at(J.hip, -0.01, -0.03, 0.03), r: 0.235, bones: horse(thigh, "body", 0.62), flat: 0.48 },
      { at: at(J.stifle, -0.015, 0.05, 0.165), r: 0.21, bones: horse(thigh, gaskin, 0.75), flat: 0.46 },
      { at: at(J.stifle, -0.015, -0.12, 0.225), r: 0.128, bones: horse(gaskin, thigh, 0.8), flat: 0.6 },
      { at: at(J.hock, 0, 0.06, 0), r: 0.05, bones: horse(gaskin, cannon, 0.6), flat: 0.72 },
      { at: at(J.hock, 0, -0.05, 0), r: 0.045, bones: horse(cannon), flat: 0.76 },
      { at: at(J.hindFetlock, 0, 0.12, 0.01), r: 0.031, bones: horse(cannon), tone: dark, flat: 0.8 },
      { at: at(J.hindFetlock), r: 0.039, bones: horse(cannon, foot, 0.5), tone: dark },
      { at: at(J.hindFetlock, 0, -0.09, -0.04), r: 0.034, bones: horse(foot), tone: dark },
    ];
    first = b.next;
    b.surface = "skin";
    b.limb(thin(hind, [1, 3, 5, 7]), legSides, coat(0.9), legSteps);
    flesh(first, [
      { at: [J.stifle[0] + 0.04, J.stifle[1] + 0.02, J.stifle[2] - 0.03], r: [0.08, 0.06, 0.05], h: 0.018 },
      { at: [0.22, 1.0, 0.68], r: [0.08, 0.18, 0.03], h: -0.013 },
      { at: [0.18, 0.76, 0.6], r: [0.06, 0.1, 0.05], h: 0.013 },
      { at: [J.hock[0], J.hock[1] + 0.05, J.hock[2] + 0.06], r: [0.05, 0.05, 0.03], h: 0.02 },
      { at: [J.hock[0] + 0.04, 0.34, J.hock[2] - 0.0], r: [0.02, 0.12, 0.009], h: -0.006 },
    ]);
    joined(first);
    hoof(b, at, J.hindFetlock, -0.04, 0.047, 0.064, horse(foot), near, legSides);
    const arm = `${L}fArm` as HorseBone,
      shin = `${L}fCannon` as HorseBone,
      toe = `${L}fHoof` as HorseBone;
    const fore: Knot[] = [
      { at: at(J.elbow, -0.03, 0.2, -0.02), r: 0.1, bones: horse("body", arm, 0.85), flat: 0.6 },
      { at: at(J.elbow, 0, 0.02, 0), r: 0.108, bones: horse(arm, "body", 0.7), flat: 0.68 },
      { at: at(J.elbow, 0, -0.18, 0), r: 0.075, bones: horse(arm), flat: 0.78 },
      { at: at(J.knee, 0, 0.06, 0), r: 0.049, bones: horse(arm, shin, 0.7) },
      { at: at(J.knee, 0, -0.04, 0), r: 0.045, bones: horse(shin) },
      { at: at(J.foreFetlock, 0, 0.13, 0), r: 0.031, bones: horse(shin), tone: dark, flat: 0.8 },
      { at: at(J.foreFetlock), r: 0.038, bones: horse(shin, toe, 0.5), tone: dark },
      { at: at(J.foreFetlock, 0, -0.09, -0.045), r: 0.034, bones: horse(toe), tone: dark },
    ];
    first = b.next;
    b.surface = "skin";
    b.limb(thin(fore, [2, 4, 6]), legSides, coat(0.92), legSteps);
    flesh(first, [
      { at: [J.elbow[0] + 0.05, 0.86, J.elbow[2] - 0.05], r: [0.06, 0.09, 0.04], h: 0.014 },
      { at: [J.elbow[0] + 0.06, 0.84, J.elbow[2] + 0.015], r: [0.04, 0.12, 0.014], h: -0.013 },
      { at: [J.elbow[0], 0.99, J.elbow[2] + 0.1], r: [0.06, 0.04, 0.04], h: 0.02 },
      { at: [J.knee[0], J.knee[1] + 0.02, J.knee[2] - 0.045], r: [0.05, 0.05, 0.03], h: 0.011 },
      { at: [J.knee[0] + 0.035, 0.34, J.knee[2] + 0.015], r: [0.02, 0.12, 0.009], h: -0.006 },
    ]);
    joined(first);
    hoof(b, at, J.foreFetlock, -0.045, 0.05, 0.068, horse(toe), near, legSides);
  }
  shade(b);
  tack(b, detail);
  return b;
}

/** Belly, throat and the inside of his legs darker than his back, by where they are: so no edge shows where neck and legs join him. */
function shade(b: SkinBuilder) {
  for (let q = 0; q < b.next; q++) {
    const [x, y, z] = [Math.abs(b.positions[q * 3]), b.positions[q * 3 + 1], b.positions[q * 3 + 2]],
      facing = b.normals[q * 3] * Math.sign(b.positions[q * 3]),
      low = z < -0.85 ? 1 : Math.min(1, Math.max(0, (y - 0.75) / 0.6)),
      under = y < 1.02 && y > 0.5 && z > -0.8 ? Math.max(0, 0.6 - facing) * Math.min(1, (y - 0.5) / 0.25) * (x < 0.2 ? 0.3 : 0.12) : 0,
      k = (0.8 + 0.24 * low) * (1 - under);
    for (let c = 0; c < 3; c++) b.colors[q * 4 + c] *= k;
  }
}

function hoof(
  b: SkinBuilder,
  at: (p: P3, x?: number, y?: number, z?: number) => P3,
  joint: P3,
  z: number,
  top: number,
  sole: number,
  bones: ReturnType<typeof horse>,
  near: boolean,
  sides: number,
) {
  const horn = plain("#3a322a");
  b.surface = "leather";
  b.limb(
    [
      ...(near ? [{ at: at(joint, 0, -0.078, z + 0.004), r: top * 0.86, bones, tone: plain("#5d5042") }] : []),
      { at: at(joint, 0, -0.088, z), r: top, bones },
      { at: at(joint, 0, -0.158, z - 0.022), r: sole, bones },
      { at: at(joint, 0, -0.17, z - 0.025), r: sole * 0.98, bones, tone: plain("#77766f") },
    ],
    sides,
    horn,
  );
  if (!near) return;
  // Feather at the back of the fetlock.
  b.surface = "walnut";
  for (let k = 0; k < 5; k++) {
    const x = (k - 2) * 0.012;
    b.strip(
      [0, 0.5, 1].map((t) => ({
        a: at(joint, x - 0.009 * (1 - t * 0.8), 0.015 - 0.075 * t, 0.036 + 0.018 * Math.sin(t * 2.4)),
        b: at(joint, x + 0.009 * (1 - t * 0.8), 0.015 - 0.075 * t, 0.036 + 0.018 * Math.sin(t * 2.4)),
        n: [0, 0.2, 1] as P3,
        bones,
      })),
      mane(0.9),
    );
  }
}

/** Ears, eyes, nostrils, the mouth, and the white some of them have down the face. */
function features(b: SkinBuilder, near: boolean) {
  const on = horse("head");
  for (const s of [-1, 1]) {
    b.surface = "skin";
    b.limb(
      [
        { at: [0.047 * s, 1.945, -1.03], r: 0.03, bones: on, flat: 0.75 },
        { at: [0.057 * s, 1.99, -1.042], r: 0.034, bones: on, flat: 0.6 },
        { at: [0.063 * s, 2.035, -1.052], r: 0.026, bones: on, flat: 0.55 },
        { at: [0.054 * s, 2.09, -1.066], r: 0.004, bones: on },
      ],
      near ? 10 : 4,
      coat(0.88),
      near ? 3 : 1,
    );
    if (!near) {
      b.limb(
        [
          { at: [0.075 * s, 1.865, -1.15], r: 0.02, bones: on },
          { at: [0.096 * s, 1.86, -1.148], r: 0.014, bones: on },
        ],
        5,
        plain("#0d0a08"),
      );
      continue;
    }
    // The dark cup of the ear.
    b.surface = "cloth";
    b.strip(
      [
        { a: [0.043 * s, 1.965, -1.068], b: [0.066 * s, 1.965, -1.066], n: [0.2 * s, 0.1, -1], bones: on },
        { a: [0.044 * s, 2.01, -1.077], b: [0.074 * s, 2.01, -1.073], n: [0.2 * s, 0.1, -1], bones: on },
        { a: [0.054 * s, 2.075, -1.072], b: [0.058 * s, 2.075, -1.071], n: [0.2 * s, 0.1, -1], bones: on },
      ],
      plain("#2a1d15"),
    );
    const bead = (at: P3, r: P3, tone: Tone) => {
      const rings = 6;
      b.body(
        Array.from({ length: rings + 1 }, (_, i) => {
          const a = (i / rings) * Math.PI;
          return {
            at: [at[0], at[1], at[2] + r[2] * Math.cos(a)] as P3,
            w: r[0] * Math.sin(a) + 0.0005,
            up: r[1] * Math.sin(a) + 0.0005,
            bones: on,
          };
        }),
        10,
        tone,
      );
    };
    b.surface = "solid";
    bead([0.083 * s, 1.862, -1.158], [0.0175, 0.0155, 0.02], plain("#120b07"));
    b.surface = "skin";
    // Lids, and the lashes' shadow.
    b.limb(
      [
        { at: [0.09 * s, 1.856, -1.182], r: 0.004, bones: on },
        { at: [0.0995 * s, 1.874, -1.166], r: 0.0065, bones: on },
        { at: [0.1 * s, 1.877, -1.148], r: 0.0065, bones: on },
        { at: [0.094 * s, 1.866, -1.132], r: 0.004, bones: on },
      ],
      6,
      coat(0.45),
      3,
    );
    b.limb(
      [
        { at: [0.09 * s, 1.855, -1.182], r: 0.0035, bones: on },
        { at: [0.098 * s, 1.848, -1.16], r: 0.005, bones: on },
        { at: [0.094 * s, 1.862, -1.132], r: 0.0035, bones: on },
      ],
      6,
      coat(0.4),
      3,
    );
    b.surface = "solid";
    bead([0.035 * s, 1.536, -1.441], [0.009, 0.014, 0.012], plain("#0b0706"));
    // The line of the lips.
    b.limb(
      [
        { at: [0.05 * s, 1.545, -1.352], r: 0.003, bones: on },
        { at: [0.046 * s, 1.498, -1.4], r: 0.004, bones: on },
        { at: [0.022 * s, 1.462, -1.45], r: 0.003, bones: on },
      ],
      5,
      plain("#0f0a08"),
      3,
    );
  }
  if (!near) return;
  // The blaze lies just over the coat, so its edge stays sharp.
  b.surface = "skin";
  const spine: [number, number, number][] = [
    [1.925, -1.152, 0.004],
    [1.895, -1.182, 0.03],
    [1.862, -1.215, 0.022],
    [1.78, -1.29, 0.011],
    [1.69, -1.365, 0.014],
    [1.615, -1.425, 0.004],
  ];
  const cols = 4;
  for (let c = 0; c < cols; c++) {
    const edge = (y: number, z: number, w: number, k: number): P3 => {
      const u = (k / cols) * 2 - 1;
      return [u * w, y - u * u * w * 0.35, z + u * u * w * 0.35];
    };
    b.strip(
      spine.map(([y, z, w]) => ({ a: edge(y, z, w, c), b: edge(y, z, w, c + 1), n: [0, 0.68, -0.73] as P3, bones: on })),
      [1, 1, 1, kinds.marking],
    );
  }
}

/** Mane, forelock and tail: near, locks of hair that hang and stream each its own way; else a sheet and a brush. */
function hair(b: SkinBuilder, detail: Detail) {
  const near = detail === "near",
    far = detail === "far";
  b.surface = "walnut";
  // The line of the crest, from the poll back to the withers.
  const crest: [number, number][] = [
    [1.99, -1.0],
    [1.92, -0.86],
    [1.79, -0.72],
    [1.65, -0.59],
    [1.5, -0.46],
  ];
  const on = (t: number) => {
    const at = Math.min(crest.length - 1.001, t * (crest.length - 1)),
      i = Math.floor(at),
      f = at - i;
    return [crest[i][0] + (crest[i + 1][0] - crest[i][0]) * f, crest[i][1] + (crest[i + 1][1] - crest[i][1]) * f];
  };
  const bones = (t: number) => (t < 0.12 ? horse("neck", "head", 0.4) : t > 0.85 ? horse("neck", "body", 0.6) : horse("neck"));
  if (near) {
    // The roots stand up along the crest, thick enough to be seen from the saddle, where the locks are edge-on.
    b.limb(
      [0, 0.12, 0.3, 0.5, 0.7, 0.88, 1].map((t) => {
        const [y, z] = on(t);
        return { at: [0.004, y + 0.004, z] as P3, r: 0.018 * Math.sin(Math.PI * (0.14 + 0.76 * t)) + 0.012, bones: bones(t) };
      }),
      8,
      mane(1.3),
      2,
    );
    // And hair under the locks on the side the mane falls, so that no neck shows between them: a streak at a time.
    const falls = 34;
    for (let k = 0; k < falls; k++) {
      const edge = (t: number, d: number, j: number) => {
        const [y, z] = on(Math.min(1, t)),
          drop = (0.15 + 0.09 * own(j + 90)) * d;
        return [0.01 + 0.068 * Math.sin(d * 1.5), y + 0.024 - drop, z + 0.03 * d] as P3;
      };
      b.strip(
        [0, 0.35, 0.7, 1].map((d) => ({
          a: edge(k / falls, d, k),
          b: edge((k + 1) / falls, d, k + 1),
          n: [0.45 + 0.5 * d, 0.75 - 0.55 * d, 0.5 * (own(k + 70) - 0.5)] as P3,
          bones: bones((k + 0.5) / falls),
          blow: 0.8 * d ** 1.4,
        })),
        mane(0.8 + 1.1 * own(k + 40)),
      );
    }
    const locks = 46;
    for (let k = 0; k < locks; k++) {
      const t = k / (locks - 1),
        wild = own(k),
        drift = own(k + 60) - 0.5,
        layer = k % 3,
        [y, z] = on(t),
        // Fullest at the middle of the neck, hogged short by the withers.
        long = (0.17 + 0.1 * Math.sin(Math.PI * (0.15 + 0.7 * t))) * (0.75 + 0.45 * wild),
        off = layer === 2 ? -0.35 : 1;
      b.strip(
        [0, 0.2, 0.45, 0.72, 1].map((d) => {
          const out = off * (0.016 + 0.066 * Math.sin(d * 1.6) + 0.007 * layer),
            drop = long * (layer === 2 ? 0.45 : 1) * d ** 1.15,
            wide = 0.03 * (1 - 0.7 * d ** 3),
            zz = z + drift * 0.09 * d + 0.03 * d;
          return {
            a: [out - off * 0.004, y + 0.022 - drop - 0.004, zz - wide] as P3,
            b: [out + off * 0.016 * (1 - d), y + 0.022 - drop + 0.004, zz + wide] as P3,
            n: [off * (0.45 + 0.5 * d), 0.75 - 0.55 * d, 0.2 * drift] as P3,
            bones: bones(t),
            blow: 1.15 * d ** 1.4,
          };
        }),
        mane(0.8 + 0.75 * wild),
      );
    }
    for (let k = 0; k < 7; k++) {
      const x = (k - 3) * 0.013,
        wild = own(k + 200);
      b.strip(
        [0, 0.35, 0.7, 1].map((d) => ({
          a: [x * (1 + 0.5 * d) - 0.011 * (1 - 0.75 * d), 1.985 - (0.1 + 0.05 * wild) * d, -1.035 - 0.125 * d] as P3,
          b: [x * (1 + 0.5 * d) + 0.011 * (1 - 0.75 * d), 1.985 - (0.1 + 0.05 * wild) * d, -1.037 - 0.125 * d] as P3,
          n: [0.2 * x, 0.7, -0.7] as P3,
          bones: horse("head"),
          blow: 0.5 * d,
        })),
        mane(0.85 + 0.6 * wild),
      );
    }
  } else {
    const rows = crest.filter((_, i) => !far || i % 2 === 0);
    b.strip(
      rows.map(([y, z], i) => ({
        a: [-0.012, y + 0.02, z] as P3,
        b: [0.1 + 0.025 * (i % 2), y - 0.2 + 0.03 * (i % 2), z + 0.03] as P3,
        n: [0.8, 0.6, 0] as P3,
        bones: bones(i / (rows.length - 1)),
        blow: 1,
      })),
      mane(),
    );
  }
  // The tail: a dock, and hair that spreads and streams.
  const line: [number, number][] = [
      [1.37, 0.75],
      [1.26, 0.89],
      [1.06, 0.98],
      [0.82, 1.01],
      [0.6, 1.0],
    ],
    tail = (i: number) => (i < 2 ? horse("tail") : i === 2 ? horse("tail", "brush", 0.5) : horse("brush")),
    girth = near ? [0.016, 0.042, 0.05, 0.034, 0.006] : [0.035, 0.05, 0.075, 0.075, 0.015];
  b.limb(
    line.map(([y, z], i) => ({ at: [0, y, z] as P3, r: girth[i], bones: tail(i) })),
    far ? 4 : near ? 8 : 6,
    mane(near ? 0.7 : 1),
    near ? 2 : 1,
  );
  if (!near) return;
  const strands = 30;
  for (let k = 0; k < strands; k++) {
    const a = (k / strands) * Math.PI * 2,
      wild = own(k + 300),
      long = 0.8 + 0.35 * wild;
    b.strip(
      [0, 1, 2, 3, 4].map((i) => {
        const [y0, z0] = line[i],
          spread = [0.03, 0.05, 0.07, 0.08, 0.05 + 0.05 * wild][i],
          y = 1.37 - (1.37 - y0) * (i > 2 ? long : 1),
          x = Math.sin(a) * spread,
          z = z0 + Math.cos(a) * spread,
          w = [0.012, 0.02, 0.022, 0.017, 0.003][i];
        return {
          a: [x - Math.cos(a) * w, y, z + Math.sin(a) * w] as P3,
          b: [x + Math.cos(a) * w, y, z - Math.sin(a) * w] as P3,
          n: [Math.sin(a), 0.2, Math.cos(a)] as P3,
          bones: tail(i),
          blow: 0.22 * i,
        };
      }),
      mane(0.75 + 0.7 * wild),
    );
  }
}
