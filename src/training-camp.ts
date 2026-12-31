import { type BeyondModels, layBeyond, noBeyondModels } from "./beyond-models";
import { englishVillage } from "./beyond-places";
import type { MapDefinition } from "./map";
import { campLayout, ground } from "./camp-life";
import { Builder, hash, type CampMesh } from "./painted-builder";

// The Training Grounds as a home depot (issue 134: "lifeless, lacks vibe"):
// an immaculate British camp around the course. A hedged boundary with elms
// and fields beyond instead of the bare perimeter wall, bell-tent lines and a
// parade square with the Union Jack and a squad at drill, Nissen huts, the
// cookhouse and quartermaster's stores, a YMCA hut, horse lines and wagons,
// a light railway past the ammunition dump, whitewashed kerbstones along the
// roads and red flags flying over the ranges. Presentation only: nothing
// here collides, and the course, its routes and its stations are untouched.
// Everything solid is one vertex-coloured mesh and the foliage one more, so
// the whole camp costs a handful of draws.

export type CampFlag = { x: number; y: number; z: number; length: number; height: number; kind: "union" | "range" | "redcross" };

function boundary(solid: Builder, map: MapDefinition, models: BeyondModels) {
  const { gate } = campLayout.hedge,
    hx = map.width / 2,
    hz = map.depth / 2;
  // Meadow beyond the terrain's edge, so the hedge has land behind it, and
  // a patchwork of fields further out (they fade into the haze).
  const far = 420;
  solid.patch(
    [
      [-far, -far],
      [far, -far],
      [far, -hz],
      [-far, -hz],
    ],
    -0.02,
    "#5d6b43",
  );
  solid.patch(
    [
      [-far, hz],
      [far, hz],
      [far, far],
      [-far, far],
    ],
    -0.02,
    "#5d6b43",
  );
  solid.patch(
    [
      [-far, -hz],
      [-hx, -hz],
      [-hx, hz],
      [-far, hz],
    ],
    -0.02,
    "#5d6b43",
  );
  solid.patch(
    [
      [hx, -hz],
      [far, -hz],
      [far, hz],
      [hx, hz],
    ],
    -0.02,
    "#5d6b43",
  );
  const fields: [number, number, number, number, string][] = [
    [-150, 120, 70, 50, "#8e8a52"],
    [-40, 150, 80, 40, "#6f7a46"],
    [70, 135, 60, 45, "#9a9058"],
    [140, 20, 45, 90, "#76804b"],
    [-150, -40, 50, 80, "#868250"],
    [30, -160, 90, 45, "#6a7444"],
    [-110, -150, 70, 40, "#958d55"],
    [150, -120, 55, 60, "#7d8449"],
  ];
  for (const [x, z, w, d, hex] of fields)
    solid.patch(
      [
        [x - w / 2, z - d / 2],
        [x + w / 2, z - d / 2],
        [x + w / 2, z + d / 2],
        [x - w / 2, z + d / 2],
      ],
      -0.01,
      hex,
    );
  // Field hedges far off: low, dark, continuous.
  for (const [x, z, w, d] of fields)
    for (const [ex, ez, ew, ed] of [
      [x, z - d / 2, w, 1.4],
      [x - w / 2, z, 1.4, d],
    ] as const)
      solid.box(ex, 0, ez, ew, 2.2, ed, "#3b4a2c");
  // What closes the hedge up behind its leaves (src/camp-grounds.ts plants them).
  const { insetX, insetZ } = campLayout.hedge;
  for (const s of [-1, 1]) {
    solid.box(s * insetX, 0, 0, 0.7, 2.2, insetZ * 2, "#2f3d25");
    solid.box(0, 0, -insetZ, insetX * 2, 2.2, 0.7, "#2f3d25");
  }
  for (const [from, to] of [
    [-insetX, gate.x - gate.half - 1],
    [gate.x + gate.half + 1, insetX],
  ])
    solid.box((from + to) / 2, 0, insetZ, to - from, 2.2, 0.7, "#2f3d25");
  // The road out through the gate toward the village.
  solid.patch(
    [
      [gate.x - 2.4, campLayout.square.z + campLayout.square.d / 2],
      [gate.x + 2.4, campLayout.square.z + campLayout.square.d / 2],
      [gate.x + 2.4, 420],
      [gate.x - 2.4, 420],
    ],
    0.025,
    "#9a9079",
  );
  // The village up the road: cottages and a squat church tower, half lost in haze.
  const village = { x: -30, z: 205 };
  if (models("far_country")) {
    for (const piece of englishVillage(village)) layBeyond(solid.mesh, models, piece);
    return;
  }
  for (let i = 0; i < 9; i++) {
    const x = village.x + (hash(i + 90) - 0.5) * 60,
      z = village.z + (hash(i + 120) - 0.5) * 30,
      yaw = (hash(i + 150) - 0.5) * 0.6;
    solid.box(x, 0, z, 7, 4.2, 5, i % 3 ? "#9c8f78" : "#8b5a44", yaw);
    solid.prism(x, 4.2, z, 7.6, 5.6, 2.6, "#5a4a42", yaw);
  }
  solid.box(village.x + 8, 0, village.z - 4, 5, 15, 5, "#8f8a7c");
  solid.frustum([village.x + 8, 15, village.z - 4], [0, 1, 0], 3, 0, 9, 4, "#5a5550", false);
}

function tentLines(solid: Builder, map: MapDefinition) {
  const { tentRows, tentXs } = campLayout;
  for (const [row, z] of tentRows.entries())
    for (const [col, x] of tentXs.entries()) {
      const y = ground(map, x, z);
      // Kit laid out for inspection on a blanket outside every other front-row tent.
      if (row === 0 && col % 2 === 0) {
        solid.box(x, y, z - 3.2, 1.7, 0.03, 0.9, "#5f5b50");
        solid.box(x - 0.5, y + 0.03, z - 3.2, 0.3, 0.08, 0.2, "#7b7d72");
        solid.blob(x, y + 0.08, z - 3.2, 0.34, 0.14, 0.38, "#59573f", col);
        solid.box(x + 0.5, y + 0.03, z - 3.15, 0.45, 0.12, 0.3, "#6a6248");
      }
    }
  // A fire-bucket rack at each row's end.
  for (const z of tentRows) {
    const rx = tentXs[0] - 3.9,
      ry = ground(map, rx, z);
    solid.box(rx, ry, z, 0.1, 1.4, 0.1, "#6d5a42");
    solid.box(rx + 1.4, ry, z, 0.1, 1.4, 0.1, "#6d5a42");
    solid.box(rx + 0.7, ry + 1.3, z, 1.6, 0.1, 0.12, "#6d5a42");
    for (let k = 0; k < 4; k++) solid.frustum([rx + 0.16 + k * 0.36, ry + 0.9, z], [0, 1, 0], 0.11, 0.15, 0.3, 7, "#a3282a");
  }
  // A washing line behind the back row.
  const wz = tentRows[1] + 2.7,
    wy = ground(map, -70, wz);
  solid.box(-74, wy, wz, 0.08, 2, 0.08, "#6d5a42");
  solid.box(-62, wy, wz, 0.08, 2, 0.08, "#6d5a42");
  solid.box(-68, wy + 1.92, wz, 12, 0.02, 0.02, "#cfcab8");
  for (let i = 0; i < 9; i++) solid.box(-73 + i * 1.25, wy + 1.35, wz, 0.55, 0.55, 0.03, ["#c9c3ad", "#77704f", "#a89f84"][i % 3]);
}

function paradeSquare(solid: Builder, map: MapDefinition) {
  const { square, flagpole } = campLayout,
    y = ground(map, square.x, square.z) + 0.022;
  const x0 = square.x - square.w / 2,
    x1 = square.x + square.w / 2,
    z0 = square.z - square.d / 2,
    z1 = square.z + square.d / 2;
  solid.patch(
    [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ],
    y,
    "#7f7764",
  );
  for (let x = x0; x <= x1 + 0.01; x += 1.4) for (const z of [z0, z1]) solid.box(x, y - 0.02, z, 0.5, 0.18, 0.26, "#aca79a");
  for (let z = z0 + 1.4; z < z1; z += 1.4) for (const x of [x0, x1]) solid.box(x, y - 0.02, z, 0.26, 0.18, 0.5, "#aca79a");
  // The flagstaff, whitewashed, with its ball finial; the saluting base before it.
  const fy = ground(map, flagpole.x, flagpole.z);
  solid.box(flagpole.x, fy, flagpole.z, 1.2, 0.3, 1.2, "#e6e2d6");
  solid.pole(flagpole.x, fy + 0.3, flagpole.z, 0.1, flagpole.h - 0.3, "#ece8dc", 8, 0.055);
  solid.blob(flagpole.x, fy + flagpole.h + 0.08, flagpole.z, 0.2, 0.2, 0.2, "#b8963c");
  solid.box(flagpole.x, fy, flagpole.z - 2.2, 3.2, 0.45, 2, "#7a6a52");
  solid.box(flagpole.x, fy + 0.45, flagpole.z - 2.2, 3.3, 0.05, 2.1, "#e6e2d6");
  // Rifles piled in threes at the edge of the square while the squad drills.
  for (const [i, px] of [-8.5, -6.8, -5.1].entries()) {
    const pz = z0 + 1.6,
      py = ground(map, px, pz);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + i;
      solid.box(px + Math.sin(a) * 0.32, py, pz + Math.cos(a) * 0.32, 0.07, 1.3, 0.05, "#4f3b2a", a, -0.25);
    }
  }
  // Benches along the square's edge facing it.
  for (const bx of [x0 + 4, x0 + 9]) {
    const by = ground(map, bx, z0 - 1.4);
    solid.box(bx, by + 0.42, z0 - 1.4, 2.4, 0.06, 0.4, "#7a6243");
    for (const s of [-1, 1]) solid.box(bx + s * 1, by, z0 - 1.4, 0.08, 0.42, 0.36, "#5d4a34");
  }
}

function eastCamp(solid: Builder, map: MapDefinition) {
  const { horseLine, hutStreet } = campLayout;
  // The gravel hut street.
  const sy = ground(map, hutStreet.x, (hutStreet.z0 + hutStreet.z1) / 2);
  solid.patch(
    [
      [hutStreet.x - 1.2, hutStreet.z0],
      [hutStreet.x + 1.2, hutStreet.z0],
      [hutStreet.x + 1.2, hutStreet.z1],
      [hutStreet.x - 1.2, hutStreet.z1],
    ],
    sy + 0.02,
    "#9a9079",
  );
  // Horse lines: posts and a picket rope, horses tethered along it, hay and a trough.
  const ly = ground(map, horseLine.x, (horseLine.z0 + horseLine.z1) / 2);
  for (let z = horseLine.z0; z <= horseLine.z1 + 0.01; z += 6) solid.box(horseLine.x, ly, z, 0.16, 1.4, 0.16, "#5d4a34");
  solid.box(horseLine.x, ly + 1.2, (horseLine.z0 + horseLine.z1) / 2, 0.04, 0.04, horseLine.z1 - horseLine.z0, "#8c8270");
  const coats = ["#5b3a26", "#7a4a2a", "#2a2420", "#6f6a62", "#4a3020"];
  let k = 0;
  for (let z = horseLine.z0 + 2; z < horseLine.z1 - 1; z += 3.2, k++)
    horse(solid, horseLine.x - 1.6 - hash(k) * 0.3, ly, z, (hash(k + 9) - 0.5) * 0.25, coats[k % coats.length], hash(k + 4) < 0.4);
  solid.box(horseLine.x + 2.5, ly, horseLine.z0 + 4, 2.8, 0.7, 0.7, "#6d5a42");
  for (let i = 0; i < 6; i++)
    solid.box(horseLine.x + 3 + (i % 3) * 1.05, ly + Math.floor(i / 3) * 0.5, horseLine.z1 - 2, 1, 0.5, 0.55, "#b5a26a");
}

// A tethered horse standing at the line, from a dozen boxes; `grazing` drops its head.
function horse(solid: Builder, x: number, y: number, z: number, yaw: number, coat: string, grazing: boolean) {
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw);
  const at = (lx: number, lz: number): [number, number] => [x + lx * cy + lz * sy, z - lx * sy + lz * cy];
  // Turned a quarter, a box's lean tips it toward the horse's head.
  const side = yaw + Math.PI / 2;
  const [bx, bz] = at(0, 0);
  solid.blob(bx, y + 1.25, bz, 1.9, 0.75, 0.68, coat, Math.round(x + z));
  for (const [lx, lz] of [
    [0.65, 0.2],
    [0.65, -0.2],
    [-0.65, 0.2],
    [-0.65, -0.2],
  ]) {
    const [px, pz] = at(lx, lz);
    solid.box(px, y, pz, 0.14, 1.0, 0.16, coat, yaw);
    solid.box(px, y, pz, 0.15, 0.14, 0.17, "#2a2420", yaw);
  }
  const neck = grazing ? 2.0 : 0.6,
    length = grazing ? 0.85 : 0.75;
  const [nx, nz] = at(0.82, 0);
  solid.box(nx, y + 1.35, nz, 0.28, length, 0.3, coat, side, neck);
  const [hx, hz] = at(0.82 + Math.sin(neck) * length, 0),
    hy = y + 1.35 + Math.cos(neck) * length;
  solid.box(hx, hy - 0.1, hz, 0.24, 0.6, 0.26, coat, side, grazing ? 2.7 : 2.0);
  solid.box(nx, y + 1.45, nz, 0.06, length * 0.9, 0.31, "#2a2420", side, neck);
  const [tx, tz] = at(-0.92, 0);
  solid.box(tx, y + 1.5, tz, 0.1, 0.8, 0.12, "#2a2420", side, -2.8);
}

function railway(solid: Builder, map: MapDefinition) {
  const { railway: rail, dump } = campLayout,
    hx = map.width / 2 - 2;
  const y = ground(map, 0, rail.z);
  // Ballast bed, sleepers and two light rails across the back of the depot.
  solid.patch(
    [
      [-hx, rail.z - 0.9],
      [hx, rail.z - 0.9],
      [hx, rail.z + 0.9],
      [-hx, rail.z + 0.9],
    ],
    y + 0.02,
    "#7d7466",
  );
  for (let x = -hx + 0.4; x < hx; x += 0.9) solid.box(x, y + 0.02, rail.z, 0.16, 0.07, 1.25, "#4d4032");
  for (const s of [-1, 1]) solid.box(0, y + 0.09, rail.z + s * 0.3, hx * 2, 0.06, 0.05, "#5a5550");
  // A petrol tractor and its train of trucks waiting at the dump.
  const lx = dump.x0 - 6;
  solid.box(lx, y + 0.35, rail.z, 2.8, 0.9, 1.1, "#3f4a39");
  solid.box(lx - 0.9, y + 1.25, rail.z, 0.9, 0.9, 1.15, "#3f4a39");
  solid.box(lx - 0.9, y + 2.15, rail.z, 1.2, 0.08, 1.35, "#2f3530");
  for (const dx of [-0.8, 0.8]) for (const s of [-1, 1]) wheelAcross(solid, lx + dx, y + 0.08, rail.z + s * 0.36, 0.3);
  for (let i = 0; i < 4; i++) {
    const tx = lx + 4 + i * 3.6;
    solid.box(tx, y + 0.45, rail.z, 3.1, 0.12, 1.2, "#5d4a34");
    for (let c = 0; c < 4; c++) solid.box(tx + (c < 2 ? -0.7 : 0.7), y + 0.57, rail.z + (c % 2 ? 0.28 : -0.28), 0.9, 0.38, 0.5, "#6f6146");
    for (const dx of [-1, 1]) for (const s of [-1, 1]) wheelAcross(solid, tx + dx, y + 0.08, rail.z + s * 0.36, 0.22);
  }
}
function wheelAcross(solid: Builder, x: number, y: number, z: number, r: number) {
  solid.frustum([x, y + r - 0.08, z - 0.04], [0, 0, 1], r, r, 0.08, 8, "#2d2a26");
}

function flagpoles(solid: Builder, map: MapDefinition): CampFlag[] {
  const { flagpole, rangeFlags, medical, magazine } = campLayout;
  const flags: CampFlag[] = [
    { x: flagpole.x, y: ground(map, flagpole.x, flagpole.z) + flagpole.h - 0.15, z: flagpole.z, length: 2.6, height: 1.3, kind: "union" },
  ];
  // Red flags fly over the butts while a range is in use.
  for (const f of [...rangeFlags, { x: magazine.x - 3.2, z: magazine.z }]) {
    const y = ground(map, f.x, f.z);
    solid.pole(f.x, y, f.z, 0.05, 4.2, "#e4e0d4", 5, 0.035);
    flags.push({ x: f.x, y: y + 4.1, z: f.z, length: 1.3, height: 0.8, kind: "range" });
  }
  const my = ground(map, medical.x - 3.4, medical.z + 3.4);
  solid.pole(medical.x - 3.4, my, medical.z + 3.4, 0.05, 4.6, "#e4e0d4", 5, 0.035);
  flags.push({ x: medical.x - 3.4, y: my + 4.5, z: medical.z + 3.4, length: 1.3, height: 0.85, kind: "redcross" });
  return flags;
}

export type TrainingCamp = { solid: CampMesh; flags: CampFlag[] };
export function trainingCamp(map: MapDefinition, models: BeyondModels = noBeyondModels): TrainingCamp {
  const solid = new Builder();
  boundary(solid, map, models);
  tentLines(solid, map);
  paradeSquare(solid, map);
  eastCamp(solid, map);
  railway(solid, map);
  const flags = flagpoles(solid, map);
  return { solid: solid.mesh, flags };
}

// Cloth pictures for the camp's flags, sRGB RGBA, `width` x `height`.
// The Union Flag of the day (navy field, the white-edged red saltire and
// cross); the plain red range flag; the Red Cross on white.
export function campFlagPixels(kind: CampFlag["kind"], width = 64, height = 32) {
  const out = new Uint8Array(width * height * 4);
  const navy = [26, 38, 92],
    red = [184, 32, 40],
    white = [236, 232, 222];
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const u = (i + 0.5) / width,
        v = (j + 0.5) / height;
      let c = red;
      if (kind === "redcross") {
        const du = Math.abs(u - 0.5) * 2,
          dv = Math.abs(v - 0.5);
        c = (du < 0.13 && dv < 0.32) || (dv < 0.13 && du < 0.32) ? red : white;
      }
      if (kind === "union") {
        // Distance from each diagonal, in units of the flag's height.
        const x = u * 2,
          y = v,
          d1 = Math.abs(x - 2 * y) / Math.sqrt(5),
          d2 = Math.abs(x - 2 * (1 - y)) / Math.sqrt(5);
        const diag = Math.min(d1, d2),
          crossH = Math.abs(v - 0.5),
          crossV = Math.abs(u - 0.5) * 2;
        c = navy;
        if (diag < 0.1) c = white;
        if (diag < 0.04) c = red;
        if (crossH < 0.17 || crossV < 0.17) c = white;
        if (crossH < 0.1 || crossV < 0.1) c = red;
      }
      out.set([...c, 255], (j * width + i) * 4);
    }
  return out;
}
