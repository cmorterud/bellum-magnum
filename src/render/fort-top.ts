import * as pc from "playcanvas";
import type { Work } from "../engine/sliced-work";
import { lookNoise } from "../battlefield-look";
import { fortStep, inFortRect, roofArea, type FortRect } from "../fort-plan";
import { holeDepth } from "../fort-roof";
import { fortLevels, type FortLayout } from "../fort-vaux-map";
import { Builder } from "../painted-builder";
import type { Renderer } from "../rendering";
import { layBeyond } from "../beyond-models";
import { beyondModel } from "./beyond-models";
import { paintedSquares } from "./painted-show";
import { addStone } from "../loose-stone";

// The top of Fort Vaux as it is seen: torn earth over the concrete with the
// ways down cut through it, the steel domes and turret, the rubble in the two
// blown stores, and the bare hills of Verdun all round. Men stand on the boxes
// of src/fort-roof.ts; nothing here collides.
const top = fortLevels.roof,
  { gallery } = fortLevels,
  slab = 1.7;
export type Sheet = { positions: number[]; uvs: number[]; indices: number[]; colors: number[] };
export const sheet = (): Sheet => ({ positions: [], uvs: [], indices: [], colors: [] });
export const vertex = (s: Sheet, x: number, y: number, z: number, [r, g, b]: number[], u = x * 0.4, v = z * 0.4) => {
  s.positions.push(x, y, z);
  s.uvs.push(u, v);
  s.colors.push(r, g, b, 1);
  return s.positions.length / 3 - 1;
};
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * Math.max(0, Math.min(1, t)));
const earth = [0.4, 0.31, 0.23],
  turf = [0.36, 0.4, 0.21],
  burnt = [0.24, 0.2, 0.165],
  concrete = [0.42, 0.41, 0.37];

// Earth over concrete: turf in patches, burnt soil down the shell holes, and
// the concrete bare where the shells have swept it.
export function soil(x: number, z: number, depth: number) {
  const green = lookNoise(x * 0.16 + 40, z * 0.16, 0),
    fine = lookNoise(x * 1.9, z * 1.9, 0);
  let c = mix(earth, turf, (green - 0.5) * 4);
  c = mix(c, concrete, (lookNoise(x * 0.21, z * 0.21 + 90, 0) - 0.66) * 5);
  c = mix(c, burnt, depth * 2.4);
  return c.map((v) => v * (0.78 + 0.4 * fine));
}

// Every line of the grid: about `spacing` apart, and exactly along each opening.
function lines(from: number, to: number, spacing: number, cuts: number[]) {
  const n = Math.round((to - from) / spacing),
    all = Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n).filter((v) => cuts.every((c) => Math.abs(c - v) > 0.2));
  return [...all, ...cuts].sort((a, b) => a - b);
}

/** The earth of the roof round its openings; with `patch`, only what lies over that one of them. */
export function roofSheet(openings: FortRect[], patch?: FortRect) {
  const s = sheet(),
    within = (v: number, from: number | undefined, to: number | undefined) => from === undefined || (v >= from - 1e-6 && v <= to! + 1e-6),
    xs = lines(
      roofArea.x0,
      roofArea.x1,
      0.9,
      openings.flatMap((o) => [o.x0, o.x1]).filter((v, i, a) => a.indexOf(v) === i),
    ).filter((x) => within(x, patch?.x0, patch?.x1)),
    zs = lines(
      roofArea.z0,
      roofArea.z1,
      0.9,
      openings.flatMap((o) => [o.z0, o.z1]).filter((v, i, a) => a.indexOf(v) === i),
    ).filter((z) => within(z, patch?.z0, patch?.z1));
  for (const x of xs)
    for (const z of zs) {
      const depth = holeDepth(x, z),
        // A little unevenness, never over a man's feet, and none at the edges men walk off.
        rough = (lookNoise(x * 0.8, z * 0.8, 0) - 0.62) * 0.07;
      vertex(
        s,
        x,
        top - depth + (openings.some((o) => x >= o.x0 && x <= o.x1 && z >= o.z0 && z <= o.z1) ? 0 : rough),
        z,
        soil(x, z, depth),
      );
    }
  for (let i = 0; i + 1 < xs.length; i++)
    for (let j = 0; j + 1 < zs.length; j++) {
      const middle = { x: (xs[i] + xs[i + 1]) / 2, z: (zs[j] + zs[j + 1]) / 2 };
      if (!patch && openings.some((o) => inFortRect(middle, o))) continue;
      const a = i * zs.length + j,
        b = a + zs.length;
      s.indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  return s;
}

// The cut edge of the slab, down each opening, but where one opens into another.
function shaftSheet(openings: FortRect[]) {
  const s = sheet();
  for (const o of openings)
    for (const [axis, at, out] of [
      ["z", o.z0, -1],
      ["x", o.x1, 1],
      ["z", o.z1, 1],
      ["x", o.x0, -1],
    ] as const) {
      const [from, to] = axis === "z" ? [o.x0, o.x1] : [o.z0, o.z1],
        cuts = [from, to, ...openings.flatMap((q) => (axis === "z" ? [q.x0, q.x1] : [q.z0, q.z1])).filter((v) => v > from && v < to)];
      cuts.sort((p, q) => p - q);
      for (let i = 0; i + 1 < cuts.length; i++) {
        const middle = (cuts[i] + cuts[i + 1]) / 2,
          beyond = at + out * 0.01;
        if (openings.some((q) => inFortRect(axis === "z" ? { x: middle, z: beyond } : { x: beyond, z: middle }, q))) continue;
        const corner = (along: number, y: number) =>
          vertex(s, axis === "z" ? along : at, y, axis === "z" ? at : along, concrete, along * 0.4, y * 0.4);
        const [p, q] = (axis === "z") === out < 0 ? [cuts[i], cuts[i + 1]] : [cuts[i + 1], cuts[i]],
          k = [corner(p, top - slab), corner(q, top - slab), corner(q, top), corner(p, top)];
        s.indices.push(k[0], k[1], k[2], k[0], k[2], k[3]);
      }
    }
  return s;
}

// The slopes of the fort and the shelled hills beyond, out into the haze.
const reach = 230;
function landHeight(x: number, z: number) {
  const away = Math.hypot(Math.max(0, Math.abs(x) - roofArea.x1), Math.max(0, Math.abs(z) - roofArea.z1));
  if (away <= 0.01) return top;
  const down = Math.min(1, away / 26),
    fall = down * down * (3 - 2 * down) * 7.5,
    pits = (lookNoise(x * 0.23, z * 0.23, 0) - 0.5) * 2.6 * Math.min(1, away / 6),
    far = Math.max(0, away - 60) / 120,
    hills = far * far * (4 + 17 * lookNoise(x * 0.012 + 7, z * 0.012 + 3, 0));
  return top - fall + pits + hills;
}
function landSheet() {
  const s = sheet(),
    out: number[] = [];
  for (let d = 0, step = 1.8; d < reach - 61; d += step, step *= 1.075) out.push(d);
  const axis = (half: number, inner: number) => [
    ...out.map((d) => -half - d).reverse(),
    ...Array.from({ length: inner - 1 }, (_, i) => -half + (2 * half * (i + 1)) / inner),
    ...out.map((d) => half + d),
  ];
  const xs = axis(roofArea.x1, 44),
    zs = axis(roofArea.z1, 24);
  for (const x of xs)
    for (const z of zs) {
      const y = landHeight(x, z),
        pit = lookNoise(x * 0.23, z * 0.23, 0),
        c = mix(mix(earth, turf, (lookNoise(x * 0.05, z * 0.05 + 20, 0) - 0.45) * 2), burnt, (0.55 - pit) * 2.2);
      vertex(
        s,
        x,
        y,
        z,
        c.map((v) => v * (0.82 + 0.3 * lookNoise(x * 0.9, z * 0.9, 0))),
        x * 0.18,
        z * 0.18,
      );
    }
  for (let i = 0; i + 1 < xs.length; i++)
    for (let j = 0; j + 1 < zs.length; j++) {
      if (inFortRect({ x: (xs[i] + xs[i + 1]) / 2, z: (zs[j] + zs[j + 1]) / 2 }, roofArea)) continue;
      const a = i * zs.length + j,
        b = a + zs.length;
      s.indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  return s;
}

// Rubble fallen in through the two holes blown in the stores: an even slope
// over the hidden steps.
function rubbleSheet(ramps: (FortRect & { foot: number; dir: 1 | -1; base: number; steps: number })[]) {
  const s = sheet(),
    { rise, run } = fortStep;
  for (const r of ramps) {
    const across = 7,
      first = s.positions.length / 3;
    for (let i = 0; i <= r.steps; i++)
      for (let k = 0; k <= across; k++) {
        const x = r.foot + r.dir * i * run,
          z = r.z0 + ((r.z1 - r.z0) * k) / across,
          bump = (lookNoise(x * 2.7, z * 2.7, 0) - 0.4) * 0.13;
        vertex(
          s,
          x,
          r.base + Math.min(r.steps, i + 0.5) * rise + (i === r.steps ? 0 : bump),
          z,
          soil(x, z, 0.12).map((v) => v * 0.95),
          x * 0.6,
          z * 0.6,
        );
      }
    for (let i = 0; i < r.steps; i++)
      for (let k = 0; k < across; k++) {
        const a = first + i * (across + 1) + k,
          b = a + across + 1;
        if (r.dir > 0) s.indices.push(a, a + 1, b, b, a + 1, b + 1);
        else s.indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    // Its sides, down to the floor.
    for (const k of [0, across])
      for (let i = 0; i < r.steps; i++) {
        const at = [i, i + 1].flatMap((n) => {
          const j = (first + n * (across + 1) + k) * 3,
            [x, y, z] = s.positions.slice(j, j + 3),
            tone = soil(x, z + y, 0.3).map((v) => v * 0.6);
          return [vertex(s, x, y, z, tone, x * 0.6, y * 0.6), vertex(s, x, r.base, z, tone, x * 0.6, 0)];
        });
        if (r.dir > 0 === (k === 0)) s.indices.push(at[0], at[2], at[1], at[1], at[2], at[3]);
        else s.indices.push(at[0], at[1], at[2], at[1], at[3], at[2]);
      }
  }
  return s;
}

// Grit and clods, in greys that the vertices colour. Tiles.
function soilTexels(size: number) {
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const at = (n: number) => lookNoise((x / size) * n, (y / size) * n, n);
      const clods = at(24),
        v = 0.66 + 0.16 * at(9) + 0.22 * (clods - 0.5) + 0.2 * (at(96) - 0.5) - Math.max(0, 0.34 - clods) * 0.7;
      const i = (y * size + x) * 4,
        level = Math.max(0, Math.min(255, v * 255));
      out[i] = out[i + 1] = out[i + 2] = level;
      out[i + 3] = 255;
    }
  return out;
}

/** A turned shape, from its rings of radius and height. */
export function lathe(b: Builder, x: number, z: number, y: number, profile: [number, number][], hex: string, sides = 20) {
  for (let i = 0; i + 1 < profile.length; i++)
    for (let k = 0; k < sides; k++) {
      const ring = ([r, h]: [number, number], a: number): [number, number, number] => {
        const t = (a / sides) * Math.PI * 2;
        return [x + Math.cos(t) * r, y + h, z + Math.sin(t) * r];
      };
      const points = [ring(profile[i], k), ring(profile[i], k + 1), ring(profile[i + 1], k + 1), ring(profile[i + 1], k)];
      b.face(profile[i + 1][0] < 0.01 ? points.slice(0, 3) : points, rgb(hex), [x, y - 1, z]);
    }
}
/** The steel dome a man looked out of, with its slits. */
export function observationDome(b: Builder, x: number, y: number, z: number) {
  lathe(
    b,
    x,
    z,
    y,
    [
      [1.72, 0],
      [1.68, 0.4],
      [1.42, 0.72],
      [0.95, 0.94],
      [0, 1.04],
    ],
    "#565247",
    24,
  );
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.4;
    b.box(x + Math.cos(a) * 1.62, y + 0.36, z + Math.sin(a) * 1.62, 0.34, 0.09, 0.16, "#171614", -a + Math.PI / 2);
  }
}
/** The broken concrete round a cupola's foot. */
export const collar: [number, number][] = [
  [2.35, 0],
  [2.2, 0.42],
  [1.86, 0.5],
];
export const noise = (n: number) => {
  const s = Math.sin(n * 91.17 + 4.7) * 43758.5453;
  return s - Math.floor(s);
};
// Loose stone, stumps, wire and what is left of the armour, in one painted mesh.
function pieces(self: Renderer) {
  const b = new Builder(),
    fort = self.map.fort!;
  for (const box of self.map.boxes) {
    if (box.id?.startsWith("fort-dome") && !box.id.includes("cap")) {
      // The round observation dome by A, where it stays. What can go up is drawn in ./fort-breach.ts.
      lathe(b, box.x, box.z, top, collar, "#8b877b", 24);
      observationDome(b, box.x, top + 0.46, box.z);
    }
    if (box.id?.startsWith("fort-block")) {
      // Broken concrete, its iron rods sticking out.
      const seed = box.x * 3.1 + box.z;
      const tone = ["#8d897d", "#7f7b70", "#96917f"];
      const lump = (dx: number, dz: number, w: number, h: number, d: number, yaw: number, hex: string, n: number) =>
        addStone(b.mesh, { x: box.x + dx * box.w, y: top + h * 0.1, z: box.z + dz * box.d }, [w, h, d], yaw, rgb(hex), seed + n);
      lump(0, 0, box.w * 1.12, box.h * 0.98, box.d * 1.12, (noise(seed) - 0.5) * 0.3, tone[0], 0);
      lump(0.24, -0.26, box.w * 0.72, box.h * 0.78, box.d * 0.66, 0.5, tone[1], 1);
      lump(-0.28, 0.27, box.w * 0.66, box.h * 0.7, box.d * 0.62, -0.4, tone[2], 2);
      for (let k = 0; k < 9; k++) {
        const a = noise(seed + k * 2.2) * 6.3,
          size = 0.16 + noise(seed + k * 4.1) * 0.34;
        lump(Math.cos(a) * 0.68, Math.sin(a) * 0.68, size * 1.3, size * 0.5, size, a, tone[k % 3], k);
      }
      for (let k = 0; k < 4; k++)
        b.box(
          box.x + (noise(seed + k) - 0.5) * box.w * 0.7,
          top + box.h * 0.8,
          box.z + (noise(seed + k * 3) - 0.5) * box.d * 0.7,
          0.03,
          0.5 + noise(seed + k * 5) * 0.4,
          0.03,
          "#5a3b28",
          noise(seed + k * 7) * 6,
          0.5,
        );
    }
  }
  const openings = roofOpenings(fort);
  // Lumps of stone over the roof, thickest at the holes and the ways down.
  for (let i = 0; i < 520; i++) {
    const x = (noise(i * 1.7) - 0.5) * 118,
      z = (noise(i * 2.3 + 5) - 0.5) * 60,
      size = 0.07 + noise(i * 3.1) ** 3 * 0.3;
    if (openings.some((o) => x > o.x0 - 0.4 && x < o.x1 + 0.4 && z > o.z0 - 0.4 && z < o.z1 + 0.4)) continue;
    addStone(
      b.mesh,
      { x, y: top - holeDepth(x, z) + size * 0.05, z },
      [size * 1.5, size * 0.65, size * 1.1],
      noise(i) * 6,
      rgb(["#8a8577", "#77715f", "#9a9483", "#615a4b"][i % 4]),
      i,
    );
  }
  for (const r of fort.stairs.filter((s) => s.rubble))
    for (let i = 0; i < 90; i++) {
      const t = noise(i * 1.3 + r.x0),
        side = noise(i * 2.9 + r.x0) < 0.5 ? 0 : 1,
        off = noise(i * 4.1) * 1.05,
        x = r.foot + r.dir * t * r.steps * fortStep.run,
        z = side ? r.z1 - off : r.z0 + off,
        size = 0.06 + noise(i * 6.7) ** 2 * 0.24;
      addStone(
        b.mesh,
        { x, y: r.base + t * r.steps * fortStep.rise + size * 0.3, z },
        [size * 1.6, size * 0.7, size * 1.2],
        noise(i * 8) * 6,
        rgb(["#7d786b", "#6f6752", "#635b49"][i % 3]),
        i,
      );
    }
  // Wire along the foot of the slope, where the roof ends for a man.
  const wire = (x: number, z: number, dx: number, dz: number, length: number) => {
    for (let k = 0; k <= length; k += 3) {
      const px = x + dx * k,
        pz = z + dz * k,
        y = landHeight(px, pz);
      b.box(px, y - 0.2, pz, 0.08, 1.35, 0.08, "#4a3b2c", noise(k + x), (noise(k * 3 + z) - 0.5) * 0.4);
      if (k + 3 > length) continue;
      for (const h of [0.35, 0.65, 0.95]) b.box(px + dx * 1.5, y + h, pz + dz * 1.5, dx ? 3 : 0.022, 0.022, dz ? 3 : 0.022, "#4a4038");
      b.box(px + dx * 1.5, y + 0.25, pz + dz * 1.5, dx ? 3 : 0.022, 0.022, dz ? 3 : 0.022, "#4a4038", 0, 0.25);
    }
  };
  for (const s of [-1, 1]) {
    wire(-63, s * 33.4, 1, 0, 126);
    wire(s * 62.4, -33, 0, 1, 66);
  }
  // What the shells have left of the woods on the slopes.
  for (let i = 0; i < 260; i++) {
    const a = noise(i * 1.9) * Math.PI * 2,
      d = 14 + noise(i * 2.7) ** 1.4 * 120,
      x = Math.cos(a) * (61 + d),
      z = Math.sin(a) * (34 + d);
    if (Math.abs(x) < 66 && Math.abs(z) < 38) continue;
    const h = 1 + noise(i * 3.7) ** 2 * 6,
      w = 0.16 + h * 0.045;
    if (beyondModel("far_stumps")) {
      const paint = { wood: i % 3 ? "#3a3128" : "#2b2621" },
        at = { x, y: landHeight(x, z), z, yaw: noise(i) * 6, lean: (noise(i * 7) - 0.5) * 0.35 };
      layBeyond(b.mesh, beyondModel, { file: "far_stumps", name: `snag_${i % 4}`, ...at, size: [2 + h, h, 2 + h], paint });
      continue;
    }
    b.box(x, landHeight(x, z) - 0.3, z, w, h, w, i % 3 ? "#3a3128" : "#2b2621", noise(i) * 3, (noise(i * 7) - 0.5) * 0.35);
    if (h > 3) b.box(x, landHeight(x, z) + h * 0.55, z, w * 0.5, h * 0.35, w * 0.5, "#332b23", noise(i * 5) * 6, 0.9);
  }
  return b.mesh;
}
export const rgb = (hex: string): [number, number, number] => {
  const c = new pc.Color().fromString(hex).linear();
  return [c.r, c.g, c.b];
};

const waysDown = (fort: FortLayout): FortRect[] => [...fort.stairs.filter((s) => s.base === gallery), fort.yard];
/** What is cut out of the roof's earth: the ways down, and the patches that can fall in with a turret, which are laid apart. */
export const roofOpenings = (fort: FortLayout) => [...waysDown(fort), ...fort.breaches];

/** Bare earth and dusty concrete, coloured by the vertices. */
export function earthMaterial(self: Renderer): pc.Material {
  const key = "fort roof earth";
  let material = self.materials.get(key);
  if (!material) {
    const earthy = new pc.StandardMaterial();
    earthy.diffuseMap = self.texture("fort earth", 256, 256, () => soilTexels(256));
    earthy.diffuseVertexColor = true;
    earthy.gloss = 0.15;
    earthy.update();
    self.materials.set(key, (material = earthy));
  }
  return material;
}

export function* buildFortTop(self: Renderer): Work {
  const fort = self.map.fort!,
    openings = roofOpenings(fort),
    material = earthMaterial(self);
  const place = (name: string, make: () => Sheet, shadows: boolean, look: pc.Material = material) => {
    const mesh = self.modelMesh(`fort:${name}`, () => {
      const s = make();
      return { ...s, normals: pc.calculateNormals(s.positions, s.indices) };
    });
    const e = self.joint(name, self.mapRoot);
    e.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, look, e)], castShadows: shadows, receiveShadows: true });
  };
  place("the fort's roof", () => roofSheet(openings), true);
  yield "fort roof";
  place("cut edges of the roof", () => shaftSheet(waysDown(fort)), false, self.surfaceMaterial("fort-concrete", "#8d918a"));
  place("rubble in the stores", () => rubbleSheet(fort.stairs.filter((s) => s.rubble)), false);
  yield "fort roof";
  place("the hills of Verdun", landSheet, false);
  yield "fort hills";
  const loose = self.joint("wreckage on the roof", self.mapRoot);
  // Squares wider than the fort's own: the stumps on the slopes stand far apart.
  loose.addComponent("render", {
    meshInstances: paintedSquares(self, pieces(self), self.paintedMaterial(), loose, 24),
    castShadows: false,
  });
  yield "fort wreckage";
  // Tufts of what grass is left.
  const grass = self.joint("grass on the roof", self.mapRoot);
  for (let i = 0; i < 300; i++) {
    const x = (noise(i * 1.1 + 9) - 0.5) * 120,
      z = (noise(i * 2.1 + 3) - 0.5) * 62;
    if (lookNoise(x * 0.16 + 40, z * 0.16, 0) < 0.52 || holeDepth(x, z) > 0.2) continue;
    if (openings.some((o) => x > o.x0 - 0.6 && x < o.x1 + 0.6 && z > o.z0 - 0.6 && z < o.z1 + 0.6)) continue;
    const tuft = self.forestPart(
      "roof grass",
      "grass",
      i % 4,
      x,
      top - 0.05,
      z,
      0.8,
      0.22 + noise(i * 4) * 0.28,
      0.82,
      i % 3 ? "#667347" : "#797a4d",
      grass,
    );
    tuft.render!.castShadows = false;
    if (i % 60 === 59) yield "fort grass";
  }
}
