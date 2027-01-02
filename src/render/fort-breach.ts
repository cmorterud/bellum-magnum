// Fort Vaux's gun turret blown open (src/fort-breach.ts), drawn. The roof's
// earth, the vault and the arch over that corner of the casemate are laid apart
// from the rest of the fort, with the turret on top; what is left of them, the
// heap and the daylight down it, is built with the fort and kept out of sight.
// So the blast itself makes nothing: one is put out and the other in, and the
// lid goes up. Whoever joins later finds the hole. Where both turrets go, each
// of these is one mesh for the two, the second turned over from the first.
import * as pc from "playcanvas";
import { breachRamp, breachRim, lidLies, turretAt } from "../fort-breach";
import { fortStep, type FortRect } from "../fort-plan";
import { holeDepth, roofHeight } from "../fort-roof";
import { fortLevels, fortVault, fortVaultHeight, type FortRoom } from "../fort-vaux-map";
import { lookNoise } from "../battlefield-look";
import { addStone } from "../loose-stone";
import { momentLands } from "../moments";
import type { MomentPlan } from "../moment-plan";
import { Builder, type P3 } from "../painted-builder";
import type { Renderer } from "../rendering";
import {
  collar,
  earthMaterial,
  lathe,
  noise,
  observationDome,
  rgb,
  roofOpenings,
  roofSheet,
  sheet,
  soil,
  vertex,
  type Sheet,
} from "./fort-top";
import { vaultArchSheets } from "./fort-stone";
import { uploadPainted } from "./painted-show";
import type { RenderScene } from "./scene";
import { color, fortLightLift } from "./shared";

const { gallery, roof: top } = fortLevels;
const greys = ["#8a8577", "#77715f", "#9a9483", "#6a6353"];

/** A barrel vault's underside; what falls of it is cut out, or with `falls` is all there is of it. */
export function vaultSheet(room: FortRoom, holes: FortRect[] = [], falls = false) {
  const { segments } = fortVault,
    edge = (i: number) => room.z0 + ((room.z1 - room.z0) * i) / segments,
    // Straight from rib to rib, wherever it is cut.
    height = (z: number) => {
      const at = ((z - room.z0) / (room.z1 - room.z0)) * segments,
        i = Math.max(0, Math.min(segments - 1, Math.floor(at + 1e-6)));
      return fortVaultHeight(i / segments) + (fortVaultHeight((i + 1) / segments) - fortVaultHeight(i / segments)) * (at - i);
    },
    sorted = (values: number[]) => values.sort((a, b) => a - b).filter((v, i, all) => !i || v - all[i - 1] > 1e-6);
  const cut = holes.find((h) => h.x0 > room.x0 && h.x1 < room.x1),
    xs = sorted([room.x0, room.x1, ...(cut ? [cut.x0, cut.x1] : [])]),
    zs = sorted([...Array.from({ length: segments + 1 }, (_, i) => edge(i)), ...(cut ? [cut.z0, cut.z1] : [])]);
  const positions: number[] = [],
    uvs: number[] = [],
    indices: number[] = [];
  for (const z of zs)
    for (const x of xs) {
      positions.push(x, height(z), z);
      uvs.push(x / 3.8, z / 3.8);
    }
  for (let i = 0; i + 1 < zs.length; i++)
    for (let k = 0; k + 1 < xs.length; k++) {
      const x = (xs[k] + xs[k + 1]) / 2,
        z = (zs[i] + zs[i + 1]) / 2,
        inside = !!cut && x > cut.x0 && x < cut.x1 && z > cut.z0 && z < cut.z1;
      if (inside !== falls) continue;
      const a = i * xs.length + k,
        b = a + xs.length;
      indices.push(a, a + 1, b + 1, a, b + 1, b);
    }
  return { positions, uvs, indices, normals: pc.calculateNormals(positions, indices) };
}

// ---------------------------------------------------------------------------
// The turret as it stands, and its lid by itself.
const lidProfile: [number, number][] = [
  [1.84, 0.46],
  [1.84, 1.02],
  [1.6, 1.24],
  [1.05, 1.42],
  [0, 1.5],
];
/** The inside of a lid, which shows once it lies on its back: a dark dish. */
function dish(b: Builder, r0: number) {
  const inner: [number, number][] = [
    [r0, 0.02],
    [r0 - 0.14, 0.02],
    [r0 - 0.29, 0.5],
    [0, 0.72],
  ];
  for (let i = 0; i + 1 < inner.length; i++)
    for (let k = 0; k < 24; k++) {
      const at = ([r, h]: [number, number], n: number): P3 => [Math.cos((n / 12) * Math.PI) * r, h, Math.sin((n / 12) * Math.PI) * r],
        points = [at(inner[i], k), at(inner[i], k + 1), at(inner[i + 1], k + 1), at(inner[i + 1], k)];
      b.face(inner[i + 1][0] ? points : points.slice(0, 3), rgb(i ? "#25231f" : "#3d3b35"), [0, 6, 0]);
    }
}
/** The steel lid with its two short 75s, one split by an older charge, about its own foot. */
function lidMesh() {
  const b = new Builder();
  lathe(
    b,
    0,
    0,
    0,
    lidProfile.map(([r, h]) => [r, h - 0.46]),
    "#4c4b45",
    24,
  );
  b.box(-0.42, 0.26, -2.02, 0.16, 0.16, 0.75, "#34342f");
  b.box(0.42, 0.24, -1.95, 0.16, 0.16, 0.5, "#2c2b27", 0.2);
  dish(b, 1.84);
  for (const x of [-0.42, 0.42]) b.box(x, -0.12, -0.2, 0.2, 0.34, 2.1, "#312f2a");
  b.box(0, -0.2, 0.3, 1.9, 0.16, 0.22, "#3a382f");
  return b.mesh;
}
function domeMesh() {
  const b = new Builder();
  observationDome(b, 0, 0, 0);
  dish(b, 1.72);
  return b.mesh;
}
type Shape = { positions: number[]; indices: number[]; normals?: number[]; colors: number[]; uvs?: number[] };
/** The same for every turret there is: as it was made for the east, and turned over for the west. */
function bothSides<S extends Shape>(make: () => S, holes: FortRect[]): S {
  const one = make();
  if (holes.length < 2) return one;
  const n = one.positions.length / 3,
    over = (v: number, i: number) => (i % 3 ? v : -v),
    turned: number[] = [];
  for (let i = 0; i < one.indices.length; i += 3) turned.push(one.indices[i] + n, one.indices[i + 2] + n, one.indices[i + 1] + n);
  return {
    ...one,
    positions: [...one.positions, ...one.positions.map(over)],
    ...(one.normals ? { normals: [...one.normals, ...one.normals.map(over)] } : {}),
    ...(one.uvs ? { uvs: [...one.uvs, ...one.uvs] } : {}),
    colors: [...one.colors, ...one.colors],
    indices: [...one.indices, ...turned],
  };
}
/** Several sheets as one. */
function asOne<S extends { positions: number[]; indices: number[] }>(sheets: S[]): S {
  const all = { ...sheets[0] } as Record<string, number[]>;
  for (const s of sheets.slice(1) as unknown as Record<string, number[]>[]) {
    const n = all.positions.length / 3;
    for (const key of Object.keys(all)) all[key] = [...all[key], ...(key === "indices" ? s[key].map((i) => i + n) : s[key])];
  }
  return all as unknown as S;
}
const over = (r: FortRect, x: number, z: number, by = 0) => x > r.x0 - by && x < r.x1 + by && z > r.z0 - by && z < r.z1 + by;

function standingMesh(hole: FortRect) {
  const b = new Builder();
  lathe(b, turretAt.x, turretAt.z, top, collar, "#8b877b", 24);
  for (let i = 0; i < 26; i++) {
    const x = hole.x0 + noise(i * 1.7 + 3) * (hole.x1 - hole.x0),
      z = hole.z0 + noise(i * 2.3 + 8) * (hole.z1 - hole.z0),
      size = 0.07 + noise(i * 3.1) ** 3 * 0.3;
    if (Math.hypot(x - turretAt.x, z - turretAt.z) < 2.3) continue;
    addStone(
      b.mesh,
      { x, y: top - holeDepth(x, z) + size * 0.05, z },
      [size * 1.5, size * 0.65, size * 1.1],
      noise(i) * 6,
      rgb(greys[i % 4]),
      i,
    );
  }
  return b.mesh;
}

// ---------------------------------------------------------------------------
// What it leaves.
const { rise, run } = fortStep;
/** How high the heap lies over the casemate's floor. Men stand on the steps and shelves of src/fort-breach.ts under it. */
export function heapHeight(x: number, z: number) {
  const ramp = Math.max(0, Math.min(breachRamp.steps * rise, ((breachRamp.foot - x) / run + 0.5) * rise)),
    beside = z - breachRamp.z1,
    ease = (from: number, to: number) => {
      const t = Math.max(0, Math.min(1, (beside - from) / (to - from)));
      return t * t * (3 - 2 * t);
    };
  let h = ramp;
  if (beside > 0) h -= 1.75 * ease(0, 0.35) + 1.8 * ease(0.7, 1) + 7 * ease(1.45, 1.95);
  // Its back, against the casemate's end wall.
  if (x < breachRamp.x0) h -= (breachRamp.x0 - x) * 11;
  return h;
}
function heapSheet() {
  const s = sheet(),
    step = 0.3,
    across = 17,
    along = Math.round((breachRamp.foot + 1.4 - 22.25) / step),
    at = (i: number, k: number) => {
      const x = 22.25 + i * step,
        z = -6.78 + k * step,
        h = heapHeight(x, z),
        beside = z > breachRamp.z1,
        rough =
          (lookNoise(x * 2.7, z * 2.7, 0) - 0.4) * (beside ? 0.5 : 0.13) + (beside ? (lookNoise(x * 0.9, z * 0.9, 4) - 0.5) * 0.5 : 0);
      // It thins out over the floor at its foot.
      const skirt = h <= 0 ? -0.03 : Math.min(1, h / 0.3);
      return { x, y: gallery + Math.max(-0.03, h) + (skirt > 0 ? rough * skirt : 0), z, h };
    };
  for (let i = 0; i <= along; i++)
    for (let k = 0; k <= across; k++) {
      const p = at(i, k),
        // Concrete broken small, with the roof's earth run down through it.
        pale = lookNoise(p.x * 1.1 + 9, p.z * 1.1, 0);
      vertex(
        s,
        p.x,
        p.y,
        p.z,
        soil(p.x, p.z, pale > 0.5 ? 0.05 : 0.2).map((v, n) => v * 0.55 + [0.4, 0.385, 0.34][n] * pale * 0.75),
        p.x * 0.6,
        (p.z + p.y) * 0.6,
      );
    }
  const row = across + 1;
  for (let i = 0; i < along; i++)
    for (let k = 0; k < across; k++) {
      if ([at(i, k), at(i + 1, k), at(i, k + 1), at(i + 1, k + 1)].every((p) => p.h <= 0)) continue;
      const a = i * row + k,
        b = a + row;
      s.indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  return s;
}
/** The broken edge all round, from the grass down to the vault, ragged and leaning in. */
function edgeSheet(hole: FortRect, vault: (z: number) => number) {
  const s = sheet(),
    sides: [x0: number, z0: number, x1: number, z1: number, inX: number, inZ: number][] = [
      [hole.x0, hole.z0, hole.x1, hole.z0, 0, 1],
      [hole.x1, hole.z0, hole.x1, hole.z1, -1, 0],
      [hole.x1, hole.z1, hole.x0, hole.z1, 0, -1],
      [hole.x0, hole.z1, hole.x0, hole.z0, 1, 0],
    ];
  const earth = [0.3, 0.235, 0.17],
    concrete = [0.46, 0.445, 0.4];
  for (const [n, [x0, z0, x1, z1, inX, inZ]] of sides.entries()) {
    const long = Math.hypot(x1 - x0, z1 - z0),
      count = Math.ceil(long / 0.4),
      rows = 6,
      first = s.positions.length / 3;
    for (let i = 0; i <= count; i++) {
      const x = x0 + ((x1 - x0) * i) / count,
        z = z0 + ((z1 - z0) * i) / count,
        high = top - holeDepth(x, z),
        low = gallery + vault(z) - 0.03;
      for (let k = 0; k <= rows; k++) {
        const t = k / rows,
          // None at the corners, where two sides meet, nor at the grass, which it has to join.
          free = Math.min(1, i, count - i) * Math.min(1, k),
          lean = free * (0.04 + 0.34 * lookNoise(i * 0.7 + n * 13, k * 0.8, 2) * Math.sin(Math.PI * Math.min(1, t * 1.15))),
          shade = (0.6 + 0.55 * lookNoise(i * 1.3, k * 1.7 + n * 5, 3)) * (1 - 0.25 * t);
        vertex(
          s,
          x + inX * lean,
          high + (low - high) * t,
          z + inZ * lean,
          (t < 0.3 ? earth : concrete).map((v) => v * shade),
          (i * 0.4) / 2,
          (high - (high - low) * t) / 2,
        );
      }
    }
    for (let i = 0; i < count; i++)
      for (let k = 0; k < rows; k++) {
        const a = first + i * (rows + 1) + k,
          b = a + rows + 1;
        s.indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
  }
  return s;
}
/** Lumps round the rim and down the heap, slabs of the roof, and the iron that held it. */
function wreckMesh(hole: FortRect, vault: (z: number) => number) {
  const b = new Builder();
  const lump = (x: number, y: number, z: number, size: [number, number, number], yaw: number, hex: string, seed: number) =>
    addStone(b.mesh, { x, y, z }, size, yaw, rgb(hex), seed);
  for (const [n, r] of breachRim.entries()) {
    const w = r.x1 - r.x0,
      d = r.z1 - r.z0,
      x = (r.x0 + r.x1) / 2,
      z = (r.z0 + r.z1) / 2,
      long = Math.max(w, d),
      parts = Math.round(long / 0.85);
    for (let i = 0; i < parts; i++) {
      const off = ((i + 0.5) / parts - 0.5) * long,
        px = x + (w > d ? off : 0),
        pz = z + (w > d ? 0 : off),
        h = r.h * (0.78 + 0.34 * noise(n * 7 + i));
      lump(px, roofHeight(px, pz) + h * 0.06, pz, [1.15, h, 0.98], noise(n + i * 3) * 6, greys[(n + i) % 3], n * 5 + i);
    }
    for (let i = 0; i < 9; i++) {
      const px = x + (noise(n * 9 + i) - 0.5) * (w + 1.3),
        pz = z + (noise(n * 11 + i * 3) - 0.5) * (d + 1.3),
        size = 0.12 + 0.3 * noise(i * 5 + n) ** 2;
      if (over(hole, px, pz)) continue;
      lump(px, roofHeight(px, pz), pz, [size * 1.4, size * 0.8, size], i, greys[i % 4], i + n);
    }
  }
  // Slabs of the roof thrown back on the grass, with the iron still in them.
  for (const [x, z, w, d, yaw, lean] of [
    [24.3, -0.55, 1.5, 0.95, 0.5, -0.42],
    [28.6, -0.5, 1.7, 0.9, -0.35, -0.5],
    [27.6, -7.25, 1.6, 0.9, 2.9, -0.45],
    [32, -2.7, 1.3, 1, 1.9, -0.35],
    [22.1, -2, 1.2, 0.9, 4.4, -0.45],
  ]) {
    const y = roofHeight(x, z) + 0.34;
    b.box(x, y, z, w, 0.36, d, "#9b9789", yaw, lean);
    for (let k = 0; k < 3; k++)
      b.box(x + (k - 1) * 0.3, y + 0.16, z, 0.03, 0.03, d + 0.7 + noise(k + x) * 0.5, "#5a3b28", yaw + (k - 1) * 0.15, lean);
  }
  for (let i = 0; i < 150; i++) {
    const x = 22.6 + noise(i * 1.3) * 10,
      beside = noise(i * 2.9) < 0.6,
      z = beside ? breachRamp.z1 + 0.1 + noise(i * 4.1) * 2 : -6.7 + noise(i * 4.1) * 2.9,
      h = heapHeight(x, z),
      size = beside ? 0.16 + noise(i * 6.7) ** 2 * 0.62 : 0.06 + noise(i * 6.7) ** 2 * 0.2;
    if (h < 0.05 && noise(i * 9) < 0.5) continue;
    lump(x, gallery + Math.max(0, h) + size * 0.15, z, [size * 1.5, size * 0.75, size * 1.15], noise(i * 8) * 6, greys[i % 4], i);
  }
  // Whole slabs of the roof, slid down the side of it.
  for (const [x, z, w, d, yaw, lean] of [
    [24.6, -2.95, 1.9, 1.3, 0.3, 0.75],
    [27.1, -2.8, 1.6, 1.5, -0.5, 0.9],
    [29.4, -3, 1.5, 1, 0.9, 0.6],
    [26, -2.15, 1.2, 1.1, 1.2, 0.35],
  ]) {
    const y = gallery + Math.max(0, heapHeight(x, z)) - 0.1;
    b.box(x, y, z, w, 0.34, d, "#8f8b7e", yaw, lean);
    for (let k = 0; k < 3; k++)
      b.box(
        x + (k - 1) * w * 0.3,
        y + 0.14,
        z + 0.2,
        0.03,
        0.03,
        d + 0.5 + noise(k + x) * 0.5,
        "#5a3b28",
        yaw + (k - 1) * 0.12,
        lean - 0.12,
      );
  }
  // Rods out of the broken edge, bent down by what hung on them.
  for (let i = 0; i < 20; i++) {
    const south = i % 2 > 0,
      x = hole.x0 + 0.5 + noise(i * 3.3) * (hole.x1 - hole.x0 - 1),
      z = south ? hole.z1 : hole.z0,
      y = Math.max(gallery + vault(z) + 0.15, top - 1.3) + noise(i * 2.1) * 0.5;
    // Over the way down they hang clear of a man's head.
    if (!south && x > 24.5) continue;
    b.box(x, y, z, 0.03, 0.03, 0.9 + noise(i) * 0.5, "#5a3b28", (south ? Math.PI : 0) + (noise(i * 5) - 0.5), south ? 0.5 : -0.1);
  }
  return b.mesh;
}

interface BreachView {
  whole: pc.Entity;
  broken: pc.Entity;
  lids: { entity: pc.Entity; side: 1 | -1 }[];
  open: boolean;
  /** The bang its effects are at, and the seconds past it at the last frame. */
  at: number;
  seconds: number;
}
const views = new WeakMap<Renderer, BreachView>();

export function buildFortBreach(self: Renderer) {
  views.delete(self);
  const plan = self.map.moment,
    fort = self.map.fort!,
    { breaches } = fort,
    [hole] = breaches;
  if (plan?.fall.kind !== "breach") return;
  const vaulted = fort.rooms.filter((r) => r.vault && breaches.some((h) => h.x0 > r.x0 && h.x1 < r.x1)),
    casemate = fort.rooms.find((r) => r.id === "casemate")!,
    vault = (z: number) => fortVaultHeight((z - casemate.z0) / (casemate.z1 - casemate.z0));
  const whole = self.joint("turret standing", self.mapRoot),
    broken = self.joint("turret blown open", self.mapRoot);
  const show = (name: string, parent: pc.Entity, mesh: pc.Mesh, look: pc.Material, castShadows: boolean) => {
    const e = self.joint(name, parent);
    e.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, look, e)], castShadows, receiveShadows: true });
    return e;
  };
  const sheetMesh = (name: string, make: () => Sheet) =>
    self.modelMesh(`fort:${name}:${breaches.length}`, () => {
      const s = make();
      return { ...s, normals: pc.calculateNormals(s.positions, s.indices) };
    });
  const earthy = earthMaterial(self),
    stone = self.surfaceMaterial("fort-concrete", "#8d918a"),
    painted = self.paintedMaterial();
  show(
    "earth under the turret",
    whole,
    sheetMesh("turret earth", () => asOne(breaches.map((h) => roofSheet(roofOpenings(fort), h)))),
    earthy,
    true,
  );
  show(
    "vault under the turret",
    whole,
    self.modelMesh(`vault:falls:${breaches.length}`, () => asOne(vaulted.map((r) => vaultSheet(r, breaches, true)))),
    stone,
    // The earth over it keeps the sun out.
    false,
  ).setLocalPosition(0, casemate.y, 0);
  show(
    "arch under the turret",
    whole,
    self.modelMesh(`fort:arches fall:${breaches.length}`, () => vaultArchSheets(fort).falls),
    self.surfaceMaterial("fort-stone", "#b3a891"),
    false,
  );
  show(
    "turret collar",
    whole,
    uploadPainted(
      self,
      bothSides(() => standingMesh(hole), breaches),
    ),
    painted,
    false,
  );
  show(
    "heap under the turret",
    broken,
    sheetMesh("turret heap", () => bothSides(heapSheet, breaches)),
    earthy,
    true,
  );
  show(
    "broken edge of the roof",
    broken,
    sheetMesh("turret edge", () => bothSides(() => edgeSheet(hole, vault), breaches)),
    earthy,
    false,
  );
  show(
    "wreck of the turret",
    broken,
    uploadPainted(
      self,
      bothSides(() => wreckMesh(hole, vault), breaches),
    ),
    painted,
    true,
  );
  // Daylight where the lamps were.
  for (const h of breaches) {
    const day = self.joint("daylight through the roof", broken, Math.sign(h.x0) * 27, gallery + 4.3, -2.6);
    day.addComponent("light", {
      type: "omni",
      color: color("#cfdfe8"),
      intensity: 2.2 * fortLightLift.intensity,
      range: 10.5 * fortLightLift.range,
      castShadows: false,
    });
  }
  // What fallen men and rifles lie on.
  for (const [parent, boxes] of [
    [whole, self.map.boxes.filter((b) => b.id?.startsWith(plan.pieces!))],
    [broken, plan.leaves],
  ] as const)
    for (const b of boxes) {
      const body = self.joint(b.id!, parent, b.x, (b.baseY ?? 0) + b.h / 2, b.z);
      body.addComponent("collision", { type: "box", halfExtents: new pc.Vec3(b.w / 2, b.h / 2, b.d / 2) });
      body.addComponent("rigidbody", { type: "static", friction: 0.6 });
    }
  const lids = breaches.map((h) => {
    const east = h.x0 > 0;
    return {
      entity: show("turret lid", self.mapRoot, uploadPainted(self, east ? lidMesh() : domeMesh()), painted, true),
      side: east ? (1 as const) : (-1 as const),
    };
  });
  breachViewOf(self, { whole, broken, lids });
}
/** Keeps it for the frames to come, standing. */
export function breachViewOf(self: Renderer, parts: Pick<BreachView, "whole" | "broken" | "lids">): BreachView {
  const view = { ...parts, open: false, at: -1, seconds: -Infinity };
  view.broken.enabled = false;
  poseLid(view, -1);
  views.set(self, view);
  return view;
}

// The second turret goes this long after the first.
const later = 0.3,
  flight = { seconds: 2.5, height: 11 },
  turned = new pc.Quat(),
  flat = new pc.Quat(),
  // On its back, a little down on one side.
  lies = new pc.Quat().setFromEulerAngles(174, 35, 5);
/** Where the lid is, so many seconds after the bang: up over the fort, turning over, and down on its back. */
export function lidAt(seconds: number) {
  const t = Math.max(0, Math.min(1, seconds / flight.seconds)),
    from = top + 0.46,
    to = top + 1.02;
  return {
    x: turretAt.x + (lidLies.x - turretAt.x) * t,
    y: from + (to - from) * t + 4 * flight.height * t * (1 - t),
    z: turretAt.z + (lidLies.z - turretAt.z) * t,
    t,
  };
}
function poseLid(view: BreachView, seconds: number) {
  for (const { entity, side } of view.lids) {
    const { x, y, z, t } = lidAt(seconds - (side < 0 ? later : 0));
    entity.setPosition(x * side, y, z);
    turned.setFromEulerAngles(-540 * t, 20 * t * side, 200 * t * (1 - t) * side);
    // The last of its turning brings it to how it lies.
    const settle = Math.max(0, (t - 0.8) / 0.2);
    entity.setRotation(flat.slerp(turned, lies, settle * settle));
  }
}

export function drawFortBreach(self: Renderer, g: Pick<RenderScene, "moment">, tick: number) {
  const view = views.get(self),
    plan = self.map.moment,
    m = g.moment;
  if (!view || !m || !plan) return;
  const gone = m.stage === "falling" || m.stage === "down",
    seconds = (tick - m.at) / 30;
  if (view.open !== gone) {
    view.open = gone;
    view.whole.enabled = !gone;
    view.broken.enabled = gone;
    // Marks on the world, not on the roof: they go rather than hang in the air.
    if (gone) for (let x = 23; x < 31.5; x += 2) for (const y of [top, top - 2.2]) self.battle().core.clearHoles({ x, y, z: -3.8 }, 3.2);
    else poseLid(view, -1);
  }
  if (!gone) {
    view.seconds = -Infinity;
    return;
  }
  // Somebody who has only just joined finds it lying there.
  if (view.at !== m.at || view.seconds === -Infinity) Object.assign(view, { at: m.at, seconds: seconds > 2 ? seconds : -1e3 });
  const from = view.seconds;
  if (from > 30) return;
  view.seconds = seconds;
  poseLid(view, seconds > 2 && from === seconds ? 1e3 : seconds);
  for (const { side } of view.lids) {
    const wait = side < 0 ? later : 0;
    breachEffects(self, plan, side, (when) => from < when + wait && seconds >= when + wait, tick);
  }
}

function breachEffects(self: Renderer, plan: MomentPlan, side: 1 | -1, passes: (when: number) => boolean, tick: number) {
  const core = self.battle().core,
    [x, { z }] = [25.5, plan.middle],
    roof = (dx: number, dz: number, up = 0.4) => ({ x: (x + dx) * side, y: top + up, z: z + dz }),
    under = (dx: number, dz: number, up = 1) => ({ x: (x + dx) * side, y: gallery + up, z: z + dz });
  if (passes(0)) {
    core.blast(roof(-1, 0.6, 0.6), "heavy", 61, 1.35);
    core.blast(under(1, 1, 2.6), "field", 62, 0.9);
    core.stoneDust(roof(0, 0), 5, 63);
    core.stoneDust(under(3, 2), 2.6, 64);
    core.shake(roof(0, 0), 1, 3.5);
    self.debris.spawn(roof(0, 0, 1), "stone", 22, 65, { scale: 2, speed: 2, lift: 4 });
    self.debris.spawn(roof(1.5, 0, 0.8), "earth", 14, 66, { scale: 1.7, speed: 1.7, lift: 3 });
  }
  // The shells in it, a beat later.
  if (passes(0.16)) core.blast(roof(2.4, -0.6, 0), "field", 67, 1.1);
  if (passes(0.34)) core.blast(roof(0.4, 1, 1.6), "field", 68, 0.8);
  // And the roof on the casemate's floor.
  if (passes(momentLands(plan, { at: 0 }) / 30)) {
    for (const [i, [dx, dz]] of [
      [-1, 2],
      [3, 2.4],
      [6.4, -1],
    ].entries())
      core.stoneDust(under(dx, dz, 0.3), 2.8, 70 + i);
    core.shake(under(0, 0), 0.6, 2);
  }
  if (passes(flight.seconds)) {
    const at = { x: lidLies.x * side, y: top, z: lidLies.z };
    core.shellDust(at, 1.3, 75);
    core.shake(at, 0.5, 1.5);
    self.debris.spawn({ ...at, y: top + 0.3 }, "earth", 8, 76, { scale: 1.2, speed: 1.2, lift: 1 });
  }
  // It smokes for a while, and then it is a way down that can be seen along.
  for (let k = 1; k < 24; k++) if (passes(k * 0.5)) core.smoulder(roof(1.2, 1.4, -2.2), Math.floor(tick) * 7);
}
