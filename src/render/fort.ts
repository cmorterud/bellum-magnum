import type { ArchitectureSurface } from "../architecture-geometry";
import type { FaceInsets } from "../zeppelin-light";
import { fortLevels, fortVault, fortVaultHeight, type FortRect } from "../fort-vaux-map";
import { inFortRect, slabsOver } from "../fort-plan";
import { fortAcoustics } from "../fort-acoustics";
import { cisternWaterNormals } from "../architecture-surfaces";
import { type BackdropBox, backdropBoxMesh } from "../backdrop";
import { emptyPainted, joined, type Painted, stand } from "../painted-parts";
import { FortDustView } from "../fort-dust-view";
import { skyIntensity } from "./sky-light";
import { siegeMarks } from "../fort-marks";
import { fortLife } from "../fort-life";
import { buildFallenStones, buildVaultArches, fortSquare } from "./fort-stone";
import { thumpShake } from "../fort-siege";
import * as pc from "playcanvas";
import type { Renderer } from "../rendering";
import { garrisonParts, hangLantern } from "./fort-furniture";
import { uploadPainted } from "./painted-show";
import { fortLightLift, color } from "./shared";

export { buildFortTop } from "./fort-top";
export { standFurniture } from "./fort-furniture";

const { gallery } = fortLevels;

// How much of the sky's light reaches a man on each level, and how far he sees
// through the haze there. The Cistern is meant to be dark.
const gloomRules = { roof: 1, gallery: 0.72, cistern: 0.26, haze: { start: 34, end: 120 }, seconds: 0.35 };
let gloom = 1,
  gloomTick = 0;
export function drawFortGloom(self: Renderer, tick: number, overview: boolean) {
  const eye = self.camera.getPosition(),
    fort = self.map.fort!,
    { roof, cistern } = fortLevels;
  const share = (from: number, to: number) => Math.max(0, Math.min(1, (eye.y - from) / (to - from)));
  const { yard } = fortAcoustics(fort, eye);
  let sky = gloomRules.cistern + (gloomRules.gallery - gloomRules.cistern) * share(cistern + 1.6, gallery + 1.6);
  sky += (gloomRules.roof - gloomRules.gallery) * Math.max(share(gallery + 2.6, roof + 1.2), eye.y > gallery + 0.5 ? yard : 0);
  if (overview) sky = 1;
  const seconds = Math.max(0, (tick - gloomTick) / 30);
  gloomTick = tick;
  gloom = seconds > 1 || seconds === 0 ? sky : gloom + (sky - gloom) * (1 - Math.exp(-seconds / gloomRules.seconds));
  const { scene } = self.app,
    open = Math.max(0, (gloom - gloomRules.gallery) / (1 - gloomRules.gallery)),
    { fog } = self.look;
  scene.skyboxIntensity = skyIntensity * gloom;
  scene.fog.start = gloomRules.haze.start + (fog.start - gloomRules.haze.start) * open;
  scene.fog.end = gloomRules.haze.end + (fog.end - gloomRules.haze.end) * open;
}

// Fort Vaux under siege (polish E6): lamps swing and flicker and dust falls
// from the vaults after each thump on the roof (src/fort-siege.ts).
export function drawFortSiege(self: Renderer, tick: number, standTo = 0, out: readonly number[] = []) {
  const eye = self.camera.getPosition(),
    seconds = tick / 30;
  for (const [i, lamp] of self.fortLamps.entries()) {
    const burning = !out.includes(i);
    if (lamp.light.enabled !== burning) {
      lamp.light.enabled = burning;
      lamp.glass.render!.material = burning ? lamp.glow : self.material("#26231f");
    }
    const at = lamp.pivot.getPosition(),
      shake = thumpShake(tick, { x: at.x, z: at.z }, standTo);
    // A pendulum kicked by the shake, with a slow idle drift.
    const swing = shake * 14 + 0.6,
      phase = seconds * 2.6 + lamp.seed * 1.7;
    lamp.pivot.setLocalEulerAngles(Math.sin(phase) * swing, 0, Math.cos(phase * 0.83) * swing * 0.7);
    lamp.light.intensity = lamp.intensity * (1 - Math.min(0.6, shake * 0.9 * (0.5 + 0.5 * Math.sin(seconds * 41 + lamp.seed))));
  }
  (self.fortDust ??= new FortDustView(self.app, self.mapRoot, self.map)).draw(tick, eye, self.camera.right, self.camera.up, standTo);
}

export function fortStone(
  self: Renderer,
  entity: pc.Entity,
  w: number,
  h: number,
  d: number,
  tint: string,
  surface: ArchitectureSurface = "fort-stone",
  inset?: FaceInsets,
) {
  // Where it stands on the picture, which covers 2 m: a stair is a block a step, and its wall is one wall.
  const { x, y, z } = entity.getPosition(),
    at = [x, y, z].map((v) => Math.round((v - Math.floor(v / 2) * 2) * 100) / 100);
  const mesh = self.modelMesh(`fort-block:${w}:${h}:${d}:${at.join(",")}${inset ? `:${inset.join(",")}` : ""}`, () => {
    const box = new pc.BoxGeometry();
    // Faces drawn back inside the collider (coplanarInsets), in metres.
    if (inset) {
      const size = [w, h, d],
        positions = box.positions!;
      for (let i = 0; i < positions.length; i++) {
        const axis = i % 3,
          face = axis * 2 + (positions[i] > 0 ? 0 : 1);
        positions[i] -= (Math.sign(positions[i]) * inset[face]) / size[axis];
      }
    }
    // Courses lie level on every wall: laid by where each corner is, since the engine turns some faces' own.
    const uvs = box.uvs!.map((_, i) => {
      const o = Math.floor(i / 2) * 3,
        [px, py, pz] = [0, 1, 2].map((axis) => at[axis] + box.positions![o + axis] * [w, h, d][axis]),
        wallX = Math.abs(box.normals![o]) > 0.5,
        level = Math.abs(box.normals![o + 1]) > 0.5;
      return (i % 2 ? (level ? pz : py) : wallX ? pz : px) / 2;
    });
    return { positions: box.positions!, indices: box.indices!, normals: box.normals!, uvs };
  });
  entity.render!.meshInstances = [new pc.MeshInstance(mesh, self.surfaceMaterial(surface, tint), entity)];
}

type Box = readonly [x: number, y: number, z: number, w: number, h: number, d: number];
/** A lantern's iron: base, roof, hook, the rod it hangs by and the four bars round its glass. */
const lanternIron = (rod: number): Box[] => [
  [0, -0.6, 0, 0.2, 0.075, 0.2],
  [0, -0.24, 0, 0.22, 0.1, 0.22],
  [0, -0.1, 0, 0.046, 0.22, 0.05],
  [0, rod / 2, 0, 0.022, rod, 0.022],
  ...[-0.08, 0.08].flatMap((dx) => [-0.08, 0.08].map((dz): Box => [dx, -0.42, dz, 0.018, 0.36, 0.018])),
];
/** Boxes of one paint as one mesh. Each on its own, the twenty lanterns were half of what the fort asked of the graphics card. */
function boxesAsOne(boxes: readonly Box[]) {
  const unit = new pc.BoxGeometry(),
    corners = unit.positions!.length / 3;
  return {
    positions: boxes.flatMap((b) => unit.positions!.map((v, i) => b[i % 3] + v * b[3 + (i % 3)])),
    normals: boxes.flatMap(() => unit.normals!),
    uvs: boxes.flatMap(() => unit.uvs!),
    indices: boxes.flatMap((_, n) => unit.indices!.map((i) => i + n * corners)),
  };
}

// Marks of the siege (polish E6) and how the garrison lives, vertex-coloured: a
// mesh for each square of the fort, so that what is behind a man isn't drawn,
// and what is far off without its buttons and buckles.
function buildLife(self: Renderer) {
  const parts = garrisonParts(),
    squares = new Map<string, { x: number; z: number; boxes: BackdropBox[]; things: Painted }>(),
    at = (x: number, z: number) => {
      const key = `${Math.floor(x / fortSquare)}:${Math.floor(z / fortSquare)}`;
      let here = squares.get(key);
      if (!here) squares.set(key, (here = { x, z, boxes: [], things: emptyPainted() }));
      return here;
    };
  const life = fortLife(self.map, parts && ((piece, place) => stand(at(place.x!, place.z!).things, parts, piece, place)));
  for (const b of [...siegeMarks(self.map), ...life]) at(b.x, b.z).boxes.push(b);
  for (const { x, z, boxes, things } of squares.values()) {
    const { positions, normals, colors, indices } = backdropBoxMesh(boxes),
      marks = { positions: [...positions], normals: [...normals], colors: [...colors], indices: [...indices] },
      seen = joined(marks, things.solid),
      siege = self.joint("marks of the siege", self.mapRoot);
    siege.addComponent("render", {
      meshInstances: [
        new pc.MeshInstance(uploadPainted(self, joined(seen, things.fine), seen.indices.length), self.paintedMaterial(), siege),
      ],
      castShadows: false,
      batchGroupId: self.worldBatch(self.mapBatch, x, z, fortSquare),
    });
  }
}

export function buildFort(self: Renderer) {
  const fort = self.map.fort!;
  self.fortLamps = [];
  buildLife(self);
  buildVaultArches(self);
  buildFallenStones(self);
  const previous = self.batchGroup;
  const slab = (
    name: string,
    r: FortRect,
    top: number,
    h: number,
    tint: string,
    parent: pc.Entity,
    surface: ArchitectureSurface = "fort-stone",
  ) => {
    const w = r.x1 - r.x0,
      d = r.z1 - r.z0;
    const e = self.cube(name, (r.x0 + r.x1) / 2, top - h / 2, (r.z0 + r.z1) / 2, w, h, d, tint, false, parent);
    self.fortStone(e, w, h, d, tint, surface);
    return e;
  };
  self.batchGroup = self.mapBatch;
  // Slabs of a paved floor, a little proud of the concrete that bears a man.
  const pave = (rects: FortRect[], floor: number) => {
    for (const rect of rects) slab("passage floor", rect, floor + 0.022, 0.035, "#736d60", self.mapRoot, "slate");
  };
  const below = [...fort.stairs.filter((s) => s.base < gallery)];
  pave(
    slabsOver([...fort.passages, ...fort.rooms.filter((r) => !r.vault)], [...below, ...fort.rooms.filter((r) => r.vault), fort.yard]),
    gallery,
  );
  pave(
    slabsOver(
      [...fort.lowPassages, ...fort.lowRooms.filter((r) => !r.vault)],
      fort.lowRooms.filter((r) => r.vault),
    ),
    0,
  );
  for (const b of fort.ceilings) {
    const rect = { x0: b.x - b.w / 2, x1: b.x + b.w / 2, z0: b.z - b.d / 2, z1: b.z + b.d / 2 };
    slab("concrete overhead", rect, b.baseY! + b.h, b.h, "#777a71", self.mapRoot, "fort-concrete");
  }
  const { yard, yardPassage, yardLink } = fort;
  // The same, from the galleries' floor up.
  const deck = (name: string, r: FortRect, top: number, ...rest: [number, string, pc.Entity, ArchitectureSurface?]) =>
    slab(name, r, gallery + top, ...rest);
  const mouthStart = yardPassage.z - yardPassage.width / 2;
  const mouthEnd = yardPassage.z + yardPassage.width / 2;
  const drainX = (yard.x0 + yard.x1) / 2;
  const drainWidth = 0.44;
  deck("west yard paving", { ...yard, x1: drainX - drainWidth / 2 }, 0.045, 0.06, "#a29988", self.mapRoot);
  deck("east yard paving", { ...yard, x0: drainX + drainWidth / 2 }, 0.045, 0.06, "#a29988", self.mapRoot);
  deck(
    "yard drainage channel",
    { ...yard, x0: drainX - drainWidth / 2, x1: drainX + drainWidth / 2 },
    0.01,
    0.025,
    "#42483e",
    self.mapRoot,
    "slate",
  );
  for (const side of [-1, 1]) {
    const edge = drainX + (side * drainWidth) / 2;
    deck("stone drain edging", { ...yard, x0: edge - 0.055, x1: edge + 0.055 }, 0.05, 0.046, "#a6a399", self.mapRoot);
  }
  for (const end of [yard.z0 + 0.45, yard.z1 - 0.45]) {
    for (let bar = -3; bar <= 3; bar++) {
      self.cube("iron drain grate", drainX, gallery + 0.026, end + bar * 0.09, drainWidth, 0.032, 0.043, "#434640", false, self.mapRoot);
    }
  }
  const overhang = 0.28;
  const coping = (rect: FortRect) => deck("yard wall coping", rect, 4.46, 0.21, "#a8a699", self.mapRoot);
  for (const z of [yard.z0, yard.z1]) {
    coping({ x0: yard.x0 - overhang, x1: yard.x1 + overhang, z0: z - overhang, z1: z + overhang });
  }
  for (const x of [yard.x0, yard.x1]) {
    coping({ x0: x - overhang, x1: x + overhang, z0: yard.z0 + overhang, z1: mouthStart });
    coping({ x0: x - overhang, x1: x + overhang, z0: mouthEnd, z1: yard.z1 - overhang });
    // The stone frame sits outside the clear passage and carries the visible end of its roof.
    const portal = { x0: x - 0.45, x1: x + 0.45, z0: mouthStart - 0.37, z1: mouthEnd + 0.37 };
    deck("yard portal lintel", portal, 3.42, 0.585, "#b0a18c", self.mapRoot);
    deck("yard portal cornice", { ...portal, x0: x - 0.52, x1: x + 0.52 }, 4.5, 0.27, "#a8a699", self.mapRoot);
    for (const jamb of [
      { ...portal, z1: mouthStart + 0.22 },
      { ...portal, z0: mouthEnd - 0.22 },
    ]) {
      deck("yard portal jamb", jamb, 2.85, 2.85, "#b0a18c", self.mapRoot);
    }
    deck("yard threshold", { x0: x - 0.46, x1: x + 0.46, z0: mouthStart, z1: mouthEnd }, 0.054, 0.065, "#a9a79a", self.mapRoot);
  }
  {
    // The same frame round the way in from the Cistern, in the north wall.
    const z = yard.z0,
      x0 = yardLink.x - yardLink.width / 2,
      x1 = yardLink.x + yardLink.width / 2,
      portal = { x0: x0 - 0.37, x1: x1 + 0.37, z0: z - 0.45, z1: z + 0.45 };
    deck("yard portal lintel", portal, 3.42, 0.585, "#b0a18c", self.mapRoot);
    deck("yard portal cornice", { ...portal, z0: z - 0.52, z1: z + 0.52 }, 4.5, 0.27, "#a8a699", self.mapRoot);
    deck("yard portal jamb", { ...portal, x1: x0 + 0.22 }, 2.85, 2.85, "#b0a18c", self.mapRoot);
    deck("yard portal jamb", { ...portal, x0: x1 - 0.22 }, 2.85, 2.85, "#b0a18c", self.mapRoot);
    deck("yard threshold", { x0, x1, z0: z - 0.46, z1: z + 0.46 }, 0.054, 0.065, "#a9a79a", self.mapRoot);
  }
  for (const room of [...fort.rooms, ...fort.lowRooms].filter((r) => r.vault)) {
    self.batchGroup = self.mapBatch;
    slab(
      `${room.name} floor`,
      room,
      room.y + 0.023,
      0.035,
      room.id === "barracks" ? "#9a8061" : "#78827b",
      self.mapRoot,
      room.id === "barracks" ? "floorboards" : "slate",
    );
    const ceiling = self.joint(`${room.name} barrel vault`, self.mapRoot, 0, room.y, 0);
    const mesh = self.modelMesh(`vault:${room.id}`, () => {
      const positions: number[] = [],
        uvs: number[] = [],
        indices: number[] = [];
      for (let i = 0; i <= fortVault.segments; i++) {
        const f = i / fortVault.segments,
          z = room.z0 + (room.z1 - room.z0) * f;
        positions.push(room.x0, fortVaultHeight(f), z, room.x1, fortVaultHeight(f), z);
        uvs.push(room.x0 / 3.8, z / 3.8, room.x1 / 3.8, z / 3.8);
        if (i < fortVault.segments) indices.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
      }
      return { positions, uvs, indices, normals: pc.calculateNormals(positions, indices) };
    });
    const material = self.surfaceMaterial("fort-concrete", "#8d918a");
    ceiling.addComponent("render", {
      meshInstances: [new pc.MeshInstance(mesh, material, ceiling)],
      castShadows: true,
      receiveShadows: true,
      batchGroupId: self.mapBatch,
    });
  }
  self.batchGroup = -1;
  const { water } = fort;
  const surface = self.cube(
    "cistern water",
    (water.x0 + water.x1) / 2,
    fort.waterHeight - 0.015,
    (water.z0 + water.z1) / 2,
    water.x1 - water.x0,
    0.03,
    water.z1 - water.z0,
    "#485954",
    false,
    self.mapRoot,
  );
  let waterMaterial = self.materials.get("cistern water");
  if (!waterMaterial) {
    waterMaterial = new pc.StandardMaterial();
    // Black, and still enough to hold the lamps over it.
    waterMaterial.diffuse = color("#161a16");
    waterMaterial.emissive = color("#030605");
    waterMaterial.specular = color("#c3c6ba");
    waterMaterial.gloss = 0.82;
    // No sky down here to mirror.
    waterMaterial.useSkybox = false;
    waterMaterial.opacity = 0.87;
    waterMaterial.blendType = pc.BLEND_NORMAL;
    waterMaterial.depthWrite = false;
    waterMaterial.normalMap = self.texture("cistern ripples", 128, 128, () => cisternWaterNormals());
    waterMaterial.normalMapTiling.set(2, 2);
    waterMaterial.bumpiness = 0.45;
    waterMaterial.update();
    self.materials.set("cistern water", waterMaterial);
  }
  surface.render!.material = waterMaterial;
  surface.render!.castShadows = false;

  const fortLight = (name: string, x: number, y: number, z: number, tint: string, intensity: number, range: number) => {
    const light = self.joint(name, self.mapRoot, x, y, z);
    // Every fort light a little stronger and wider (fortLightLift).
    light.addComponent("light", {
      type: "omni",
      color: color(tint),
      intensity: intensity * fortLightLift.intensity,
      range: range * fortLightLift.range,
      castShadows: false,
    });
    return light;
  };
  const metalOf = "#3c3530";
  for (const [index, at] of fort.lamps.entries()) {
    const tint = "#ffbd77",
      intensity = 1.6;
    const light = fortLight("fort light", at.x, at.y + 0.04, at.z, tint, intensity, at.radius);
    const metal = metalOf;
    // The fixture hangs from its hook, so a thump overhead can swing it (polish E6).
    const hang = self.joint("lantern pivot", light, 0, 0.38, 0);
    // The rod it hangs by, up to the slab or the vault.
    const room = [...fort.rooms, ...fort.lowRooms].find((r) => r.vault && Math.abs(r.y - at.y) < 3 && inFortRect(at, r)),
      over = (room ? fortVaultHeight((at.z - room.z0) / (room.z1 - room.z0)) : 2.85) - 2.42,
      shape = hangLantern(self, hang, over);
    const glass = self.cube("lantern glass", 0, -0.42, 0, 0.14, 0.31, 0.14, tint, false, hang);
    let glow = self.materials.get(`fort lantern ${tint}`);
    if (!glow) {
      glow = new pc.StandardMaterial();
      glow.useLighting = false;
      glow.emissive = color(tint);
      glow.update();
      self.materials.set(`fort lantern ${tint}`, glow);
    }
    if (shape) {
      glass.setLocalPosition(0, 0, 0);
      glass.setLocalScale(1, 1, 1);
      glass.render!.meshInstances = [new pc.MeshInstance(shape, glow, glass)];
    }
    glass.render!.material = glow;
    glass.render!.castShadows = false;
    self.fortLamps.push({
      pivot: hang,
      light: light.light!,
      glass,
      glow,
      intensity: intensity * fortLightLift.intensity,
      seed: index,
    });
    if (shape) continue;
    const iron = self.modelMesh(`fort-lantern:${over.toFixed(3)}`, () => boxesAsOne(lanternIron(over)));
    hang.addComponent("render", { meshInstances: [new pc.MeshInstance(iron, self.material(metal), hang)] });
  }
  // Daylight down the shafts and in at the breach.
  for (const stair of fort.stairs.filter((q) => q.base === gallery)) {
    const middle = { x: (stair.x0 + stair.x1) / 2, z: (stair.z0 + stair.z1) / 2 };
    fortLight("daylight down a shaft", middle.x, gallery + 4.4, middle.z, "#cfdfe8", 1.5, 7.5);
  }

  fortLight("sunken yard daylight", (yard.x0 + yard.x1) / 2, gallery + 4.6, yardPassage.z, "#cee0ed", 2.35, 13);
  for (const [facing, edge] of [
    [-1, yard.x0],
    [1, yard.x1],
  ]) {
    fortLight("yard doorway daylight", edge - facing * 0.85, gallery + 2.5, yardPassage.z, "#d8e7ef", 1.35, 5.4);
    const x = edge + facing * 0.72,
      y = 2.53, // Above the galleries' floor, like every sign.
      z = yardPassage.z;
    self.cube("yard sign backing", x, gallery + y, z, 0.075, 0.39, 1.55, "#393228", false, self.mapRoot);
    for (const offset of [-0.59, 0.59]) {
      self.cube("yard sign bracket", x, gallery + 2.79, z + offset, 0.037, 0.15, 0.037, "#64594a", false, self.mapRoot);
    }
    self.fortSign("COUR", x + facing * 0.041, y, z, facing * 90, "SUNKEN YARD");
    self.fortSign(
      facing === -1 ? "CASERNE" : "CASEMATE",
      x - facing * 0.041,
      y,
      z,
      -facing * 90,
      facing === -1 ? "BARRACKS" : "EAST CASEMATE",
    );
  }

  self.fortPortal(-7.86, 3, 90, 1.86);
  self.fortPortal(7.86, -3, -90, 1.86);
  self.fortPortal(0, -6.88, 0, 1.65);
  self.fortPortal(yardLink.x, 6.88, 180, 1.65);
  fortLight("yard doorway daylight", yardLink.x, gallery + 2.5, yard.z0 - 0.85, "#d8e7ef", 1.35, 5.4);
  self.fortSign("COUR", yardLink.x, 2.98, 6.25, 180, "SUNKEN YARD");
  self.fortSign("CASEMATE", yardLink.x, 3.14, yard.z0 + 0.5, 0, "DRESSING STATION");
  self.fortSign("CASEMATE", 7.85, 3.22, -3, -90);
  self.fortSign("STORES", 0, 2.98, -6.25, 0);
  self.fortSign("BARRACKS", -7.85, 3.25, 3, 90);
  self.fortSign("CITERNE", -22.05, 2.55, 0, -90, "CISTERN");
  self.fortSign("CITERNE", 22.05, 2.55, 0, 90, "CISTERN");
  self.fortSign("GALERIE", -36.88, 2.55, 0, 90, "SERVICE PASSAGE", "↑");
  self.fortSign("MAGASINS", -52, 2.54, -6.84, 0, "VIA WEST STORES", "↑");
  self.fortSign("GALERIE", -24.06, 2.55, -19, -90, "SERVICE PASSAGE", "↑");
  self.fortSign("GALERIE", 24.06, 2.55, -19, 90, "SERVICE PASSAGE", "↑");
  self.fortSign("CASEMATE", -2.05, 2.55, -16, -90, "DRESSING STATION", "→");
  self.fortSign("CASEMATE", 2.05, 2.55, -16, 90, "DRESSING STATION", "←");
  self.fortSign("CASEMATE", 0, 2.54, -7.18, 180, "DRESSING STATION");
  self.fortSign("COUR", -29, 2.55, 6.92, 180, "SUNKEN YARD", "↑");
  self.fortSign("COUR", 29, 2.55, 6.92, 180, "SUNKEN YARD", "↑");

  // The ways up to the roof, and down.
  for (const side of [-1, 1]) {
    self.fortSign("TOIT", side * 56.2, 2.2, 6.78, 180, "ROOF", "↑");
    self.fortSign("TOIT", side * 24.22, 2.2, -13.3, side * 90, "ROOF", "↑");
    self.fortSign("CITERNE", side * 18, 2.2, side * 4.18, side < 0 ? 0 : 180, "CISTERN", "→");
  }
  self.fortSign("TOIT", 1.9, 2.2, -17.53, 0, "ROOF", "←", 1.2);
  self.fortSign("TOIT", 0, 2.2, 24.78, 180, "ROOF", "↑");
  self.fortSign("POUDRES", 0, 2.98 - gallery, 6.75, 180, "POWDER STORE");
  self.fortSign("CITERNE", 0, 2.3 - gallery, 16.25, 0, "CISTERN");

  // Repeat a large painted reservoir mark on the columns facing the two
  // galleries. The existing masonry and collisions stay in place.
  for (const [side, z] of [
    [-1, 2.2],
    [1, -2.2],
  ]) {
    self.fortSign("E", side * 6.105, 1.95 - gallery, z, side * 90, "CITERNE", undefined, 0.92);
  }
  self.batchGroup = previous;
}

export function fortPortal(self: Renderer, x: number, z: number, yaw: number, halfWidth: number) {
  const portal = self.joint("stone portal", self.mapRoot, x, gallery, z);
  portal.setEulerAngles(0, yaw, 0);
  const tint = "#a19885";
  for (const side of [-1, 1]) {
    const jamb = self.cube("portal jamb", side * (halfWidth + 0.09), 1.025, 0, 0.18, 2.05, 0.23, tint, false, portal);
    self.fortStone(jamb, 0.18, 2.05, 0.23, tint);
  }
  const mesh = self.modelMesh(`fort-arch:${halfWidth}`, () => {
    const positions: number[] = [],
      uvs: number[] = [],
      indices: number[] = [];
    for (let i = 0; i <= 12; i++) {
      const angle = (Math.PI * i) / 12,
        c = Math.cos(angle),
        s = Math.sin(angle);
      for (const trim of [0, 0.2]) {
        const px = (halfWidth + trim) * c,
          py = 2.05 + (0.72 + trim) * s;
        positions.push(px, py, 0.115);
        uvs.push(px * 0.8, py * 0.8);
      }
      if (i < 12) indices.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
    }
    return { positions, uvs, indices, normals: pc.calculateNormals(positions, indices) };
  });
  portal.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, self.surfaceMaterial("fort-stone", tint), portal)] });
}

export type FortArrow = "↑" | "←" | "→";
// Its height is above the galleries' floor.
export function fortSign(
  self: Renderer,
  label: string,
  x: number,
  y: number,
  z: number,
  yaw: number,
  subtitle?: string,
  arrow?: FortArrow,
  width = 1.55,
) {
  const key = `fort sign:${label}/${subtitle ?? ""}/${arrow ?? ""}`;
  let material = self.materials.get(key);
  if (!material) {
    const texture = self.texture(
      key,
      256,
      64,
      () => {
        const canvas = document.createElement("canvas");
        canvas.width = 256;
        canvas.height = 64;
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "#30291f";
        ctx.fillRect(0, 0, 256, 64);
        ctx.strokeStyle = "#746347";
        ctx.strokeRect(3, 3, 250, 58);
        ctx.font = subtitle ? "bold 25px serif" : "bold 34px sans-serif";
        ctx.fillStyle = "#e0cba1";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const inset = arrow === "←" ? 24 : arrow ? -24 : 0;
        ctx.fillText(label, 128 + inset, subtitle ? 23 : 33);
        if (subtitle) {
          ctx.font = "bold 17px sans-serif";
          ctx.fillText(subtitle, 128 + inset, 45, arrow ? 192 : 232);
        }
        if (arrow) {
          ctx.font = "bold 32px sans-serif";
          ctx.fillText(arrow, arrow === "←" ? 25 : 231, 31);
        }
        return new Uint8Array(ctx.getImageData(0, 0, 256, 64).data);
      },
      false,
    );
    material = new pc.StandardMaterial();
    material.useLighting = false;
    material.emissive = color("#ffffff");
    material.emissiveMap = texture;
    material.update();
    self.materials.set(key, material);
  }
  const sign = self.joint(label, self.mapRoot, x, gallery + y, z);
  sign.addComponent("render", { type: "plane", material, castShadows: false });
  sign.setEulerAngles(90, yaw, 0);
  sign.setLocalScale(width, 1, 0.39);
}
