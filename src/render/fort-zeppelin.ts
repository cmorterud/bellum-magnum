// Fort Vaux's stone fort and yard, and the Zeppelin's skin, interior and raid.
//
// Functions here take the Renderer (src/rendering.ts) as `self` and reach
// other work through its methods, so a test or tool that swaps one method on
// a renderer still sees every call go through it.
import type { RenderScene } from "./scene";
import type { ArchitectureSurface } from "../architecture-geometry";
import { longitudinals, lowerSkin, ringBands, tailSurfaces, upperSkin, type MeshData as ZeppelinMesh } from "../zeppelin-geometry";
import { ZeppelinRaidView } from "../zeppelin-raid-view";
import { zeppelinInterior } from "../zeppelin-interior";
import { fallRules, raidFlak, raidRounds, sisterFireSites } from "../zeppelin-raid";
import { hullRadius } from "../zeppelin-map";
import {
  coplanarInsets,
  everywhereMask,
  hullFills,
  hullLampLight,
  underSkinMask,
  underZeppelinSkin,
  type FaceInsets,
} from "../zeppelin-light";
import { fortVault, fortVaultHeight, type FortRect } from "../fort-vaux-map";
import { cisternWaterNormals } from "../architecture-surfaces";
import { backdropBoxMesh } from "../backdrop";
import { battlePerformance } from "../engine/battle-performance";
import { lookNoise } from "../battlefield-look";
import { FortDustView } from "../fort-dust-view";
import { siegeMarks, thumpShake } from "../fort-siege";
import * as pc from "playcanvas";
import type { Box } from "../map";
import type { Renderer } from "../rendering";
import { fortLightLift, color } from "./shared";

// Fort Vaux under siege (polish E6): lamps swing and flicker and dust falls
// from the vaults after each thump on the roof (src/fort-siege.ts).
export function drawFortSiege(self: Renderer, tick: number, standTo = 0) {
  const eye = self.camera.getPosition(),
    seconds = tick / 30;
  for (const lamp of self.fortLamps) {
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
  const mesh = self.modelMesh(`fort-block:${w}:${h}:${d}${inset ? `:${inset.join(",")}` : ""}`, () => {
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
    const uvs = box.uvs!.map((uv, i) => {
      const normal = Math.floor(i / 2) * 3;
      const x = Math.abs(box.normals![normal]) > 0.5;
      const y = Math.abs(box.normals![normal + 1]) > 0.5;
      return (uv * (i % 2 ? (y ? d : h) : x ? d : w)) / 2.6;
    });
    return { positions: box.positions!, indices: box.indices!, normals: box.normals!, uvs };
  });
  entity.render!.meshInstances = [new pc.MeshInstance(mesh, self.surfaceMaterial(surface, tint), entity)];
}

// Zeppelin: each box keeps its collider and takes the look of what it is.
// The hull's fill shows only from inside, as girder sides along the keel
// and gas-cell linen above it.
export function zeppelinSurface(self: Renderer, e: pc.Entity, b: Box) {
  const id = b.id!.replace(/^zep-(bow-)?/, "");
  const [surface, tint]: [ArchitectureSurface, string] = id.startsWith("hull-")
    ? (b.baseY ?? 0) >= 2.7
      ? ["fabric", "#cdb88f"]
      : (b.baseY ?? 0) >= -0.5
        ? ["fabric", "#9d8f72"]
        : ["iron", "#6f746d"]
    : b.walkable
      ? ["floorboards", "#a58d6c"]
      : id.startsWith("rail-") || id.startsWith("car-")
        ? ["iron", "#454a47"]
        : /tank|valve|vent/.test(id)
          ? ["iron", "#b4b9b1"]
          : id.includes("-wall-") || id.includes("divider") || id.includes("roof")
            ? ["iron", "#8f948c"]
            : ["plaster", "#aaa595"];
  const insets = (self.zeppelinInsets ??= coplanarInsets(self.map.boxes));
  self.fortStone(e, b.w, b.h, b.d, tint, surface, insets.get(b.id!));
  // Fuel tanks are aluminium drums standing in the keel.
  if (id.startsWith("tank-")) {
    const drum = self.modelMesh("zeppelin:tank", () => {
      const g = new pc.CylinderGeometry({ radius: 0.5, height: 1, heightSegments: 1, capSegments: 20 });
      return { positions: g.positions!, normals: g.normals!, uvs: g.uvs!, indices: g.indices! };
    });
    e.render!.meshInstances = [new pc.MeshInstance(drum, self.surfaceMaterial(surface, tint), e)];
  }
}

// The airship outside its walkways: doped-linen skin over the main rings,
// tail fins, the gondolas under bow and stern and an engine and propeller
// behind each engine car. Presentation only; nothing here collides.
export function buildZeppelin(self: Renderer) {
  const layout = self.map.zeppelin!,
    { axis } = layout.hull,
    previous = self.batchGroup,
    parent = self.mapRoot;
  self.batchGroup = self.mapBatch;
  const shell = (name: string, key: string, build: () => ZeppelinMesh, surface: ArchitectureSurface, tint: string) => {
    const e = self.cube(name, 0, 0, 0, 1, 1, 1, tint, false, parent);
    e.render!.meshInstances = [new pc.MeshInstance(self.modelMesh(key, build), self.surfaceMaterial(surface, tint), e)];
  };
  // The 1917 height climbers' paint: clear-doped linen along the top,
  // black dope over the sides and underside against the searchlights.
  shell("airship skin, clear doped", "zeppelin:skin-top", () => upperSkin(layout), "fabric", "#c3c2b8");
  shell("airship skin, black doped", "zeppelin:skin-under", () => lowerSkin(layout), "fabric", "#232425");
  shell("airship ring bands", "zeppelin:rings", () => ringBands(layout), "iron", "#7d7f78");
  shell("airship longitudinals", "zeppelin:longitudinals", () => longitudinals(layout), "fabric", "#8e8d85");
  // Cruciform tail: fixed fins, with the rudders and elevators behind
  // them doped dark.
  shell("tail fins", "zeppelin:fins", () => tailSurfaces(layout).fins, "fabric", "#b4b2a8");
  shell("rudders and elevators", "zeppelin:controls", () => tailSurfaces(layout).controls, "fabric", "#2c2e30");
  const part = (name: string, x: number, y: number, z: number, w: number, h: number, d: number, tint: string) =>
    self.cube(name, x, y, z, w, h, d, tint, false, parent);
  // Propellers turn (drawZeppelinRaid), so they stay out of the batch:
  // a hub with four blades on a pivot about the thrust line (x).
  self.zeppelinProps = [];
  const propeller = (x: number, y: number, z: number) => {
    const batched = self.batchGroup;
    self.batchGroup = previous;
    const pivot = new pc.Entity("propeller");
    pivot.setLocalPosition(x, y, z);
    parent.addChild(pivot);
    self.cube("propeller hub", 0, 0, 0, 0.35, 0.35, 0.35, "#2f3230", false, pivot);
    for (const a of [0, 90]) {
      const blade = self.cube("propeller blade", -0.05, 0, 0, 0.08, 3.6, 0.26, "#5a4632", false, pivot);
      blade.setLocalEulerAngles(a, 0, 0);
    }
    // A faint disc where the blades blur.
    const disc = self.cube("propeller blur", -0.06, 0, 0, 0.01, 3.6, 3.6, "#3a3028", false, pivot);
    disc.render!.material = self.zeppelinBlur();
    disc.render!.castShadows = false;
    self.zeppelinProps.push(pivot);
    self.batchGroup = batched;
  };
  // Gondolas on struts under the hull: the control car forward, an engine car aft.
  const bottom = (x: number) => axis - hullRadius(x);
  const gondola = (x: number, length: number, name: string) => {
    const top = bottom(x) - 0.75;
    part(name, x, top - 1.1, 0, length, 2.2, 2.8, "#4f524d");
    part(`${name} keel`, x, top - 2.3, 0, length - 1.2, 0.3, 1.6, "#3b3e3a");
    part(`${name} roof`, x, top + 0.05, 0, length - 0.4, 0.15, 2.4, "#3b3e3a");
    for (const dx of [-length / 2 + 0.8, length / 2 - 0.8])
      for (const z of [-1, 1])
        part(`${name} strut`, x + dx, (top + bottom(x + dx)) / 2, z, 0.12, bottom(x + dx) - top + 0.1, 0.12, "#3d413e");
    return top - 1.1;
  };
  // The control car: a long glazed cabin, lit warm inside, with the
  // window frames picked out and a rounded glazed nose.
  gondola(51, 9, "control car");
  const carTop = bottom(51) - 0.75;
  for (const z of [-1.43, 1.43]) {
    const glass = part("control car windows", 51.4, carTop - 0.85, z, 8.0, 0.75, 0.04, "#ffd59a");
    glass.render!.material = self.zeppelinGlow("#e8b678");
    for (let dx = -3.6; dx <= 4.4; dx += 0.8) part("window frame", 51.4 + dx, carTop - 0.85, z * 1.005, 0.06, 0.8, 0.05, "#2d302d");
  }
  part("control car nose", 56.1, bottom(51) - 1.85, 0, 1.2, 2.0, 2.4, "#4f524d");
  const nose = part("control car nose glazing", 56.75, bottom(51) - 1.6, 0, 0.06, 0.75, 2.0, "#ffd59a");
  nose.render!.material = self.zeppelinGlow("#e8b678");
  part("control car gun", 47, bottom(51) - 1.2, 1.7, 1.3, 0.1, 0.1, "#1f2120");
  part("trail rope", 45, bottom(51) - 6, 0, 0.05, 9, 0.05, "#4a3f30");
  const aft = gondola(-51, 7, "aft engine car");
  // Radiators either side of each engine car.
  for (const z of [-1.5, 1.5]) part("radiator", -49, aft + 0.2, z, 1.2, 0.9, 0.12, "#2a2c2a");
  propeller(-55, aft, 0);
  // Rails are bars on posts.
  for (const b of self.map.boxes) {
    if (!/^zep-(bow-)?rail-/.test(b.id ?? "")) continue;
    const long = b.w >= b.d,
      length = long ? b.w : b.d,
      floor = (b.baseY ?? 0) - 0.95;
    for (let s = -length / 2; s <= length / 2 + 1e-6; s += Math.max(0.6, length / Math.ceil(length / 1.6)))
      part("rail post", long ? b.x + s : b.x, floor + 0.5, long ? b.z : b.z + s, 0.06, 1.0, 0.06, "#454a47");
  }
  // Duralumin frames: a post up each keel wall and a beam across every 2.5 m;
  // in the gallery, a post up each gas-cell wall every 5 m, with stringers
  // along them. Warm lamps hang between.
  const duralumin = "#9aa098",
    { gallery, keel } = layout.levels;
  const open = (x: number) => Math.abs(x) < 10.5 || Math.abs(Math.abs(x) - 30) < 6.5 || Math.abs(x) > 48.8;
  for (let x = -48.75; x <= 48.75; x += 2.5) {
    if (open(x)) continue;
    for (const z of [-1.95, 1.95]) part("keel post", x, keel + 1.4, z, 0.1, 2.8, 0.1, duralumin);
    part("keel beam", x, keel + 2.74, 0, 0.1, 0.1, 4, duralumin);
  }
  for (let x = -50; x <= 50; x += 5) {
    if (open(x) && Math.abs(x) <= 48.8) continue;
    for (const z of [-1.45, 1.45]) part("gallery post", x, (gallery + 12.5) / 2, z, 0.1, 12.5 - gallery, 0.1, duralumin);
    part("gallery beam", x, 9.3, 0, 0.1, 0.1, 3, duralumin);
  }
  for (const [x0, x1] of [
    [-51, -36],
    [-24, -10],
    [10, 24],
    [36, 51],
  ])
    for (const y of [7.2, 9.6, 11.6])
      for (const z of [-1.47, 1.47]) part("gallery stringer", (x0 + x1) / 2, y, z, x1 - x0, 0.08, 0.06, duralumin);
  const lamp = (x: number, y: number, z: number) => {
    const glass = part("airship lamp", x, y, z, 0.2, 0.14, 0.2, "#ffd9a0");
    let glow = self.materials.get("zeppelin lamp");
    if (!glow) {
      glow = new pc.StandardMaterial();
      glow.useLighting = false;
      glow.emissive = color("#ffd9a0");
      glow.update();
      self.materials.set("zeppelin lamp", glow);
    }
    glass.render!.material = glow;
    glass.render!.castShadows = false;
    hullLight(x, y - 0.12, z, hullLampLight.intensity, hullLampLight.range);
  };
  // Under the skin the sun is left out (src/zeppelin-light.ts): each lamp
  // throws a warm pool, and unseen fills light the spaces between them.
  const hullLight = (x: number, y: number, z: number, intensity: number, range: number) =>
    self.joint("airship lamp light", parent, x, y, z).addComponent("light", {
      type: "omni",
      color: color(hullLampLight.color),
      intensity,
      range,
      castShadows: false,
      mask: everywhereMask,
    });
  for (const f of hullFills()) hullLight(f.x, f.y, f.z, f.intensity, f.range);
  for (const x of [-46.25, -38.75, -21.25, -13.75, 13.75, 21.25, 38.75, 46.25]) {
    lamp(x, keel + 2.6, 0);
    lamp(x + 1.25, gallery + 2.4, x > 0 ? -1.4 : 1.4);
  }
  for (const x of [-30, 0, 30]) for (const z of [-3.5, 3.5]) lamp(x + z, 9.4, z);
  // Inside the hull (src/zeppelin-interior.ts): gas cells bulging between
  // the frames, the keel's girders, pipes, netting, bombs and bomb doors.
  const inside = zeppelinInterior(),
    struts = backdropBoxMesh(inside.boxes),
    device = self.app.graphicsDevice;
  for (const [name, m] of [
    [
      "airship girders and fittings",
      { positions: struts.positions, normals: struts.normals, colors: struts.colors, indices: struts.indices },
    ],
    [
      "airship gas cells and bombs",
      {
        positions: new Float32Array(inside.curved.positions),
        normals: new Float32Array(inside.curved.normals),
        colors: new Float32Array(inside.curved.colors),
        indices: new Uint32Array(inside.curved.indices),
      },
    ],
  ] as const) {
    const mesh = new pc.Mesh(device);
    mesh.setPositions(m.positions);
    mesh.setNormals(m.normals);
    mesh.setColors(m.colors);
    mesh.setIndices(m.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    const e = self.joint(name, parent),
      instance = new pc.MeshInstance(mesh, self.paintedMaterial(), e);
    e.addComponent("render", { meshInstances: [instance], castShadows: true, receiveShadows: true });
  }
  self.zeppelinExhausts = [];
  // Each walkable engine car carries its engine and propeller at its after end.
  for (const c of layout.engineCars) {
    const z = (c.z0 + c.z1) / 2,
      side = Math.sign(z),
      inner = side > 0 ? c.z0 : c.z1;
    // A six-cylinder Maybach: crankcase, a row of cylinders with their
    // exhaust manifold and stack, and the radiator ahead of it.
    part("engine", c.x0 - 0.75, 0.75, z, 1.5, 0.9, 1.5, "#4c504b");
    for (let k = 0; k < 6; k++) part("engine cylinder", c.x0 - 1.35 + k * 0.24, 1.45, z, 0.18, 0.55, 0.42, "#5d625c");
    part("exhaust manifold", c.x0 - 0.75, 1.55, z + side * 0.32, 1.5, 0.1, 0.1, "#3a2a20");
    part("exhaust stack", c.x0 - 0.05, 2.0, z + side * 0.32, 0.12, 0.9, 0.12, "#3a2a20");
    part("engine radiator", c.x1 + 0.1, 1.3, z, 0.15, 1.1, 1.6, "#2b2d2b");
    self.zeppelinExhausts.push({ x: c.x0 - 0.05, y: 2.5, z: z + side * 0.32 });
    propeller(c.x0 - 1.65, 1.1, z);
    for (const x of [c.x0 + 0.5, c.x1 - 0.5]) part("engine car strut", x, 3.6, inner + side * 0.15, 0.12, 2.1, 0.12, "#3d413e");
  }
  self.batchGroup = previous;
}

// Everything under the Zeppelin's skin drops out of the sun's light mask
// (src/zeppelin-light.ts), before the static batches merge it: the hull's
// lamps and the sky light it, with no sun leaking through in streaks the
// shadow map redraws differently as the view turns.
export function shadeUnderSkin(self: Renderer) {
  // The whole-ship meshes: the frame and cells inside, the skin outside.
  const under = new Set(["airship girders and fittings", "airship gas cells and bombs"]);
  const skin = new Set(["airship skin, clear doped", "airship skin, black doped", "airship ring bands", "airship longitudinals"]);
  for (const render of self.mapRoot.findComponents("render") as pc.RenderComponent[]) {
    if (skin.has(render.entity.name)) continue;
    for (const instance of render.meshInstances) {
      const box = instance.aabb;
      if (under.has(render.entity.name) || underZeppelinSkin(box.getMin(), box.getMax())) instance.mask = underSkinMask;
    }
  }
}

// The raid round the Zeppelin (src/zeppelin-raid.ts): propellers turning,
// sister ships, cloud streaming past, the French scouts' tracer, Archie
// all match and L 44 going down in flames.
export function drawZeppelinRaid(self: Renderer, g: RenderScene, alpha: number, dt: number) {
  if (!self.app.graphicsDevice) return;
  const start = battlePerformance.begin(),
    tick = self.drawTick(g, alpha) + 1,
    seconds = tick / 30;
  for (const [i, prop] of self.zeppelinProps.entries()) prop.setLocalEulerAngles((seconds * 1400 + i * 37) % 360, 0, 0);
  const view = (self.zeppelinRaid ??= new ZeppelinRaidView(self.app, self.mapRoot, self.map.zeppelin!, self.look));
  const eye = self.camera.getPosition();
  view.draw(seconds, eye, self.camera.right, self.camera.up);
  const core = self.battle().core;
  // Engine exhaust streams aft on the ship's way, a puff every 0.15 s.
  self.exhaustAt += dt;
  if (self.exhaustAt > 0.15) {
    self.exhaustAt = 0;
    for (const [i, at] of self.zeppelinExhausts.entries()) core.exhaust(at, { x: -14, y: 0, z: 0 }, 0.45, tick * 13 + i);
  }
  for (const r of raidRounds(seconds, self.raidRoundsBuffer))
    core.streaks.push({ x: r.x, y: r.y, z: r.z, dx: r.dx, dy: r.dy, dz: r.dz, length: 14, kind: "tracer", width: 0.08 });
  if (tick < self.raidFlakSeen) self.raidFlakSeen = -1;
  if (g.standTo > 0) for (const b of raidFlak(self.raidFlakSeen + 1e-6, tick, g.standTo)) core.flak(b, b.seed);
  self.raidFlakSeen = tick;
  const l44 = view.sisterPoses.find((p) => p.name === "L 44");
  if (l44) {
    const burning = seconds >= fallRules.hit;
    if (burning && !self.raidBurstShown && seconds < fallRules.hit + 2) {
      const stern = sisterFireSites({ ...l44, fire: 0.05 })[0];
      if (stern) core.skyBurst(stern, 4417);
    }
    self.raidBurstShown = burning;
    for (const f of sisterFireSites(l44, self.raidFireSites)) core.skyFire(4400 + f.id, f, f.heat, dt);
  }
  battlePerformance.end("zeppelinRaid", start);
}

export function zeppelinGlow(self: Renderer, hex: string) {
  const key = `zeppelin glow ${hex}`;
  let glow = self.materials.get(key);
  if (!glow) {
    glow = new pc.StandardMaterial();
    glow.useLighting = false;
    glow.emissive = color(hex);
    glow.update();
    self.materials.set(key, glow);
  }
  return glow;
}

export function zeppelinBlur(self: Renderer) {
  let blur = self.materials.get("zeppelin propeller blur");
  if (!blur) {
    blur = new pc.StandardMaterial();
    blur.diffuse = color("#3a3028");
    blur.opacity = 0.18;
    blur.blendType = pc.BLEND_NORMAL;
    blur.depthWrite = false;
    blur.cull = pc.CULLFACE_NONE;
    blur.update();
    self.materials.set("zeppelin propeller blur", blur);
  }
  return blur;
}

export function buildFort(self: Renderer) {
  const fort = self.map.fort!;
  self.fortLamps = [];
  // Marks of the siege (polish E6): one vertex-coloured mesh.
  const marks = backdropBoxMesh(siegeMarks(self.map));
  if (marks.indices.length) {
    const mesh = new pc.Mesh(self.app.graphicsDevice);
    mesh.setPositions(marks.positions);
    mesh.setNormals(marks.normals);
    mesh.setColors(marks.colors);
    mesh.setIndices(marks.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    const siege = self.joint("marks of the siege", self.mapRoot),
      instance = new pc.MeshInstance(mesh, self.paintedMaterial(), siege);
    instance.castShadow = false;
    siege.addComponent("render", { meshInstances: [instance], castShadows: false });
  }
  const previous = self.batchGroup;
  self.fortRoof = self.joint("fort roof", self.mapRoot);
  const roof = self.fortRoof;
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
  for (const b of fort.ceilings) {
    const rect = { x0: b.x - b.w / 2, x1: b.x + b.w / 2, z0: b.z - b.d / 2, z1: b.z + b.d / 2 };
    self.batchGroup = self.mapBatch;
    slab("passage floor", rect, 0.022, 0.035, "#736d60", self.mapRoot, "slate");
    self.batchGroup = -1;
    slab("concrete overhead", rect, b.baseY! + b.h, b.h, "#777a71", roof, "fort-concrete");
  }
  self.batchGroup = self.mapBatch;
  const { yard, yardPassage, yardLink } = fort;
  const mouthStart = yardPassage.z - yardPassage.width / 2;
  const mouthEnd = yardPassage.z + yardPassage.width / 2;
  const drainX = (yard.x0 + yard.x1) / 2;
  const drainWidth = 0.44;
  slab("west yard paving", { ...yard, x1: drainX - drainWidth / 2 }, 0.045, 0.06, "#a29988", self.mapRoot);
  slab("east yard paving", { ...yard, x0: drainX + drainWidth / 2 }, 0.045, 0.06, "#a29988", self.mapRoot);
  slab(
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
    slab("stone drain edging", { ...yard, x0: edge - 0.055, x1: edge + 0.055 }, 0.05, 0.046, "#a6a399", self.mapRoot);
  }
  for (const end of [yard.z0 + 0.45, yard.z1 - 0.45]) {
    for (let bar = -3; bar <= 3; bar++) {
      self.cube("iron drain grate", drainX, 0.026, end + bar * 0.09, drainWidth, 0.032, 0.043, "#434640", false, self.mapRoot);
    }
  }
  const overhang = 0.28;
  const coping = (rect: FortRect) => slab("yard wall coping", rect, 4.46, 0.21, "#a8a699", self.mapRoot);
  for (const z of [yard.z0, yard.z1]) {
    coping({ x0: yard.x0 - overhang, x1: yard.x1 + overhang, z0: z - overhang, z1: z + overhang });
  }
  for (const x of [yard.x0, yard.x1]) {
    coping({ x0: x - overhang, x1: x + overhang, z0: yard.z0 + overhang, z1: mouthStart });
    coping({ x0: x - overhang, x1: x + overhang, z0: mouthEnd, z1: yard.z1 - overhang });
    // The stone frame sits outside the clear passage and carries the visible end of its roof.
    const portal = { x0: x - 0.45, x1: x + 0.45, z0: mouthStart - 0.37, z1: mouthEnd + 0.37 };
    slab("yard portal lintel", portal, 3.42, 0.585, "#b0a18c", self.mapRoot);
    slab("yard portal cornice", { ...portal, x0: x - 0.52, x1: x + 0.52 }, 4.5, 0.27, "#a8a699", self.mapRoot);
    for (const jamb of [
      { ...portal, z1: mouthStart + 0.22 },
      { ...portal, z0: mouthEnd - 0.22 },
    ]) {
      slab("yard portal jamb", jamb, 2.85, 2.85, "#b0a18c", self.mapRoot);
    }
    slab("yard threshold", { x0: x - 0.46, x1: x + 0.46, z0: mouthStart, z1: mouthEnd }, 0.054, 0.065, "#a9a79a", self.mapRoot);
  }
  {
    // The same frame round the way in from the Cistern, in the north wall.
    const z = yard.z0,
      x0 = yardLink.x - yardLink.width / 2,
      x1 = yardLink.x + yardLink.width / 2,
      portal = { x0: x0 - 0.37, x1: x1 + 0.37, z0: z - 0.45, z1: z + 0.45 };
    slab("yard portal lintel", portal, 3.42, 0.585, "#b0a18c", self.mapRoot);
    slab("yard portal cornice", { ...portal, z0: z - 0.52, z1: z + 0.52 }, 4.5, 0.27, "#a8a699", self.mapRoot);
    slab("yard portal jamb", { ...portal, x1: x0 + 0.22 }, 2.85, 2.85, "#b0a18c", self.mapRoot);
    slab("yard portal jamb", { ...portal, x0: x1 - 0.22 }, 2.85, 2.85, "#b0a18c", self.mapRoot);
    slab("yard threshold", { x0, x1, z0: z - 0.46, z1: z + 0.46 }, 0.054, 0.065, "#a9a79a", self.mapRoot);
  }
  self.fortYardBanks(yard, mouthStart, mouthEnd);
  for (const room of fort.rooms.filter((r) => r.vault)) {
    self.batchGroup = self.mapBatch;
    slab(
      `${room.name} floor`,
      room,
      0.023,
      0.035,
      room.id === "barracks" ? "#9a8061" : "#78827b",
      self.mapRoot,
      room.id === "barracks" ? "floorboards" : "slate",
    );
    self.batchGroup = -1;
    const ceiling = self.joint(`${room.name} barrel vault`, roof);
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
    waterMaterial.diffuse = color("#292d25");
    waterMaterial.emissive = color("#0a1210");
    waterMaterial.specular = color("#929b8e");
    waterMaterial.gloss = 0.79;
    waterMaterial.opacity = 0.87;
    waterMaterial.blendType = pc.BLEND_NORMAL;
    waterMaterial.depthWrite = false;
    waterMaterial.normalMap = self.texture("cistern ripples", 128, 128, () => cisternWaterNormals());
    waterMaterial.normalMapTiling.set(2, 2);
    waterMaterial.bumpiness = 0.8;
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
  const lamp = (x: number, z: number, tint: string, intensity: number, range: number, fixture = true) => {
    const light = fortLight("fort light", x, 2.47, z, tint, intensity, range);
    if (!fixture) return;
    const metal = "#3c3530";
    // The fixture hangs from its hook, so a thump overhead can swing it (polish E6).
    const hang = self.joint("lantern pivot", light, 0, 0.38, 0);
    self.fortLamps.push({
      pivot: hang,
      light: light.light!,
      intensity: intensity * fortLightLift.intensity,
      seed: self.fortLamps.length,
    });
    self.cube("lantern base", 0, -0.6, 0, 0.2, 0.075, 0.2, metal, false, hang);
    self.cube("lantern roof", 0, -0.24, 0, 0.22, 0.1, 0.22, metal, false, hang);
    self.cube("lantern hook", 0, -0.1, 0, 0.046, 0.22, 0.05, metal, false, hang);
    const glass = self.cube("lantern glass", 0, -0.42, 0, 0.14, 0.31, 0.14, tint, false, hang);
    let glow = self.materials.get(`fort lantern ${tint}`);
    if (!glow) {
      glow = new pc.StandardMaterial();
      glow.useLighting = false;
      glow.emissive = color(tint);
      glow.update();
      self.materials.set(`fort lantern ${tint}`, glow);
    }
    glass.render!.material = glow;
    glass.render!.castShadows = false;
    for (const dx of [-0.08, 0.08])
      for (const dz of [-0.08, 0.08]) self.cube("lantern frame", dx, -0.42, dz, 0.018, 0.36, 0.018, metal, false, hang);
  };
  for (const [x, z] of [
    [-49, -0.9],
    [-32, -3.7],
    [-25, 4.2],
    [-17, 1.3],
    [-5.7, 4.8],
    [-2.8, -5.7],
    [4.3, 5.6],
    [-30, -18],
    [-12, -16],
    [2.6, -14.5],
    [14, -16],
    [30, -19],
    [-29, 16.5],
    [29, 15],
    [46, 0],
  ])
    lamp(x, z, "#ffbd77", 1.6, 7.2);
  lamp(6.4, -3.9, "#a6c5d6", 1.4, 9, false);
  lamp(16, -3, "#a2bdcc", 1.15, 8, false);
  lamp(30, -2.3, "#c4d7df", 1.8, 10, false);
  lamp(53, -2, "#b4ccda", 1.5, 8, false);

  fortLight("sunken yard daylight", (yard.x0 + yard.x1) / 2, 4.6, yardPassage.z, "#cee0ed", 2.35, 13);
  for (const [facing, edge] of [
    [-1, yard.x0],
    [1, yard.x1],
  ]) {
    fortLight("yard doorway daylight", edge - facing * 0.85, 2.5, yardPassage.z, "#d8e7ef", 1.35, 5.4);
    const x = edge + facing * 0.72,
      y = 2.53,
      z = yardPassage.z;
    self.cube("yard sign backing", x, y, z, 0.075, 0.39, 1.55, "#393228", false, self.mapRoot);
    for (const offset of [-0.59, 0.59]) {
      self.cube("yard sign bracket", x, 2.79, z + offset, 0.037, 0.15, 0.037, "#64594a", false, self.mapRoot);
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
  fortLight("yard doorway daylight", yardLink.x, 2.5, yard.z0 - 0.85, "#d8e7ef", 1.35, 5.4);
  self.fortSign("COUR", yardLink.x, 2.98, 6.25, 180, "SUNKEN YARD");
  self.fortSign("CITERNE", yardLink.x, 3.14, yard.z0 + 0.5, 0, "CISTERN");
  self.fortSign("CASEMATE", 7.85, 3.22, -3, -90);
  self.fortSign("STORES", 0, 2.98, -6.25, 0);
  self.fortSign("BARRACKS", -7.85, 3.25, 3, 90);
  self.fortSign("CITERNE", -22.05, 2.55, 0, -90, "CISTERN");
  self.fortSign("CITERNE", 22.05, 2.55, 0, 90, "CISTERN");
  self.fortSign("GALERIE", -36.88, 2.55, 0, 90, "SERVICE PASSAGE", "↑");
  self.fortSign("MAGASINS", -52, 2.54, -6.84, 0, "VIA WEST STORES", "↑");
  self.fortSign("GALERIE", -24.06, 2.55, -19, -90, "SERVICE PASSAGE", "↑");
  self.fortSign("GALERIE", 24.06, 2.55, -19, 90, "SERVICE PASSAGE", "↑");
  self.fortSign("CITERNE", -2.05, 2.55, -16, -90, "CISTERN", "→");
  self.fortSign("CITERNE", 2.05, 2.55, -16, 90, "CISTERN", "←");
  self.fortSign("CITERNE", 0, 2.54, -7.18, 180, "CISTERN");
  self.fortSign("COUR", -29, 2.55, 6.92, 180, "SUNKEN YARD", "↑");
  self.fortSign("COUR", 29, 2.55, 6.92, 180, "SUNKEN YARD", "↑");

  // Repeat a large painted reservoir mark on the columns facing the two
  // galleries. The existing masonry and collisions stay in place.
  for (const [side, z] of [
    [-1, 2.2],
    [1, -2.2],
  ]) {
    self.fortSign("B", side * 6.105, 1.95, z, side * 90, "CITERNE", undefined, 0.92);
  }
  self.batchGroup = previous;
}

export function fortYardBanks(self: Renderer, yard: FortRect, mouthStart: number, mouthEnd: number) {
  const sides = [
    { x: yard.x0, z: yard.z0, dx: yard.x1 - yard.x0, dz: 0, nx: 0, nz: -1 },
    { x: yard.x1, z: yard.z1, dx: yard.x0 - yard.x1, dz: 0, nx: 0, nz: 1 },
    { x: yard.x0, z: mouthStart, dx: 0, dz: yard.z0 - mouthStart, nx: -1, nz: 0 },
    { x: yard.x0, z: yard.z1, dx: 0, dz: mouthEnd - yard.z1, nx: -1, nz: 0 },
    { x: yard.x1, z: yard.z0, dx: 0, dz: mouthStart - yard.z0, nx: 1, nz: 0 },
    { x: yard.x1, z: mouthEnd, dx: 0, dz: yard.z1 - mouthEnd, nx: 1, nz: 0 },
  ];
  const profile = [
    { inset: 0.23, y: 4.29, turf: 0 },
    { inset: 0.62, y: 4.86, turf: 0.15 },
    { inset: 1.23, y: 5.36, turf: 1 },
    { inset: 2.14, y: 5.27, turf: 1 },
    { inset: 3, y: 4.24, turf: 0.55 },
  ];
  const crest = (x: number, z: number) => (lookNoise(x * 0.6, z * 0.6, 29) - 0.5) * 0.42;
  const bankHeight = (y: number, turf: number, x: number, z: number, along: number, length: number) => {
    const taper = Math.min(1, 0.2 + Math.min(along, length - along) / 1.3);
    return 4.29 + (y - 4.29 + crest(x, z) * (0.35 + 0.65 * turf)) * taper;
  };
  const bank = self.modelMesh("fort sunken yard earth", () => {
    const positions: number[] = [],
      uvs: number[] = [],
      indices: number[] = [],
      colors: number[] = [];
    for (const { x, z, dx, dz, nx, nz } of sides) {
      const length = Math.hypot(dx, dz);
      const steps = Math.ceil(length * 1.35);
      const start = positions.length / 3,
        rows = profile.length;
      for (let i = 0; i <= steps; i++) {
        for (const { inset, y, turf } of profile) {
          const px = x + (dx * i) / steps + nx * inset,
            pz = z + (dz * i) / steps + nz * inset;
          positions.push(px, bankHeight(y, turf, px, pz, (length * i) / steps, length), pz);
          uvs.push(px * 0.4, pz * 0.4);
          const tone = lookNoise(px * 1.8, pz * 1.8, 19) * 0.15;
          colors.push(0.44 - 0.04 * turf + tone, 0.31 + 0.16 * turf + tone, 0.22 + 0.025 * turf + tone, 1);
        }
        if (i === steps) continue;
        for (let j = 0; j < rows - 1; j++) {
          const a = start + i * rows + j,
            b = a + rows;
          indices.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    }
    return { positions, uvs, indices, colors, normals: pc.calculateNormals(positions, indices) };
  });
  const materialKey = "fort yard earth";
  let material = self.materials.get(materialKey);
  if (!material) {
    material = self.surfaceMaterial("fort-concrete", "#ffffff").clone();
    material.diffuseVertexColor = true;
    material.gloss = 0.24;
    material.update();
    self.materials.set(materialKey, material);
  }
  const root = self.joint("earth banks beyond the yard walls", self.mapRoot);
  root.addComponent("render", {
    meshInstances: [new pc.MeshInstance(bank, material, root)],
    batchGroupId: self.mapBatch,
  });
  const { inset, y } = profile[2];
  for (const { x, z, dx, dz, nx, nz } of sides) {
    const length = Math.hypot(dx, dz);
    const tufts = Math.ceil(length * 0.92);
    for (let i = 0; i < tufts; i++) {
      const offset = (i + 0.5) / tufts;
      const px = x + dx * offset + nx * inset,
        pz = z + dz * offset + nz * inset;
      const height = bankHeight(y, 1, px, pz, length * offset, length) - 0.055;
      const patch = self.forestPart(
        "yard crest grass",
        "grass",
        i % 4,
        px,
        height,
        pz,
        0.8,
        0.31 + lookNoise(px, pz, 31) * 0.33,
        0.82,
        i % 3 === 0 ? "#797a4d" : "#667347",
        root,
      );
      patch.render!.castShadows = false;
    }
  }
}

export function fortPortal(self: Renderer, x: number, z: number, yaw: number, halfWidth: number) {
  const portal = self.joint("stone portal", self.mapRoot, x, 0, z);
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

export function fortSign(
  self: Renderer,
  label: string,
  x: number,
  y: number,
  z: number,
  yaw: number,
  subtitle?: string,
  arrow?: "↑" | "←" | "→",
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
  const sign = self.joint(label, self.mapRoot, x, y, z);
  sign.addComponent("render", { type: "plane", material, castShadows: false });
  sign.setEulerAngles(90, yaw, 0);
  sign.setLocalScale(width, 1, 0.39);
}
