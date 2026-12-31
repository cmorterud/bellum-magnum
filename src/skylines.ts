// What stands on the horizon of the great battlefields, each the one thing
// everybody who fought there remembered: the wreck of the Cloth Hall over
// Ypres, the roofless basilica of Saint-Quentin behind the German line in
// March 1918, Fort Douaumont on its ridge at Verdun. They lie past the end of
// the fog, so they are drawn as flat shapes a step darker than the sky
// (src/render/set-pieces.ts), as a poster would print them. Presentation only.
import { backdropHeight, emptyBoxMesh } from "./backdrop";
import { coastalRules } from "./coastal-scenery";
import type { ArchitectureMesh } from "./architecture-geometry";
import { scatterHash } from "./ground-scatter";
import type { MapDefinition } from "./map";
import { type BeyondModels, layBeyond, noBeyondModels, type SkylineFile } from "./beyond-models";
import { pointedArch, Shape, type Band } from "./shape-builder";

export type Skyline = "cloth-hall" | "basilica" | "douaumont" | "dardanelles" | "mons";
// `depth`: how far each stands out of the sky it fades into (0 = lost in it).
// Those with the sun behind them need more, or its glow swallows them.
// `half`: half its width in metres, which the land before it darkens across
// (src/horizon-haze.ts).
export const skylineAt: Record<Skyline, { x: number; z: number; depth: number; half: number }> = {
  "cloth-hall": { x: -236, z: -20, depth: 0.38, half: 62 },
  basilica: { x: 250, z: 10, depth: 0.7, half: 84 },
  // On the hill the far ground raises for it (src/verdun-backdrop.ts).
  douaumont: { x: 268, z: -46, depth: 0.68, half: 86 },
  // Seen only from the crest and past it: the whole climb hides it.
  dardanelles: { x: 330, z: -30, depth: 0.42, half: 190 },
  // Down the Rue de Mons from Nimy, on the hill the far ground raises for it.
  mons: { x: -288, z: -18, depth: 0.4, half: 130 },
};

const rough = (n: number, salt: number) => scatterHash(Math.round(n), salt, 3, 0);
// A broken wall top: long falls and sudden steps, drawn from its own place.
const broken = (z: number, step: number, salt: number) => {
  const i = Math.floor(z / step),
    t = z / step - i;
  return rough(i, salt) * (1 - t) + rough(i + 1, salt) * t;
};
// The solid of a wall `top` high at u, with an arched light every `every`
// metres in each of the given rows.
function pierced(u: number, top: number, every: number, rows: { sill: number; spring: number; half: number }[]): Band[] {
  const c = (Math.floor(u / every) + 0.5) * every,
    bands: Band[] = [];
  let from = 0;
  for (const { sill, spring, half } of rows) {
    const open = Math.abs(u - c) < half,
      lo = Math.min(top, open ? sill : spring),
      hi = Math.min(top, open ? pointedArch(u - c, half, spring) : spring);
    bands.push([from, lo]);
    from = hi;
  }
  bands.push([from, top]);
  return bands;
}

function clothHall(s: Shape) {
  // The hall's long front, its upper wall shot away to the north.
  const rows = [
    { sill: 1.5, spring: 5.2, half: 1.35 },
    { sill: 9, spring: 11.6, half: 1.35 },
  ];
  const top = (z: number) => {
    const wreck = Math.min(1, Math.max(0, (z - 14) / 26));
    return 17.5 - broken(z, 4.2, 5) * (3 + wreck * 9) - wreck * 4;
  };
  for (const [a, b] of [
    [-46, -6.5],
    [6.5, 46],
  ])
    s.slab("stone", "#ffffff", [a, b], 100, 3, (z) => pierced(z, top(z), 4.95, rows), { alongZ: true, shade: 0.9 });
  // A turret still standing at the south corner.
  s.block("stone", "#ffffff", [0, 0, -46], [4, 23, 3], 0.82);
  // The belfry: a square tower with its top torn open, two corners standing.
  s.slab(
    "stone",
    "#ffffff",
    [-6.5, 6.5],
    40,
    12,
    (z) => {
      const crown =
        z < -4.6 ? 47 : z > 4.8 ? 41.5 : z > 2.6 ? 33 + broken(z, 1.1, 8) * 3 : 34.5 + broken(z, 1.4, 9) * 5 - Math.max(0, z + 1) * 1.6;
      const a = Math.abs(z) - 2.3,
        light = Math.abs(a) < 1.05;
      return [
        [0, light ? 20 : 26],
        [light ? pointedArch(a, 1.05, 27) : 26, crown],
      ];
    },
    { alongZ: true },
  );
  s.slab("stone", "#ffffff", [-7.2, 7.2], 1, 13.4, () => [[18, 19.2]], { alongZ: true, shade: 0.78 });
  // St Martin's beyond it: the stump of its great tower and a gable.
  s.slab("stone", "#ffffff", [47, 59], 14, 10, (z) => [[0, 29 - broken(z, 2.1, 11) * 8]], { alongZ: true, off: -14, shade: 0.94 });
  s.slab(
    "stone",
    "#ffffff",
    [60, 78],
    26,
    2,
    (z) => {
      const open = Math.abs(z - 69) < 3.6,
        top = z > 74 ? 12 - (z - 74) * 1.6 : 24 - Math.abs(z - 69) * 1.4;
      return [
        [0, open ? 5 : Math.min(11, top)],
        [open ? pointedArch(z - 69, 3.6, 11) : Math.min(11, top), top],
      ];
    },
    { alongZ: true, off: -14, shade: 0.94 },
  );
}

function basilica(s: Shape) {
  // The nave and choir wall, tall lights below and a clerestory over them,
  // open to the sky from end to end: the roof burned in August 1917.
  const rows = [
    { sill: 5, spring: 13.5, half: 1.9 },
    { sill: 22, spring: 28, half: 1.9 },
  ];
  const nave = (z: number) => 35.5 - broken(z, 3.1, 21) * 2.6 - (z > 30 ? broken(z, 5, 22) * 12 + (z - 30) * 0.3 : 0);
  s.slab("stone", "#ffffff", [-38, 48], 150, 3, (z) => pierced(z, nave(z), 6.15, rows), { alongZ: true });
  // Buttresses rising past the wall head to their pinnacles.
  for (let i = 0; i <= 14; i++) {
    const z = -38 + i * 6.15;
    if (i === 6 || i === 7) continue;
    s.slab("stone", "#ffffff", [z - 0.9, z + 0.9], 2, 6, (u) => [[0, Math.min(nave(z), 33) + 5.5 - Math.abs(u - z) * 5]], {
      alongZ: true,
      off: -2,
      shade: 0.82,
    });
  }
  // The great transept: a gable with a rose shot out of it.
  s.slab(
    "stone",
    "#ffffff",
    [-3.5, 9.5],
    44,
    9,
    (z) => {
      const u = z - 3,
        r = 3.4,
        rose = Math.abs(u) < r ? Math.sqrt(r * r - u * u) : 0,
        light = Math.abs(Math.abs(u) - 2.2) < 1.3;
      return [
        [0, light ? 6 : 18],
        [light ? pointedArch(Math.abs(u) - 2.2, 1.3, 16) : 18, 28 - rose],
        [28 + rose, Math.max(33, 45 - Math.abs(u) * 1.75) - (u > 3 ? broken(z, 0.9, 25) * 4 : 0)],
      ];
    },
    { alongZ: true, off: -3, shade: 0.93 },
  );
  // The west tower, blunt and square, its belfry open.
  s.slab(
    "stone",
    "#ffffff",
    [-54, -38],
    40,
    14,
    (z) => {
      const a = Math.abs(z + 46) - 3.2,
        light = Math.abs(a) < 1.5;
      return [
        [0, light ? 34 : 42],
        [light ? pointedArch(a, 1.5, 42) : 42, z < -52.4 || z > -39.6 ? 58 : 52 - broken(z, 2, 27) * 3],
      ];
    },
    { alongZ: true },
  );
  // The town at its feet, roofless.
  for (let i = 0; i < 26; i++) {
    const z = -110 + i * 9 + rough(i, 31) * 5,
      w = 5 + rough(i, 32) * 5,
      h = 5 + rough(i, 33) * 6,
      gable = rough(i, 34) > 0.45;
    s.slab(
      "stone",
      "#ffffff",
      [z - w / 2, z + w / 2],
      6,
      5,
      (u) => [[0, h + (gable ? 3 - (Math.abs(u - z) / w) * 6 : broken(u, 1.3, i) * 3)]],
      {
        alongZ: true,
        off: -12 + rough(i, 35) * 8,
        shade: 0.78,
      },
    );
  }
}

function douaumont(s: Shape) {
  // The earth over the concrete: a long flat back with a shoulder at each
  // end, bitten by eight months of shells.
  s.slab(
    "stone",
    "#ffffff",
    [-86, 86],
    90,
    30,
    (z) => {
      const a = Math.abs(z),
        rise = a < 46 ? 15 : a < 58 ? 15 - (a - 46) * 0.45 : Math.max(0, 9.6 - (a - 58) * 0.34);
      return [[-6, rise - broken(z, 3.7, 41) * 1.5]];
    },
    { alongZ: true },
  );
  // The gorge casemates' concrete face, its embrasures looking out over the ravine.
  s.slab(
    "stone",
    "#ffffff",
    [-30, 24],
    54,
    4,
    (z) => {
      const c = (Math.floor(z / 9) + 0.5) * 9,
        open = Math.abs(z - c) < 1.8;
      return [
        [2, open ? 8 : 11.2],
        [11.2, 17.4 - (z > 12 ? broken(z, 2, 43) * 5 : 0)],
      ];
    },
    { alongZ: true, off: -16, shade: 1.12 },
  );
  // Its steel: the 155 and the 75 raised in their turrets, and the
  // observers' bells beside them.
  const dome = (z: number, r: number, h: number, foot: number) =>
    s.posed([-6, foot, z], 0, () =>
      s.lathe(
        "stone",
        "#ffffff",
        [
          [0, r * 1.5, 2, 0.8],
          [1, r * 1.4, 2, 0.8],
          [1, r, 2, 0.62],
          [h * 0.55, r, 2, 0.62],
          [h * 0.82, r * 0.8, 2, 0.7],
          [h, r * 0.3, 2, 0.75],
        ],
        18,
      ),
    );
  dome(-20, 5.4, 7.5, 14.5);
  dome(17, 3.6, 5.5, 14.5);
  dome(-38, 1.7, 4.2, 14);
  dome(34, 1.7, 4.2, 14);
}

// The Dardanelles from Chunuk Bair, the water the whole campaign was fought to
// reach. The strait is the map's own sea, where the land behind the crest has
// fallen away to it (src/backdrop.ts); these are the hills of Asia beyond.
// Heights are from a metre under the sea.
function dardanelles(s: Shape) {
  // To the south every ridge runs down into the water, where the strait opens
  // on the Aegean; to the north it falls away behind the hills above Anzac.
  const down = (z: number, from: number, h: number) => {
    const t = Math.min(1, Math.max(0, (z - from) / 90, (-120 - z) / 115));
    return h * (1 - t * t * (3 - 2 * t));
  };
  const near = (z: number) => 24 + 6 * Math.sin(z * 0.017 + 0.4) + 4 * Math.max(0, Math.sin(z * 0.043 + 2)) + broken(z, 17, 52) * 2;
  const far = (z: number) => 41 + 5 * Math.sin(z * 0.013 + 2.2) + 7 * Math.exp(-(((z - 10) / 60) ** 2)) + broken(z, 23, 53) * 1.5;
  // Mount Ida's range, a day's march inland, nearly lost in the haze.
  const ida = (z: number) => 54 + 13 * Math.exp(-(((z + 75) / 70) ** 2)) + 3 * Math.sin(z * 0.02) + broken(z, 31, 54) * 1.2;
  for (const [top, from, off, shade] of [
    [ida, 20, 12, 0.95],
    [far, 80, 6, 0.82],
    [near, 120, 0, 0.66],
  ] as const)
    s.slab("stone", "#ffffff", [-235, 215], 190, 2, (z) => [[0, down(z, from, top(z))]], { alongZ: true, off, shade });
  // Two steamers bringing Istanbul's men down the strait.
  for (const [x, z] of [
    [-50, -34],
    [-42, 44],
  ]) {
    s.block("stone", "#ffffff", [x, 0.8, z], [0.8, 1.3, 9], 0.45);
    s.block("stone", "#ffffff", [x, 2.1, z + 0.6], [0.8, 1.1, 3], 0.45);
    s.block("stone", "#ffffff", [x, 3.2, z + 0.4], [0.8, 1.8, 0.8], 0.45);
  }
}

// Mons on its hill, whole in 1914: the baroque belfry with its bulbs, the
// long roof of Sainte-Waudru, slate roofs down both slopes and the smoking
// chimneys and spoil cones of the Borinage beyond them.
function mons(s: Shape) {
  const hill = (z: number) => 13 * Math.exp(-((z / 62) ** 2));
  // The cones: straight sides at the angle loose spoil lies at, a blunt top.
  const cone = (at: number, h: number, shade: number) => {
    const half = h * 1.45;
    s.slab(
      "stone",
      "#ffffff",
      [at - half, at + half],
      32,
      4,
      (z) => {
        const u = Math.abs(z - at) / half;
        return [[-4, Math.min(h * 0.95, h * (1 - u)) + broken(z, 5, 61) * 0.6]];
      },
      { alongZ: true, off: -14, shade },
    );
  };
  for (const [at, h, shade] of [
    [-128, 27, 1.02],
    [-92, 19, 1.08],
    [116, 31, 1.02],
    [158, 21, 1.08],
  ])
    cone(at, h, shade);
  // Works chimneys between them and the town.
  for (const [z, h] of [
    [-104, 24],
    [-74, 21],
    [83, 26],
    [92, 19],
    [138, 23],
  ])
    s.posed([-10, -4, z], 0, () =>
      s.lathe(
        "stone",
        "#ffffff",
        [
          [0, 1.3],
          [h + 2, 0.8],
          [h + 2, 1.05],
          [h + 4, 1],
        ],
        8,
      ),
    );
  // The town: street behind street of gables climbing the hill.
  for (const [row, off] of [
    [0, -6],
    [1, 0],
    [2, 6],
  ])
    for (let i = 0; i < 24; i++) {
      const z = -92 + i * 8 + rough(i, 70 + row) * 4,
        w = 6 + rough(i, 73 + row) * 4.5,
        foot = hill(z) * (1 - row * 0.3),
        eaves = foot + 5.5 + rough(i, 76 + row) * 3,
        side = rough(i, 79 + row) > 0.55;
      s.slab(
        "stone",
        "#ffffff",
        [z - w / 2, z + w / 2],
        4,
        4,
        // Gable end on, or the long side of a roof with its hips.
        (u) => [[-4, eaves + (side ? Math.min(2.6, (w / 2 - Math.abs(u - z)) * 2.4) : 3.6 * (1 - Math.abs(u - z) / (w / 2)))]],
        { alongZ: true, off, shade: 0.94 - row * 0.09 },
      );
      if (rough(i, 82 + row) > 0.4) s.block("stone", "#ffffff", [off, eaves, z + w * 0.24], [1, 4.6, 0.9], 0.8 - row * 0.05);
    }
  // Sainte-Waudru: a long high roof, buttressed, and the tower it never got.
  const w = 38,
    church = hill(w) + 2;
  s.slab(
    "stone",
    "#ffffff",
    [w - 22, w + 22],
    88,
    10,
    (z) => {
      const u = Math.abs(z - w),
        pier = (((z - w) % 5.5) + 5.5) % 5.5 < 1.1;
      return [[-4, church + Math.max(pier ? 17.5 : 15, Math.min(25, 15 + (22 - u) * 2.6))]];
    },
    { alongZ: true, off: -4, shade: 0.88 },
  );
  s.block("stone", "#ffffff", [-4, 0, w - 24], [9, church + 24, 8], 0.84);
  s.posed([-4, church + 25, w + 4], 0, () =>
    s.lathe(
      "stone",
      "#ffffff",
      [
        [0, 1.4],
        [2.4, 1.2],
        [9, 0.1],
      ],
      8,
    ),
  );
  // The belfry, 87 m in life: a plain shaft, the bell stage with its tall
  // lights, four bulbs on the corners and the great one over the lantern.
  const foot = hill(0);
  s.block("stone", "#ffffff", [-2, -4, 0], [10, foot + 36, 10], 0.86);
  s.block("stone", "#ffffff", [-2, foot + 31, 0], [11.4, 1.2, 11.4], 0.74);
  s.slab(
    "stone",
    "#ffffff",
    [-4.6, 4.6],
    46,
    9,
    (z) => {
      const a = Math.abs(z) - 2,
        light = Math.abs(a) < 0.95;
      return [
        [foot + 32, light ? foot + 35 : foot + 42],
        [light ? pointedArch(a, 0.95, foot + 41) : foot + 42, foot + 46],
      ];
    },
    { alongZ: true, off: -2, shade: 0.88 },
  );
  s.block("stone", "#ffffff", [-2, foot + 46, 0], [11, 1.1, 11], 0.74);
  const bulb = (z: number, y: number, r: number) =>
    s.posed([-2, y, z], 0, () =>
      s.lathe(
        "stone",
        "#ffffff",
        [
          [0, r * 0.72, 2, 0.78],
          [r * 1.1, r * 0.72, 2, 0.78],
          [r * 1.5, r * 1.05, 2, 0.74],
          [r * 2.1, r * 1.1, 2, 0.74],
          [r * 2.8, r * 0.66, 2, 0.76],
          [r * 3.3, r * 0.26, 2, 0.78],
          [r * 4.8, r * 0.05, 2, 0.78],
        ],
        14,
      ),
    );
  bulb(-4.2, foot + 47, 1.25);
  bulb(4.2, foot + 47, 1.25);
  bulb(0, foot + 47, 3);
  bulb(0, foot + 57.6, 1.35);
}

const builders: Record<Skyline, (s: Shape) => void> = { "cloth-hall": clothHall, basilica, douaumont, dardanelles, mons };

/** The height a skyline stands from. */
export const skylineFoot = (map: MapDefinition, kind: Skyline) =>
  Math.max(backdropHeight(map, skylineAt[kind].x, skylineAt[kind].z), map.coast ? coastalRules.seaLevel : -Infinity) - 1;

/** Those made in Blender (art/far_skyline.py). The Dardanelles are hills, and stay in code. */
export const skylineModel: Partial<Record<Skyline, SkylineFile>> = {
  "cloth-hall": "skyline_cloth_hall",
  basilica: "skyline_basilica",
  mons: "skyline_mons",
  douaumont: "skyline_douaumont",
};
// All in the one colour of the horizon, so the paints are only how light each part is.
const inks = { wall: "#f4f4f4", trim: "#ffffff", roof: "#e4e4e4", dark: "#c6c6c6", wood: "#d2d2d2" };

/** A skyline in the world's own coordinates; its colours are only light and shade. */
export function skylineMesh(map: MapDefinition, kind: Skyline, models: BeyondModels = noBeyondModels): ArchitectureMesh {
  const { x, z } = skylineAt[kind],
    file = skylineModel[kind];
  if (file && models(file)) {
    const mesh = emptyBoxMesh();
    // Its front to the field.
    layBeyond(mesh, models, { file, name: "skyline", x, y: skylineFoot(map, kind), z, yaw: (-Math.sign(x) * Math.PI) / 2, paint: inks });
    return { surface: "stone", ...mesh, uvs: Array((mesh.positions.length / 3) * 2).fill(0) };
  }
  const s = new Shape();
  s.posed([x, skylineFoot(map, kind), z], 0, () => builders[kind](s));
  return s.meshes()[0];
}
