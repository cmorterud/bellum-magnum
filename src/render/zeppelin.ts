// The Zeppelin's skin, interior and raid. Fetched only for her (map-models.ts).
//
// Functions here take the Renderer (src/rendering.ts) as `self` and reach
// other work through its methods, so a test or tool that swaps one method on
// a renderer still sees every call go through it.
import type { Work } from "../engine/sliced-work";
import type { V3 } from "../engine/vec";
import { aboutShip, applyVoyage, readyVoyage } from "./airship-voyage";
import { burnable, burningHidden, drawBurning, readyBurning } from "./airship-burning";
import { drawJobs, hangCars, jobsHidden, readyJobs } from "./airship-jobs";
import { looseCars } from "../missions/airship-jobs";
import { hearFire } from "./airship-fire-sound";
import { drawCrash, tears } from "./airship-crash";
import { drawRake, hearRake } from "./airship-rake";
import { drawLeap, readyLeap } from "./airship-leap";
import { drawRide, readyRide } from "./airship-ride";
import { wingHands } from "./wing-hands";
import { hearRide } from "./airship-ride-sound";
import { chuteOpens, drawParachute } from "./parachute";
import { modelled } from "../airship-models";
import { airshipParts, fitOne, fitShip, fittedInside, pieceMesh } from "./airship-fittings";
import { paintedSquares } from "./painted-show";
import type { BattleAudio } from "../battle-audio";
import type { RenderScene } from "./scene";
import type { ArchitectureSurface } from "../architecture-geometry";
import { longitudinals, lowerSkin, ringBands, tailSurfaces, upperSkin, type MeshData as ZeppelinMesh } from "../zeppelin-geometry";
import { ZeppelinRaidView } from "../zeppelin-raid-view";
import { undersideLevel, undersideStairs } from "../zeppelin-underside";
import { zeppelinInterior } from "../zeppelin-interior";
import { fallRules, raidFlak, raidRounds, sisterFireSites } from "../zeppelin-raid";
import { hullRadius } from "../zeppelin-map";
import { coplanarInsets, everywhereMask, hullFills, hullLampLight, underSkinMask, underZeppelinSkin } from "../zeppelin-light";
import { addBoxes, emptyBoxMesh, packedBoxes } from "../backdrop";
import { lookNoise } from "../battlefield-look";
import { battlePerformance } from "../engine/battle-performance";
import * as pc from "playcanvas";
import type { Box } from "../map";
import type { Renderer } from "../rendering";
import { color } from "./shared";

// Zeppelin: each box keeps its collider and takes the look of what it is.
// The hull's fill shows only from inside, as girder sides along the keel
// and gas-cell linen above it.
export function zeppelinSurface(self: Renderer, e: pc.Entity, b: Box) {
  // The model of it stands in its place (src/render/airship-fittings.ts); the box stays to stop what hits it.
  if (airshipParts() && modelled(b.id!)) {
    e.render!.enabled = false;
    return;
  }
  const id = b.id!.replace(/^zep-(hatch-\d-)?(bow-|torn-\d+-)?/, "");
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
  if (surface === "fabric" || surface === "plaster")
    for (const instance of e.render!.meshInstances) instance.material = dopedLinen(self, tint);
  // Fuel tanks are aluminium drums standing in the keel.
  if (id.startsWith("tank-")) {
    const drum = self.modelMesh("zeppelin:tank", () => {
      const g = new pc.CylinderGeometry({ radius: 0.5, height: 1, heightSegments: 1, capSegments: 20 });
      return { positions: g.positions!, normals: g.normals!, uvs: g.uvs!, indices: g.indices! };
    });
    e.render!.meshInstances = [new pc.MeshInstance(drum, self.surfaceMaterial(surface, tint), e)];
  }
}

// Doped linen as it shows from inside her: a fine weave, laced seams where the
// widths of cloth meet, and the dope run a little unevenly.
function dopedLinen(self: Renderer, tint: string) {
  const key = `doped linen ${tint}`;
  let m = self.materials.get(key) as pc.StandardMaterial | undefined;
  if (!m) {
    m = new pc.StandardMaterial();
    m.diffuseMap = self.texture("doped linen", 256, 256, () => {
      const out = new Uint8Array(256 * 256 * 4);
      for (let y = 0, i = 0; y < 256; y++)
        for (let x = 0; x < 256; x++, i += 4) {
          const seam = Math.min(x % 128, 128 - (x % 128)),
            stitch = seam > 2 && seam < 5 && y % 8 < 4 ? 0.24 : 0,
            run = lookNoise((x / 256) * 8, (y / 256) * 2, 2) * 0.1 + lookNoise((x / 256) * 3, (y / 256) * 3, 3) * 0.12,
            tone = 0.78 + ((x + y) % 2) * 0.03 + run - (seam < 1.5 ? 0.3 : seam < 7 ? 0.08 : 0) - stitch;
          out[i] = 255 * Math.min(1, tone);
          out[i + 1] = 250 * Math.min(1, tone);
          out[i + 2] = 238 * Math.min(1, tone);
          out[i + 3] = 255;
        }
      return out;
    });
    m.diffuseMap.srgb = true;
    m.diffuse = color(tint);
    m.gloss = 0.3;
    m.update();
    self.materials.set(key, m);
  }
  return m;
}

// The airship outside its walkways: doped-linen skin over the main rings,
// tail fins, the gondolas under bow and stern and an engine and propeller
// behind each engine car. Presentation only; nothing here collides.
export function* buildZeppelin(self: Renderer): Work {
  const burns = !!self.map.mission?.burns,
    // Boarded, she keeps her hatches shut.
    layout = burns ? { ...self.map.zeppelin!, hatches: [] } : self.map.zeppelin!,
    { axis } = layout.hull,
    previous = self.batchGroup,
    parent = self.mapRoot,
    // Made in Blender, or the shapes made below.
    fitted = !!airshipParts();
  self.batchGroup = self.mapBatch;
  const shell = (name: string, key: string, build: () => ZeppelinMesh, surface: ArchitectureSurface, tint: string) => {
    const e = self.cube(name, 0, 0, 0, 1, 1, 1, tint, false, parent);
    e.render!.meshInstances = [new pc.MeshInstance(self.modelMesh(key, build), self.surfaceMaterial(surface, tint), e)];
  };
  // The 1917 height climbers' paint: clear-doped linen along the top,
  // black dope over the sides and underside against the searchlights.
  shell("airship skin, clear doped", "zeppelin:skin-top", () => upperSkin(layout), "fabric", "#c3c2b8");
  yield "zeppelin";
  shell("airship skin, black doped", "zeppelin:skin-under", () => lowerSkin(layout), "fabric", "#232425");
  yield "zeppelin";
  shell("airship ring bands", "zeppelin:rings", () => ringBands(layout), "iron", "#7d7f78");
  yield "zeppelin";
  // Where she is to burn, the girders are what stays when the linen has gone.
  shell("airship longitudinals", "zeppelin:longitudinals", () => longitudinals(layout), burns ? "iron" : "fabric", "#8e8d85");
  yield "zeppelin";
  // Cruciform tail: fixed fins, with the rudders and elevators behind
  // them doped dark.
  shell("tail fins", "zeppelin:fins", () => tailSurfaces(layout).fins, "fabric", "#b4b2a8");
  yield "zeppelin";
  shell("rudders and elevators", "zeppelin:controls", () => tailSurfaces(layout).controls, "fabric", "#2c2e30");
  yield "zeppelin";
  // What the parts go on: the ship, or an engine car that the mission can tear off her.
  let hold = parent;
  const loose = burns ? hangCars(self) : undefined;
  // Onto a loose car, by its place among them, or back onto the ship for -1.
  const onLoose = (which: number) => {
    hold = loose?.[which] ?? parent;
    self.batchGroup = which < 0 ? self.mapBatch : -1;
  };
  const part = (name: string, x: number, y: number, z: number, w: number, h: number, d: number, tint: string) =>
    self.cube(name, x, y, z, w, h, d, tint, false, hold);
  // Propellers turn (drawZeppelinRaid), so they stay out of the batch:
  // a hub with four blades on a pivot about the thrust line (x).
  self.zeppelinProps = [];
  const propeller = (x: number, y: number, z: number) => {
    const batched = self.batchGroup;
    self.batchGroup = previous;
    const pivot = new pc.Entity("propeller");
    pivot.setLocalPosition(x, y, z);
    hold.addChild(pivot);
    const blurred = pieceMesh(self, "blur"),
      disc = self.cube("propeller blur", -0.06, 0, 0, 0.01, 3.6, 3.6, "#3a3028", false, pivot);
    // A faint disc where the blades blur.
    if (blurred) {
      disc.setLocalScale(1, 1, 1);
      disc.render!.meshInstances = [new pc.MeshInstance(blurred, self.zeppelinBlur(), disc)];
    }
    disc.render!.material = self.zeppelinBlur();
    disc.render!.castShadows = false;
    self.zeppelinProps.push(pivot);
    self.batchGroup = batched;
    if (fitOne(self, pivot, "propeller", {}, true)) return;
    self.batchGroup = previous;
    self.cube("propeller hub", 0, 0, 0, 0.35, 0.35, 0.35, "#2f3230", false, pivot);
    for (const a of [0, 90]) {
      const blade = self.cube("propeller blade", -0.05, 0, 0, 0.08, 3.6, 0.26, "#5a4632", false, pivot);
      blade.setLocalEulerAngles(a, 0, 0);
    }
    self.batchGroup = batched;
  };
  // The two cars slung under the hull (src/zeppelin-underside.ts builds their
  // floors, sides and roofs): struts up to the hull, windows lit warm on the
  // control car, engine and propeller behind the stern's.
  const bottom = (x: number) => axis - hullRadius(x);
  const [control, stern] = layout.slungCars,
    floor = undersideLevel,
    roof = floor + 2.55;
  for (const c of layout.slungCars) {
    const mid = (c.x0 + c.x1) / 2;
    part("slung car keel", mid, floor - 0.35, 0, c.x1 - c.x0 - 1.2, 0.3, 1.8, "#3b3e3a");
    for (const x of fitted ? [] : [c.x0 + 1.4, c.x1 - 0.4])
      for (const z of [-1.6, 1.6]) {
        const top = bottom(x) + 0.35;
        part("slung car strut", x, (roof + top) / 2, z, 0.12, top - roof, 0.12, "#3d413e");
      }
  }
  yield "zeppelin";
  // A mullion every 90 cm above the control car's sides, with a lit strip under the roof.
  for (const z of [control.z0 - 0.08, control.z1 + 0.08]) {
    for (let x = control.x0 + 1; x < control.x1; x += 0.9) part("window frame", x, floor + 1.7, z, 0.06, 1.4, 0.06, "#2d302d");
    const lit = part("control car lamp strip", (control.x0 + control.x1) / 2 + 0.4, floor + 2.28, z * 0.94, 6, 0.08, 0.1, "#ffd59a");
    lit.render!.material = self.zeppelinGlow("#e8b678");
  }
  yield "zeppelin";
  // The wheel, at the nose, turning as she is steered, and the instrument board before it.
  {
    const batched = self.batchGroup;
    self.batchGroup = previous;
    const wheel = self.joint("steering wheel", parent, control.x1 - 0.75, floor + 1.05, 0);
    const made = fitOne(self, wheel, "wheel");
    for (let k = 0; !made && k < 4; k++)
      self.cube("wheel spoke", 0, 0, 0, 0.05, 1.05, 0.05, "#6b4a2c", false, wheel).setLocalEulerAngles(k * 45, 0, 0);
    for (let k = 0; !made && k < 8; k++) {
      const a = (k * Math.PI) / 4;
      self
        .cube("wheel rim", 0, 0.42 * Math.cos(a), 0.42 * Math.sin(a), 0.06, 0.07, 0.36, "#7d5733", false, wheel)
        .setLocalEulerAngles(k * 45, 0, 0);
    }
    self.batchGroup = batched;
    readyVoyage(self, wheel);
  }
  if (!fitted) part("instrument board", control.x1 - 0.2, floor + 1.15, 0, 0.1, 0.4, 2.4, "#4a3a28");
  part("trail rope", 46.9, floor - 4.5, -1, 0.05, 9, 0.05, "#4a3f30");
  // The stern car's engine stands outside its after end.
  if (!fitted) part("engine", stern.x0 - 0.95, floor + 0.75, 0, 1.5, 0.9, 1.5, "#4c504b");
  for (const z of fitted ? [] : [stern.z0 - 0.25, stern.z1 + 0.25])
    part("radiator", stern.x0 + 1, floor + 1.2, z, 1.2, 0.9, 0.12, "#2a2c2a");
  propeller(stern.x0 - 1.9, floor + 1.1, 0);
  yield "zeppelin";
  // Rails are bars on posts.
  for (const b of fitted ? [] : self.map.boxes) {
    if (!/^zep-(bow-)?rail-/.test(b.id ?? "")) continue;
    if (loose) onLoose(looseCars.findIndex((c) => c.parts.test(b.id!)));
    const long = b.w >= b.d,
      length = long ? b.w : b.d,
      floor = (b.baseY ?? 0) - 0.95;
    for (let s = -length / 2; s <= length / 2 + 1e-6; s += Math.max(0.6, length / Math.ceil(length / 1.6)))
      part("rail post", long ? b.x + s : b.x, floor + 0.5, long ? b.z : b.z + s, 0.06, 1.0, 0.06, "#454a47");
  }
  if (loose) onLoose(-1);
  // Warm lamps hang between the frames (src/zeppelin-interior.ts).
  const { gallery, keel } = layout.levels;
  const lamps: V3[] = [];
  const lamp = (x: number, y: number, z: number) => {
    lamps.push({ x, y, z });
    const glass = part("airship lamp", x, y, z, 0.2, 0.14, 0.2, "#ffd9a0");
    let glow = self.materials.get("zeppelin lamp");
    if (!glow) {
      glow = new pc.StandardMaterial();
      glow.useLighting = false;
      glow.emissive = color("#ffd9a0");
      if (burns) tears(self, glow);
      glow.update();
      self.materials.set("zeppelin lamp", glow);
    }
    const bulb = pieceMesh(self, "bulb");
    if (bulb) {
      glass.setLocalScale(1, 1, 1);
      glass.render!.meshInstances = [new pc.MeshInstance(bulb, glow, glass)];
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
  yield "zeppelin";
  // Inside the hull (src/zeppelin-interior.ts): gas cells bulging between
  // the frames, the keel's girders, pipes, netting and bomb doors. Her bombs are
  // made apart, since they can go (airship-leap.ts, airship-jobs.ts).
  const inside = zeppelinInterior(false, !fitted),
    girderBoxes = emptyBoxMesh(),
    device = self.app.graphicsDevice;
  for (let i = 0; i < inside.boxes.length; i += 400) {
    yield "zeppelin";
    addBoxes(girderBoxes, inside.boxes.slice(i, i + 400));
  }
  yield "zeppelin";
  const struts = packedBoxes(girderBoxes);
  yield "zeppelin";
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
    const e = self.joint(name, parent),
      material = burns && name === "airship gas cells and bombs" ? cells(self) : burns ? girders(self) : self.paintedMaterial(),
      instances = paintedSquares(self, m, material, e);
    // The sun is left out under the skin, so nothing in here throws a shadow.
    e.addComponent("render", { meshInstances: instances, castShadows: false, receiveShadows: true });
  }
  yield "zeppelin";
  self.zeppelinExhausts = [];
  // Each walkable engine car carries its engine and propeller at its after end.
  for (const c of layout.engineCars) {
    const z = (c.z0 + c.z1) / 2,
      side = Math.sign(z),
      inner = side > 0 ? c.z0 : c.z1;
    if (loose) onLoose(looseCars.findIndex((q) => q.x0 === c.x0 && q.z0 === c.z0));
    // A six-cylinder Maybach: crankcase, a row of cylinders with their
    // exhaust manifold and stack, and the radiator ahead of it.
    if (!fitted) part("engine", c.x0 - 0.75, 0.75, z, 1.5, 0.9, 1.5, "#4c504b");
    for (let k = 0; !fitted && k < 6; k++) part("engine cylinder", c.x0 - 1.35 + k * 0.24, 1.45, z, 0.18, 0.55, 0.42, "#5d625c");
    if (!fitted) part("exhaust manifold", c.x0 - 0.75, 1.55, z + side * 0.32, 1.5, 0.1, 0.1, "#3a2a20");
    if (!fitted) part("exhaust stack", c.x0 - 0.05, 2.0, z + side * 0.32, 0.12, 0.9, 0.12, "#3a2a20");
    // Two of the cars have a stair where it would stand.
    if (!fitted && !undersideStairs.some((x) => Math.abs(x - c.x1) < 0.5 && z > 0))
      part("engine radiator", c.x1 + 0.1, 1.3, z, 0.15, 1.1, 1.6, "#2b2d2b");
    self.zeppelinExhausts.push({ x: c.x0 - 0.05, y: 2.5, z: z + (fitted ? 1 : side) * 0.32 });
    propeller(c.x0 - 1.65, 1.1, z);
    for (const x of fitted ? [] : [c.x0 + 0.5, c.x1 - 0.5])
      part("engine car strut", x, 3.6, inner + side * 0.15, 0.12, 2.1, 0.12, "#3d413e");
  }
  if (loose) onLoose(-1);
  yield* fitShip(
    self,
    burns ? girders(self) : self.paintedMaterial(),
    lamps,
    loose && {
      parents: loose,
      box: (id) => looseCars.findIndex((c) => c.parts.test(id)),
      car: (c) => looseCars.findIndex((q) => q.x0 === c.x0 && q.z0 === c.z0),
    },
  );
  if (loose) {
    readyJobs(self, loose);
    readyRide(self);
    self.wingHands = (rig, p, tick, holdFree) => wingHands(self, rig, p, tick, holdFree);
  }
  self.batchGroup = previous;
  if (burns) readyBurning(self);
  else readyLeap(self);
}
function girders(self: Renderer) {
  let m = self.materials.get("airship girders") as pc.StandardMaterial | undefined;
  if (!m) {
    m = self.paintedMaterial().clone() as pc.StandardMaterial;
    tears(self, m);
    m.update();
    self.materials.set("airship girders", m);
  }
  return m;
}
function cells(self: Renderer) {
  let m = self.materials.get("burning gas cells") as pc.StandardMaterial | undefined;
  if (!m) {
    m = self.paintedMaterial().clone() as pc.StandardMaterial;
    burnable(self, m);
    m.update();
    self.materials.set("burning gas cells", m);
  }
  return m;
}

// Everything under the Zeppelin's skin drops out of the sun's light mask
// (src/zeppelin-light.ts), before the static batches merge it: the hull's
// lamps and the sky light it, with no sun leaking through in streaks the
// shadow map redraws differently as the view turns.
export function shadeUnderSkin(self: Renderer) {
  // The whole-ship meshes: the frame and cells inside, the skin outside.
  const under = new Set(["airship girders and fittings", "airship gas cells and bombs", fittedInside]);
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
  // An engine that has stopped in the fight for the wheel (src/missions/airship-wheel.ts) turns nothing and smokes no more.
  const down = g.mission?.goals.find((q) => q.id === "engine" && !q.done),
    stopped = (at: { x: number; z: number }) => !!down && Math.abs(at.x - down.x) < 8 && Math.abs(at.z - down.z) < 2;
  for (const [i, prop] of self.zeppelinProps.entries())
    if (!stopped(prop.getLocalPosition())) prop.setLocalEulerAngles((seconds * 1400 + i * 37) % 360, 0, 0);
  const view = (self.zeppelinRaid ??= new ZeppelinRaidView(self.app, self.mapRoot, self.map.zeppelin!, self.look));
  const eye = self.camera.getPosition();
  applyVoyage(self, g, tick, dt, view.root);
  view.draw(seconds, eye, self.camera.right, self.camera.up);
  const core = self.battle().core;
  // Engine exhaust streams aft on the ship's way, a puff every 0.15 s.
  self.exhaustAt += dt;
  if (self.exhaustAt > 0.15) {
    self.exhaustAt = 0;
    for (const [i, at] of self.zeppelinExhausts.entries()) if (!stopped(at)) core.exhaust(at, { x: -14, y: 0, z: 0 }, 0.45, tick * 13 + i);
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
      if (stern) core.skyBurst(aboutShip(view.root, stern), 4417);
    }
    self.raidBurstShown = burning;
    for (const f of sisterFireSites(l44, self.raidFireSites)) core.skyFire(4400 + f.id, aboutShip(view.root, f), f.heat, dt);
  }
  drawLeap(self, g, tick, (at) => aboutShip(view.root, at));
  drawRide(self, g, tick, dt);
  drawCrash(self, g, tick, dt);
  drawJobs(self, g, tick, dt, view);
  drawRake(self, g, tick, view.ship("L 50"));
  drawBurning(self, g, tick, dt, view.root);
  battlePerformance.end("zeppelinRaid", start);
}

export { burnable, tears };
/** Shows the shader warm-up what the mission only brings out later, so that nothing compiles as the ships meet or a man pulls his cord. */
export function warmMission(self: Renderer, at: pc.Vec3) {
  const hidden = [...jobsHidden(self), ...burningHidden(self)].filter((e) => !e.enabled);
  if (!hidden.length) return;
  for (const e of hidden) e.enabled = true;
  drawParachute(self, -1, at, chuteOpens.at + chuteOpens.over);
  return () => {
    for (const e of hidden) e.enabled = false;
    drawParachute(self, -1, undefined);
  };
}

/** What a mission adds to her sound: the aeroplanes of the way in, and the fire. */
export function hearAirship(audio: BattleAudio, g: RenderScene) {
  hearRide(audio, g);
  hearRake(audio, g);
  hearFire(audio, g);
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
