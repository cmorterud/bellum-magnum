// The great guns' models (src/siege-guns.ts), built facing +x with the ground
// at y 0: the carriage, and the barrel standing up its own y from the
// trunnions. Big plain steps in light and dark paint, to be known at once from
// across the field.
import { Shape, type V } from "./shape-builder";
import { siegeGunRules, type SiegeGunModel } from "./siege-guns";

const steel = "#3a3d39",
  grey = "#7f8675",
  pale = "#a4a78f",
  oak = "#7a6548",
  tarred = "#4a3f32";

// A wheel or drum lying across the gun.
const wheel = (s: Shape, [x, y, z]: V, r: number, width: number, tint: string, sides = 18, rim = 1) =>
  s.posed(
    [x, y, z + width / 2],
    -Math.PI / 2,
    () =>
      s.lathe(
        "iron",
        tint,
        [
          [0, r * 0.3, 2, 0.8],
          [0, r],
          [width, r],
          [width, r * rim],
        ],
        sides,
      ),
    "x",
  );
// A dark disc proud of a wheel's faces: its hub.
const hub = (s: Shape, at: V, r: number, width: number) => wheel(s, at, r, width, steel, 10);

function howitzerCarriage(s: Shape) {
  // The platform of baulks it was bedded on.
  for (let i = 0; i < 9; i++) s.block("wood", i % 2 ? oak : "#6b583e", [-2.6 + i * 0.62, 0, 0], [0.56, 0.16, 5.2]);
  // Its belted wheels: ten flat plates hung round each rim, like a tank's track.
  for (const side of [-1, 1]) {
    const z = side * 1.85,
      r = 1.18,
      cy = r + 0.24;
    wheel(s, [0.7, cy, z], r - 0.1, 0.36, grey, 20);
    hub(s, [0.7, cy, z], 0.34, 0.6);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      s.beam(
        "iron",
        steel,
        [0.7 + Math.cos(a) * 0.3, cy + Math.sin(a) * 0.3, z],
        [0.7 + Math.cos(a) * (r - 0.15), cy + Math.sin(a) * (r - 0.15), z],
        0.14,
        0.42,
      );
    }
    for (let i = 0; i < 10; i++) {
      const a = ((i + 0.5) / 10) * Math.PI * 2,
        t = 0.34,
        cx = 0.7 + Math.cos(a) * (r + 0.02),
        y = cy + Math.sin(a) * (r + 0.02);
      s.beam(
        "iron",
        tarred,
        [cx + Math.sin(a) * t, y - Math.cos(a) * t, z],
        [cx - Math.sin(a) * t, y + Math.cos(a) * t, z],
        0.7,
        0.13,
        [0, 0, 1],
      );
    }
  }
  s.beam("iron", steel, [0.7, 1.42, -1.9], [0.7, 1.42, 1.9], 0.34);
  // The box trail, deep at the axle and running back to its spade.
  for (const side of [-1, 1])
    s.slab(
      "iron",
      grey,
      [-5.1, 1.3],
      6,
      0.2,
      (x) => {
        const t = (x + 5.1) / 6.4;
        return [[0.2 + 0.75 * t, 0.62 + 1.75 * t]];
      },
      { off: side * 0.55 },
    );
  s.block("iron", pale, [-3.6, 0.75, 0], [2.6, 0.12, 1.1]);
  s.block("iron", steel, [-5.05, 0, 0], [0.3, 0.9, 1.9]);
  // The cradle's cheeks.
  for (const side of [-1, 1])
    s.slab("iron", pale, [-0.9, 1.2], 6, 0.24, (x) => [[1.3, 3.15 - Math.abs(x - 0.2) * 1.05]], { off: side * 0.86 });
  // The shield: two sloped wings with the barrel's slot between them.
  for (const side of [-1, 1])
    s.posed([1.75, 0, 0], 0.22, () =>
      s.slab(
        "iron",
        side < 0 ? pale : "#969a84",
        side < 0 ? [-2.05, -0.62] : [0.62, 2.05],
        1,
        0.09,
        (z) => [[0.95, 3.75 - Math.max(0, Math.abs(z) - 1.2) * 0.9]],
        { alongZ: true },
      ),
    );
  // The shell hoist over the breech, and three shells as tall as a man.
  s.beam("iron", steel, [-1.9, -0.2, -1.15], [-1.9, 4.1, -1.15], 0.16);
  s.beam("iron", steel, [-1.9, 4.05, -1.25], [-1.5, 4.35, 0.5], 0.13);
  s.beam("iron", tarred, [-1.5, 4.3, 0.45], [-1.5, 3.3, 0.45], 0.04);
  for (let i = 0; i < 3; i++)
    s.posed([-1.35 - i * 0.72, 0, 1.75 + (i % 2) * 0.28], 0, () =>
      s.lathe(
        "iron",
        i === 1 ? "#6c6d5c" : "#8b8a72",
        [
          [0, 0.27],
          [1.1, 0.27],
          [1.45, 0.2],
          [1.7, 0.08],
          [1.78, 0.03],
        ],
        12,
      ),
    );
}
function howitzerBarrel(s: Shape) {
  const l = siegeGunRules["howitzer-42cm"].barrel;
  s.lathe(
    "iron",
    grey,
    [
      [-2.1, 0.62, 3, 0.7],
      [-1.9, 0.8, 3],
      [-0.9, 0.8, 3],
      [-0.9, 0.72],
      [1.9, 0.7],
      [2.0, 0.6],
      [l - 0.7, 0.52],
      [l - 0.65, 0.6],
      [l, 0.6],
      [l, 0.36, 2, 0.4],
      [l - 0.3, 0.34, 2, 0.05],
    ],
    20,
  );
  // Recoil cylinders along its back, pale against the tube.
  for (const z of [-0.34, 0.34])
    s.posed([-0.86, 0, z], 0, () =>
      s.lathe(
        "iron",
        pale,
        [
          [-1.2, 0.2],
          [2.5, 0.2],
          [2.6, 0.12],
        ],
        10,
      ),
    );
  s.block("iron", steel, [0.1, -2.35, 0], [0.9, 0.5, 1.0]);
}

// Disruptive paint, laid on in broad bands.
const bands = ["#a49d74", "#545c45", "#8f6748", "#a49d74", "#4b5341"];
function railwayCarriage(s: Shape) {
  // Two bogies of four axles.
  for (const end of [-1, 1]) {
    const cx = end * 5.6;
    for (let i = 0; i < 4; i++) {
      const x = cx + (i - 1.5) * 1.22;
      for (const z of [-0.78, 0.78]) {
        wheel(s, [x, 0.62, z], 0.48, 0.16, steel, 16);
        hub(s, [x, 0.62, z * 1.12], 0.16, 0.2);
      }
    }
    for (const z of [-1.02, 1.02]) s.block("iron", "#5e6350", [cx, 0.55, z], [5, 0.42, 0.14]);
    s.block("iron", "#6d7059", [cx, 1.0, 0], [5.1, 0.35, 2.1]);
    // Buffers.
    for (const z of [-0.7, 0.7]) s.beam("iron", steel, [end * 8.2, 1.15, z], [end * 8.75, 1.15, z], 0.32);
  }
  // The girders: deep in the belly, stepped down over the bogies.
  for (const side of [-1, 1])
    for (let k = 0; k < 5; k++) {
      const a = -8.3 + k * 3.32;
      s.slab(
        "iron",
        bands[k],
        [a, a + 3.32],
        4,
        0.2,
        (x) => {
          const m = Math.abs(x);
          return [[m > 3.4 ? 1.35 : 0.8 + (m / 3.4) ** 2 * 0.3, m > 7.4 ? 2.1 : m > 3.4 ? 2.5 : 2.95]];
        },
        { off: side * 1.02 },
      );
    }
  // Decks fore and aft, the well between them left open to the breech.
  s.block("wood", oak, [5.8, 2.42, 0], [5.0, 0.12, 2.0]);
  s.block("wood", oak, [-6.4, 2.42, 0], [3.8, 0.12, 2.0]);
  // The trunnion cheeks.
  for (const side of [-1, 1])
    s.slab("iron", "#8d8a68", [0.3, 2.5], 6, 0.26, (x) => [[2.6, 3.85 - Math.abs(x - 1.4) * 0.75]], { off: side * 0.88 });
  // The loading crane at the tail, a shell on its trolley, and the handrails.
  s.beam("iron", steel, [-7.6, 2.4, 0.7], [-7.6, 5.0, 0.7], 0.16);
  s.beam("iron", steel, [-7.7, 4.95, 0.75], [-5.6, 5.3, 0], 0.14);
  s.posed([-6.9, 2.86, -0.35], -Math.PI / 2, () =>
    s.lathe(
      "iron",
      "#8f6748",
      [
        [0, 0.24],
        [1.0, 0.24],
        [1.35, 0.15],
        [1.6, 0.03],
      ],
      12,
    ),
  );
  for (const side of [-1, 1]) {
    s.beam("iron", steel, [3.6, 3.45, side * 0.98], [8.2, 3.45, side * 0.98], 0.05);
    for (let i = 0; i < 5; i++) s.beam("iron", steel, [3.6 + i * 1.15, 2.5, side * 0.98], [3.6 + i * 1.15, 3.45, side * 0.98], 0.05);
  }
}
function railwayBarrel(s: Shape) {
  const l = siegeGunRules["railway-gun"].barrel;
  // Stepped hoops, each its own broad band of paint.
  const steps: [number, number, number][] = [
    [-3.3, -1.6, 0.66],
    [-1.6, 2.4, 0.6],
    [2.4, 5.4, 0.5],
    [5.4, 8.8, 0.42],
    [8.8, l, 0.36],
  ];
  steps.forEach(([a, b, r], i) =>
    s.lathe(
      "iron",
      bands[i],
      i === steps.length - 1
        ? [
            [a, r],
            [b - 0.5, r * 0.94],
            [b - 0.45, r * 1.12],
            [b, r * 1.12],
            [b, r * 0.6, 2, 0.3],
            [b - 0.3, r * 0.58, 2, 0.05],
          ]
        : [
            [a, i ? r : r * 0.9],
            [b, r * 0.96],
            [b, r * 0.7],
          ],
      20,
    ),
  );
  s.block("iron", steel, [0, -3.75, 0], [0.8, 0.5, 0.8]);
}

export function siegeGunMeshes(model: SiegeGunModel) {
  const carriage = new Shape(),
    barrel = new Shape();
  if (model === "howitzer-42cm") {
    howitzerCarriage(carriage);
    howitzerBarrel(barrel);
  } else {
    railwayCarriage(carriage);
    railwayBarrel(barrel);
  }
  return { carriage: carriage.meshes(), barrel: barrel.meshes() };
}
