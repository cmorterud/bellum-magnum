// Crewed weapons and dropped weapons: mortars, field guns, emplacements and
// their range rings, and weapons lying on the ground.
//
// Functions here take the Renderer (src/rendering.ts) as `self` and reach
// other work through its methods, so a test or tool that swaps one method on
// a renderer still sees every call go through it.
import type { RenderScene } from "./scene";
import { nearCascades } from "../detail-budget";
import { emplacementRules, emplacementView, gunReloadProgress, type Emplacement } from "../emplacements";
import { fieldGunReloadTicks } from "../field-gun-stats";
import { fieldGunLoading } from "../view-reload";
import { poseMounted, type MountedParts } from "./mounted-gun";
import { mortarSpread, tubeElevation } from "../mortar";
import { castAs, castingShape } from "../engine/render/shape-caster";
import { drawTogether } from "../engine/render/drawn-together";
import { isMortarWeapon, mortarFor } from "../mortar-stats";
import { emplacedGunName, factionFor } from "../loadouts";
import { fieldGunMeshes, fieldGunPaint, gunShapes } from "../field-gun-geometry";
import { fieldGunModelOf, fieldGunRules, type FieldGunModel } from "../field-gun-stats";
import { weaponDesign } from "../weapon-design";
import { recoilFeel, recoilBuzz } from "../recoil";
import { viewDirection } from "../player-view";
import * as pc from "playcanvas";
import { dropFrame, type DroppedWeapon, type DropPoints } from "../weapon-drops";
import { groundHeight } from "../map";
import { firedTrail, wakeId } from "../round-wakes";
import type { Renderer } from "../rendering";
import { color, rifleShown, showRifle, type EmplacementMesh } from "./shared";
import { paintVehiclePlate } from "./materials";

// Each nation's mounted gun: the Vickers with its fluted water jacket and
// steam condenser, the MG 08 on its sled with a smooth jacket and muzzle
// booster, and the air-cooled Hotchkiss with brass fins and a feed strip.
// A trench mortar: baseplate, tube on its elevation joint, and a bipod.
export function buildMortar(self: Renderer, name: string): EmplacementMesh {
  const root = self.joint(name, self.app.root);
  const steel = "#363c38",
    plate = "#4c5248",
    dark = "#1b201f";
  // The Ottoman thrower is drawn as the Granatenwerfer it stands in for.
  const german = name === "Granatenwerfer 16" || name === "Light bomb thrower",
    french = name.startsWith("Mortier");
  const garland = name === "Garland trench mortar",
    wood = "#6b5136",
    tin = "#9a978b";
  // The baseplate the tube's foot sits in; Garland's is a wooden block.
  if (garland) {
    self.cube("wooden base", 0, 0.05, 0.02, 0.46, 0.1, 0.5, wood, false, root);
    for (const x of [-0.17, 0.17]) self.cube("base batten", x, 0.105, 0.02, 0.06, 0.02, 0.52, "#54402b", false, root);
  } else {
    self.riflePart("baseplate", 0, 0.03, 0.02, german ? 0.42 : 0.56, 0.05, german ? 0.36 : 0.46, "steel", root, "slot");
    self.riflePart("baseplate rib", 0, 0.065, 0.02, 0.06, 0.025, german ? 0.34 : 0.44, "edge", root, "slot");
  }
  const yaw = self.joint("traverse", root, 0, 0.07, 0);
  const barrel = self.joint("elevation", yaw);
  const slide = self.joint("recoiling tube", barrel);
  const length = german ? 0.62 : french ? 0.78 : garland ? 0.5 : 1.05,
    bore = german ? 0.07 : french ? 0.1 : garland ? 0.085 : 0.095;
  // Steel parts take the weapon materials (blued steel, worn edges, the
  // black bore); anything painted keeps its flat colour.
  const metal: Record<string, string> = { [steel]: "steel", [plate]: "steel", [dark]: "dark" };
  const cylinder = (label: string, y: number, diameter: number, height: number, color: string) => {
    if (metal[color]) {
      const part = self.riflePart(label, 0, y, 0, diameter, height, diameter, metal[color], slide, "shroud");
      if (part.render) part.render.castShadows = true;
      return part;
    }
    const part = self.joint(label, slide, 0, y, 0);
    part.addComponent("render", { type: "cylinder", material: self.material(color), castShadows: true, receiveShadows: true });
    part.setLocalScale(diameter, height, diameter);
    return part;
  };
  if (german) {
    // A spigot: a thin rod on which the finned bomb sits, over a small cradle.
    cylinder("spigot", length / 2, 0.035, length, steel);
    cylinder("spigot collar", 0.08, 0.08, 0.1, plate);
    cylinder("bomb body on spigot", length + 0.04, 0.11, 0.22, "#5b5f48");
  } else {
    cylinder("tube", length / 2, bore, length, steel);
    cylinder("breech cap", 0.04, bore + 0.03, 0.08, plate);
    cylinder("muzzle band", length - 0.03, bore + 0.018, 0.05, plate);
    cylinder("bore", length + 0.002, bore * 0.72, 0.004, dark);
  }
  if (garland) {
    // No bipod: the short barrel sits in a wooden cradle bolted to the
    // base, the shaft of a jam-tin bomb standing out of its muzzle. Range
    // was set by propping the base up, aim by turning the whole mortar.
    for (const side of [-1, 1]) self.cube("cradle cheek", side * 0.075, 0.12, -0.02, 0.025, 0.2, 0.26, wood, false, yaw);
    self.cube("cradle bolt", 0, 0.12, -0.02, 0.2, 0.03, 0.03, steel, false, yaw);
    self.cube("range prop", 0, -0.02, -0.2, 0.3, 0.06, 0.08, "#54402b", false, yaw);
    cylinder("bomb shaft", length + 0.06, 0.022, 0.14, "#7b6446");
    for (let i = 0; i < 3; i++) {
      const spare = self.joint("spare jam-tin bomb", root, 0.36, 0.08, -0.12 + i * 0.13);
      self.cube("tin", 0, 0, 0, 0.09, 0.1, 0.09, tin, false, spare);
      self.cube("shaft", 0, 0, 0.12, 0.022, 0.022, 0.2, "#7b6446", false, spare);
    }
    return { root, yaw, barrel, slide, name };
  }
  // The bipod stands ahead of the baseplate and holds the tube at its collar.
  const collar = new pc.Vec3(0, 0.07 + length * 0.55 * Math.sin(1.13), -length * 0.55 * Math.cos(1.13));
  for (const side of [-1, 1]) {
    const foot = new pc.Vec3(side * (german ? 0.2 : 0.26), -0.06, collar.z - 0.2);
    const center = new pc.Vec3().add2(foot, collar).mulScalar(0.5);
    const leg = self.cube("bipod leg", center.x, center.y, center.z, 0.03, 0.03, foot.distance(collar), steel, false, yaw);
    leg.lookAt(yaw.getWorldTransform().transformPoint(collar));
    self.cube("bipod foot", foot.x, foot.y + 0.01, foot.z, 0.07, 0.02, 0.07, plate, false, yaw);
  }
  self.cube("traversing screw", 0, collar.y, collar.z, 0.24, 0.035, 0.035, plate, false, yaw);
  // Spare bombs stacked beside the plate.
  for (let i = 0; i < 3; i++) self.cube("spare bomb", 0.42, 0.06, -0.12 + i * 0.13, 0.09, 0.09, 0.26, "#5b5f48", false, root);
  return { root, yaw, barrel, slide, name };
}

// A field gun (src/field-guns.ts): carriage, wheels and shield on the
// traverse joint, cradle and sight on the elevation joint, the barrel and
// breech on the recoiling slide. One mesh per material on each.
export function buildFieldGun(self: Renderer, name: string, model: FieldGunModel): EmplacementMesh {
  const root = self.joint(name, self.app.root);
  const yaw = self.joint("traverse", root);
  // The carriage tilts to sit on rough ground: wheels and spade on the earth.
  const tilt = self.joint("carriage", yaw);
  const barrel = self.joint("cradle", tilt, 0, fieldGunRules.boreHeight, 0);
  const slide = self.joint("recoiling barrel", barrel);
  const meshes = fieldGunMeshes(model);
  const paint = self.fieldGunPaintMaterial(fieldGunPaint[model]);
  const wood = self.fieldGunPaintMaterial(model === "m1897" ? "#4b5553" : model === "fk96" ? "#4e5046" : "#424636");
  const edge = self.materials.get("rifle-material-edge") ?? self.weaponMaterial("edge", "#6f716e");
  const steel = self.materials.get("rifle-material-steel") ?? self.weaponMaterial("steel", "#2c2f33");
  const dark = self.materials.get("rifle-material-dark") ?? self.weaponMaterial("dark", "#131517");
  const part = (label: string, key: keyof typeof meshes, material: pc.Material, parent: pc.Entity) => {
    const entity = new pc.Entity(label);
    parent.addChild(entity);
    if (!self.app.graphicsDevice) return entity;
    const mesh = self.modelMesh(`field-gun-${model}-${key}`, () => meshes[key], true);
    // Lit, not shadowed by itself: from the layer's seat the backs of the
    // shield and carriage would otherwise go black.
    entity.addComponent("render", {
      meshInstances: [new pc.MeshInstance(mesh, material, entity)],
      castShadows: true,
      receiveShadows: false,
    });
    return entity;
  };
  part("carriage and shield", "paint", paint, tilt);
  part("wheels", "wood", wood, tilt);
  part("tyres and spade", "iron", edge, tilt);
  part("fittings", "dark", dark, tilt);
  part("cradle and recoil gear", "cradle", paint, barrel);
  part("sight and handwheel", "sight", steel, barrel);
  part("barrel", "barrel", paint, slide);
  part("breech", "breech", steel, slide);
  // The block closes the ring's rear face and swings open like a door, hung
  // on the layer's side.
  const { barrel: turned, breech } = gunShapes[model],
    mouth = turned.at(-1)![0] + breech.length - 0.02,
    half = breech.size * 0.42;
  const door = self.joint("breech door", slide, -half, 0, mouth);
  self.riflePart("breech block", half, 0, 0.03, half * 2, half * 2, 0.06, "edge", door, "slot");
  self
    .riflePart("breech lever", half * 1.7, -half * 0.8, 0.07, 0.022, half * 1.3, 0.022, "steel", door, "slot")
    .setLocalEulerAngles(0, 0, 30);
  self.riflePart("chamber", 0, 0, mouth - 0.012, 0.11, 0.03, 0.11, "dark", slide, "shroud").setLocalEulerAngles(90, 0, 0);
  const round = self.joint("loading round", slide);
  self.riflePart("shell case", 0, 0, 0, 0.09, 0.3, 0.09, "brass", round, "shroud").setLocalEulerAngles(90, 0, 0);
  self.riflePart("shell rim", 0, 0, 0.147, 0.1, 0.008, 0.1, "brass", round, "shroud").setLocalEulerAngles(90, 0, 0);
  const shell = self.riflePart("shell nose", 0, 0, -0.22, 0.08, 0.19, 0.08, "edge", round, "pin");
  shell.setLocalEulerAngles(-90, 0, 0);
  const shellScale = shell.getLocalScale().clone();
  round.setLocalScale(0, 0, 0);
  part("bore", "bore", dark, slide);
  const mesh: EmplacementMesh = {
    root,
    yaw,
    barrel,
    slide,
    name,
    tilt,
    trail: gunShapes[model].trailLength,
    track: gunShapes[model].track,
    loading: { door, round, shell, shellScale, mouth },
  };
  drawFieldGunTogether(self, mesh);
  return mesh;
}

// One mesh a material for the whole gun. The round is brought out for it: a part
// scaled to nothing as the meshes are joined would get a mesh of its own.
function drawFieldGunTogether(self: Renderer, mesh: EmplacementMesh) {
  const { batcher, graphicsDevice } = self.app;
  if (!batcher || !graphicsDevice) return;
  const { round, shell, shellScale } = mesh.loading!,
    size = round.getLocalScale().clone(),
    nose = shell.getLocalScale().clone();
  round.setLocalScale(pc.Vec3.ONE);
  shell.setLocalScale(shellScale);
  mesh.together = drawTogether(self.app, mesh.root, mesh.root.findComponents("render") as pc.RenderComponent[]);
  round.setLocalScale(size);
  shell.setLocalScale(nose);
}

// Seen from the layer's seat the backs of the shield and carriage face
// away from the sun and would go black: there each material is swapped for
// a copy carrying some of its own colour in the shade.
export function fieldGunViewMaterial(self: Renderer, material: pc.Material) {
  const key = `field-gun-view-${material.id}`;
  let view = self.materials.get(key);
  if (view) return view;
  const copy = (material as pc.StandardMaterial).clone();
  // Weapon steels carry their colour in a texture: lift them by their tint.
  const d = self.weaponTints.get(material) ?? copy.diffuse,
    k = self.weaponTints.has(material) ? 0.8 : 1;
  copy.emissive = new pc.Color(d.r * k + 0.02, d.g * k + 0.02, d.b * k + 0.02);
  copy.update();
  self.materials.set(key, copy);
  return copy;
}

export function setFieldGunView(self: Renderer, mesh: EmplacementMesh, near: boolean) {
  if (mesh.near === near) return;
  // As it is built it is seen from outside.
  const first = mesh.near === undefined && !near;
  mesh.near = near;
  if (first) return;
  // Its layer sees it in other materials, a part at a time.
  mesh.together?.apart();
  for (const render of mesh.root.findComponents("render") as pc.RenderComponent[])
    for (const instance of render.meshInstances) {
      const own = instance as pc.MeshInstance & { ownMaterial?: pc.Material };
      own.ownMaterial ??= instance.material ?? undefined;
      if (own.ownMaterial) instance.material = near ? self.fieldGunViewMaterial(own.ownMaterial) : own.ownMaterial;
    }
  if (!near) drawFieldGunTogether(self, mesh);
}

// Painted steel: flat colour and a dull sheen. No normal map: the carriage's
// box faces have no usable tangents and would shade black.
export function fieldGunPaintMaterial(self: Renderer, tint: string) {
  const key = `field-gun-paint-${tint}`;
  let material = self.materials.get(key);
  if (material) return material;
  const paint = new pc.StandardMaterial();
  paint.diffuse = color(tint);
  paint.gloss = 0.32;
  paint.specular = color("#1c1d1b");
  paint.cull = pc.CULLFACE_NONE;
  if (self.app.graphicsDevice) paintVehiclePlate(self, paint);
  paint.update();
  self.materials.set(key, paint);
  return paint;
}

export function buildEmplacement(self: Renderer, name: string): EmplacementMesh {
  const fieldModel = fieldGunModelOf(name);
  // A field gun is already one mesh per material on each joint.
  return fieldModel ? self.buildFieldGun(name, fieldModel) : mergeGunParts(self, emplacementParts(self, name));
}

// Both armies' machine guns and mortars for the shader warm-up (frame.ts), so
// the first one set up in battle neither bakes its meshes nor compiles.
export function warmGuns(self: Renderer, at: pc.Vec3) {
  const names = new Set<string>();
  for (const team of ["blue", "red"] as const) {
    const faction = factionFor(self.map, team);
    names.add(emplacedGunName(faction, self.map.era)).add(mortarFor(faction).name);
  }
  const roots = [...names].map((name) => buildEmplacement(self, name).root);
  // And one hot barrel: the glow is its own shader, hidden until a gun has fired long.
  if (roots.length) self.heatGlow(roots[0], 0, 0.05, 0.5).enabled = true;
  for (const root of roots) root.setPosition(at);
  return () => {
    for (const root of roots) root.destroy();
  };
}

// A crewed machine gun or mortar as its separate parts.
export function emplacementParts(self: Renderer, name: string): EmplacementMesh {
  if (isMortarWeapon(name) || name === "Mortar preview") return self.buildMortar(name);
  const root = self.joint(name, self.app.root);
  const steel = "#343d3a",
    plate = "#51584e",
    brass = "#a8843c",
    canvas = "#6d6448";
  // The Ottoman Maxim is the MG 08 on its sled; ANZAC's Maxim stands on the Vickers tripod.
  const mg08 = name === "MG 08" || name === "Maxim M1909",
    hotchkiss = name === "Hotchkiss M1914";
  const beam = (label: string, from: pc.Vec3, to: pc.Vec3, width: number, parent = root, tint = steel) => {
    const center = new pc.Vec3().add2(from, to).mulScalar(0.5);
    const leg = self.cube(label, center.x, center.y, center.z, width, width, from.distance(to), tint, false, parent);
    leg.lookAt(parent.getWorldTransform().transformPoint(to));
  };
  const top = new pc.Vec3(0, emplacementRules.pivotHeight - 0.08, 0);
  if (mg08) {
    // Schlitten 08: two runners on the ground, braced, with the front legs
    // raised to put the gun at firing-step height.
    for (const side of [-1, 1]) {
      self.cube("sled runner", side * 0.27, 0.035, 0.05, 0.06, 0.05, 1.25, plate, false, root);
      self.cube("runner tip", side * 0.27, 0.07, -0.6, 0.06, 0.05, 0.12, plate, false, root).setLocalEulerAngles(25, 0, 0);
      beam("sled front leg", new pc.Vec3(side * 0.27, 0.06, -0.42), new pc.Vec3(side * 0.07, top.y, -0.04), 0.055);
    }
    beam("sled rear upright", new pc.Vec3(0, 0.06, 0.52), new pc.Vec3(0, top.y - 0.05, 0.06), 0.06);
    for (const z of [-0.42, 0.1, 0.52]) self.cube("sled cross bar", 0, 0.06, z, 0.6, 0.035, 0.05, steel, false, root);
    self.cube("sled cradle", 0, top.y - 0.02, 0, 0.18, 0.06, 0.22, plate, false, root);
  } else {
    for (const [x, z] of hotchkiss
      ? [
          [-0.48, -0.34],
          [0.48, -0.34],
          [0, 0.5],
        ]
      : [
          [-0.43, -0.39],
          [0.43, -0.39],
          [0, 0.47],
        ]) {
      beam("tripod leg", new pc.Vec3(x, 0.08, z), top, 0.068);
      self.cube("tripod foot", x, 0.038, z, 0.16, 0.075, 0.18, plate, false, root);
    }
    self.cube("tripod head", 0, top.y, 0, 0.16, 0.07, 0.16, plate, false, root);
  }

  const yaw = self.joint("traverse", root, 0, emplacementRules.pivotHeight, 0);
  const barrel = self.joint("elevation", yaw);
  // Everything that recoils on the mount.
  const slide = self.joint("recoiling gun", barrel);
  const tube = (label: string, z: number, diameter: number, length: number, color: string, x = 0, y = 0) => {
    const part = self.joint(label, slide, x, y, z);
    part.addComponent("render", { type: "cylinder", material: self.material(color), castShadows: true, receiveShadows: true });
    part.setLocalEulerAngles(90, 0, 0);
    part.setLocalScale(diameter, length, diameter);
    return part;
  };
  let glow: pc.Entity, mounted: MountedParts;
  const feedAt = hotchkiss ? new pc.Vec3(-0.06, 0.025, 0.03) : new pc.Vec3(0.08, 0.03, 0.02);
  const feed = self.joint("feed", slide, feedAt.x, feedAt.y, feedAt.z);
  // The handle on the right side that cocks it: an arm and its knob.
  const crankAt = hotchkiss ? new pc.Vec3(0.055, -0.02, 0.02) : new pc.Vec3(mg08 ? 0.095 : 0.085, 0.0, 0.17);
  const crank = self.joint("crank", slide, crankAt.x, crankAt.y, crankAt.z);
  if (hotchkiss) {
    self.riflePart("receiver", 0, -0.01, 0.1, 0.11, 0.13, 0.46, "steel", slide, "buttplate");
    self.riflePart("receiver top", 0, 0.06, 0.06, 0.1, 0.03, 0.3, "edge", slide, "buttplate");
    tube("air-cooled barrel", -0.47, 0.05, 0.8, "#2b302e");
    tube("gas cylinder", -0.3, 0.028, 0.46, steel, 0, -0.05);
    // Five broad brass cooling fins just ahead of the breech.
    for (let i = 0; i < 5; i++) tube("brass cooling fin", -0.11 - i * 0.045, 0.13, 0.012, brass);
    tube("muzzle", -0.86, 0.06, 0.04, plate);
    tube("muzzle opening", -0.882, 0.034, 0.012, "#181e1d");
    // A 30-round strip entering from the left, its rounds showing.
    self.cube("feed strip", -0.14, 0, 0, 0.3, 0.008, 0.05, "#6e705f", false, feed);
    for (let i = 0; i < 8; i++) self.cube("strip cartridge", -0.02 - i * 0.034, 0.015, 0, 0.012, 0.018, 0.075, brass, false, feed);
    self.riflePart("cocking arm", 0.02, 0, 0, 0.05, 0.016, 0.02, "edge", crank, "slot");
    self.riflePart("cocking knob", 0.05, 0, 0, 0.026, 0.028, 0.028, "edge", crank, "knob");
    mounted = {
      style: "strip",
      frame: slide,
      feed,
      feedAt,
      crank: { joint: crank, at: crankAt, knob: [0.05, 0, 0], turn: 0, draw: 0.12 },
      grips: [
        [-0.035, -0.05, 0.42],
        [0, -0.09, 0.25],
      ],
      upright: false,
    };
    self.riflePart("pistol grip", 0, -0.11, 0.25, 0.05, 0.13, 0.06, "walnut", slide, "knob");
    self.riflePart("butt", 0, -0.02, 0.4, 0.07, 0.1, 0.14, "walnut", slide, "buttplate");
    self.cube("sight post", 0, 0.06, -0.8, 0.012, 0.045, 0.02, steel, false, slide);
    glow = self.heatGlow(slide, -0.55, 0.062, 0.62);
  } else {
    self.riflePart("receiver", 0, -0.014, 0.07, mg08 ? 0.17 : 0.15, mg08 ? 0.17 : 0.15, mg08 ? 0.44 : 0.4, "steel", slide, "buttplate");
    // The feed cover swings up on the hinge at its front; the belt's rounds lie under it.
    const cover = self.joint("feed cover", slide, 0, mg08 ? 0.066 : 0.058, -0.1);
    self.riflePart("receiver cover", 0, 0, 0.16, mg08 ? 0.18 : 0.16, 0.034, 0.32, "steel", cover, "slot");
    self.riflePart("cover latch", 0, 0.016, 0.3, 0.05, 0.016, 0.03, "steel", cover, "slot");
    self.cube("feed way", 0, mg08 ? 0.07 : 0.062, 0.02, 0.13, 0.004, 0.09, "#23282a", false, slide);
    self.riflePart("hinge", 0, 0.071, -0.093, 0.148, 0.043, 0.038, "edge", slide, "buttplate");
    tube("water jacket", -0.41, mg08 ? 0.16 : 0.145, 0.65, steel);
    tube("jacket rear cap", -0.09, mg08 ? 0.172 : 0.158, 0.03, plate);
    tube("jacket front cap", -0.735, mg08 ? 0.15 : 0.135, 0.03, plate);
    if (mg08) {
      self.cube("water filler cap", 0.02, 0.09, -0.2, 0.04, 0.03, 0.04, "#858d85", false, slide);
      tube("muzzle booster", -0.8, 0.095, 0.11, plate);
      tube("booster cone", -0.87, 0.07, 0.04, steel);
      self.cube("steam vent", 0, -0.085, -0.66, 0.03, 0.03, 0.05, plate, false, slide);
    } else {
      // The corrugated jacket: raised flutes all round it.
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        self
          .cube("jacket flute", Math.cos(a) * 0.073, Math.sin(a) * 0.073, -0.41, 0.014, 0.014, 0.6, "#3c4542", false, slide)
          .setLocalEulerAngles(0, 0, (a * 180) / Math.PI);
      }
      tube("muzzle cup", -0.784, 0.084, 0.13, plate);
      tube("steam tube port", -0.7, 0.03, 0.05, plate, -0.06, -0.06);
    }
    tube("muzzle opening", -0.866, 0.047, 0.022, "#181e1d");
    for (const side of [-1, 1]) {
      self.riflePart("spade grip", side * 0.096, -0.046, 0.29, 0.038, 0.14, 0.043, "walnut", slide, "knob");
      self.riflePart("rear notch", side * 0.021, 0.103, 0.17, 0.02, 0.034, 0.02, "steel", slide, "buttplate");
      self.riflePart("fastener", side * 0.075, 0.005, 0.09, 0.012, 0.031, 0.031, "edge", slide, "pin").setLocalEulerAngles(0, 0, 90);
    }
    self.cube("sight post", 0, 0.085, -0.73, 0.015, 0.05, 0.027, steel, false, slide);
    // The cloth belt feeds in from the right and hangs to the box.
    self.cube("ammunition belt", 0.075, -0.05, 0, 0.15, 0.012, 0.06, canvas, false, feed).setLocalEulerAngles(0, 0, -48);
    for (let i = 0; i < 6; i++)
      self.cube("belt cartridge", 0.024 + i * 0.019, 0.012 - i * 0.021, 0, 0.014, 0.014, 0.075, brass, false, feed);
    for (let i = 0; i < 5; i++)
      self.cube("belt cartridge in the feed way", 0 - i * 0.026, 0.034, 0, 0.014, 0.012, 0.075, brass, false, feed);
    self.riflePart("crank arm", 0.012, 0.03, 0.035, 0.014, 0.022, 0.1, "edge", crank, "slot").setLocalEulerAngles(-35, 0, 0);
    self.riflePart("crank knob", 0.03, 0.058, 0.074, 0.034, 0.03, 0.03, "edge", crank, "knob");
    mounted = {
      style: "belt",
      frame: slide,
      feed,
      feedAt,
      cover: { hinge: cover, length: 0.31, open: 68 },
      crank: { joint: crank, at: crankAt, knob: [0.03, 0.058, 0.074], turn: 75, draw: 0 },
      grips: [
        [-0.11, -0.046, 0.29],
        [0.11, -0.046, 0.29],
      ],
      upright: true,
    };
    glow = self.heatGlow(slide, -0.81, mg08 ? 0.1 : 0.09, mg08 ? 0.15 : 0.17);
  }
  self.cube("ammunition box", 0.27, 0.145, 0.16, 0.3, 0.28, 0.42, "#505743", false, root);
  self.cube("ammunition box lid", 0.27, 0.29, 0.16, 0.32, 0.035, 0.43, "#62694f", false, root);
  self.cube("box handle", 0.27, 0.32, 0.16, 0.125, 0.035, 0.04, steel, false, root);
  if (!mg08 && !hotchkiss) {
    // The condenser can the steam hose runs down to.
    const can = self.joint("condenser can", root, -0.36, 0.17, -0.25);
    can.addComponent("render", { type: "cylinder", material: self.material("#59614c"), castShadows: true, receiveShadows: true });
    can.setLocalScale(0.18, 0.32, 0.18);
    beam("condenser hose", new pc.Vec3(-0.34, 0.33, -0.27), new pc.Vec3(-0.08, 0.86, -0.55), 0.03, root, "#2a2a24");
  }
  return { root, yaw, barrel, slide, glow, name, mounted };
}

// The barrel runs back a long way on its recoil and is eased home by the
// recuperator; the carriage jumps and settles. Knocked out, it lies over.
export function drawFieldGun(self: Renderer, gun: Emplacement, mesh: EmplacementMesh, tick: number) {
  const age = (tick - gun.lastShotAt) / 30;
  const run = age < 0 ? 0 : age < 0.05 ? age / 0.05 : Math.max(0, 1 - (age - 0.05) / 0.55) ** 2;
  const jump = age >= 0 ? Math.exp(-9 * age) * Math.sin(Math.min(Math.PI, age * 14)) : 0;
  const down = gun.field?.downUntil !== undefined;
  self.setFieldGunView(mesh, gun.operator === self.localPlayerId && !self.filmCamera);
  mesh.root.setPosition(gun.at.x, gun.at.y + (down ? -0.18 : 0), gun.at.z);
  mesh.root.setEulerAngles(down ? -7 : jump * -1.6, -gun.baseYaw * pc.math.RAD_TO_DEG, down ? 16 : 0);
  mesh.yaw.setLocalEulerAngles(0, (gun.baseYaw - gun.yaw) * pc.math.RAD_TO_DEG, 0);
  // Sit the wheels and the spade on the ground under them.
  const fx = Math.sin(gun.yaw),
    fz = -Math.cos(gun.yaw),
    rx = Math.cos(gun.yaw),
    rz = Math.sin(gun.yaw);
  const half = (mesh.track ?? 1.55) / 2,
    trail = mesh.trail ?? 3;
  const left = groundHeight(gun.at.x - rx * half, gun.at.z - rz * half, self.map),
    right = groundHeight(gun.at.x + rx * half, gun.at.z + rz * half, self.map);
  const spade = groundHeight(gun.at.x - fx * trail, gun.at.z - fz * trail, self.map);
  const lift = (left + right) / 2 - gun.at.y;
  const pitch = -Math.asin(Math.max(-0.5, Math.min(0.5, (spade - gun.at.y - lift) / trail))),
    roll = Math.atan2(right - left, half * 2);
  mesh.tilt?.setLocalPosition(0, lift, 0);
  mesh.tilt?.setLocalEulerAngles(pitch * pc.math.RAD_TO_DEG, 0, roll * pc.math.RAD_TO_DEG);
  mesh.barrel.setLocalEulerAngles(((down ? -0.12 : gun.pitch) - pitch) * pc.math.RAD_TO_DEG, 0, 0);
  mesh.slide.setLocalPosition(0, 0, run * 0.42);
  if (mesh.loading) loadFieldGun(gun, mesh.loading, tick);
}

function loadFieldGun(gun: Emplacement, parts: NonNullable<EmplacementMesh["loading"]>, tick: number) {
  const { door, round, shell, shellScale, mouth } = parts;
  if (!gun.reloadAt && !parts.working) return;
  parts.working = !!gun.reloadAt;
  const ticks = fieldGunReloadTicks(gun.field!.model, !!gun.field!.assisted);
  const { open, round: pose, shown, spent } = fieldGunLoading(parts.working ? Math.max(0, 1 - (gun.reloadAt - tick) / ticks) : 1);
  door.setLocalEulerAngles(0, -125 * open, 0);
  round.setLocalScale(parts.working && shown ? pc.Vec3.ONE : pc.Vec3.ZERO);
  round.setLocalPosition(pose.at[0], pose.at[1], pose.at[2] + mouth);
  round.setLocalEulerAngles(...pose.turn);
  shell.setLocalScale(spent ? pc.Vec3.ZERO : shellScale);
}

export function drawEmplacements(self: Renderer, g: RenderScene, alpha = 1) {
  for (const [id, mesh] of self.emplacementMeshes) {
    const gun = g.emplacements.get(id);
    if (!gun || gun.weaponId !== mesh.name) {
      mesh.root.destroy();
      self.emplacementMeshes.delete(id);
      self.weaponFx?.forget(`gun-${id}`);
    }
  }
  const tick = self.drawTick(g, alpha);
  for (const gun of g.emplacements.values()) {
    let mesh = self.emplacementMeshes.get(gun.owner);
    if (!mesh) {
      mesh = self.buildEmplacement(gun.weaponId);
      self.emplacementMeshes.set(gun.owner, mesh);
    }
    if (gun.field) {
      self.drawFieldGun(gun, mesh, tick);
      continue;
    }
    // The gun slams back on each round and the whole mount shudders.
    const age = (tick - gun.lastShotAt) / 30,
      kick = age >= 0 ? Math.exp(-22 * age) : 0;
    const shake = kick * recoilBuzz(gun.lastShotAt, gun.owner);
    mesh.root.setPosition(gun.at.x, gun.at.y, gun.at.z);
    mesh.root.setEulerAngles(shake * 0.35, -gun.baseYaw * pc.math.RAD_TO_DEG, shake * 0.3);
    const setup = Math.max(0, (gun.readyAt - g.tick) / emplacementRules.setupTicks);
    mesh.root.setLocalScale(1, 1 - 0.25 * setup, 1);
    mesh.yaw.setLocalEulerAngles(0, (gun.baseYaw - gun.yaw) * pc.math.RAD_TO_DEG, 0);
    if (gun.mortar) {
      // Tilted forward from upright to the range table's elevation; each bomb jolts the tube down.
      mesh.barrel.setLocalEulerAngles(-(90 - tubeElevation(gun.mortar.range) * pc.math.RAD_TO_DEG), 0, 0);
      mesh.slide.setLocalPosition(0, -kick * 0.05, 0);
      continue;
    }
    mesh.barrel.setLocalEulerAngles(gun.pitch * pc.math.RAD_TO_DEG, 0, 0);
    mesh.slide.setLocalPosition(0, kick * 0.004, kick * recoilFeel.emplaced.push);
    mesh.slide.setLocalEulerAngles(shake * 0.9, 0, 0);
    if (mesh.mounted) poseMounted(mesh.mounted, gun.reloadAt ? gunReloadProgress(gun, tick) : undefined);
    self.showHeat(mesh.glow, gun.barrel.heat, tick);
    if (gun.barrel.heat > 0.18) {
      const view = emplacementView(gun);
      self.fx().heat(
        {
          key: `gun-${gun.owner}`,
          at: view.muzzle,
          dir: viewDirection(gun.yaw, gun.pitch),
          length: 0.75,
          heat: gun.barrel.heat,
          overheated: gun.barrel.overheated,
          water: self.waterCooled(gun.weaponId, true),
          near: gun.operator === 0,
        },
        self.frameDt,
      );
    }
  }

  self.drawMortarBombs(g, alpha);
  self.drawMortarRing(g);
  const preview = self.machineGunPreview;
  if (!preview) {
    if (self.gunGhost) self.gunGhost.root.enabled = false;
    return;
  }
  const ghostName = preview.mortar ? "Mortar preview" : "Placement preview";
  if (self.gunGhost && self.gunGhost.name !== ghostName) {
    self.gunGhost.root.destroy();
    self.gunGhost = undefined;
  }
  if (!self.gunGhost) {
    self.gunGhost = self.buildEmplacement(ghostName);
    const root = self.gunGhost.root;
    self.cube("operator position", 0, 0.045, emplacementRules.operatorOffset, 0.62, 0.032, 0.6, "#ffffff", false, root);
    for (const edge of [-1, 1]) {
      const guide = self.joint("traverse limit", root);
      guide.setLocalEulerAngles(0, edge * emplacementRules.traverse * pc.math.RAD_TO_DEG, 0);
      self.cube("traverse guide", 0, 0.045, -1.28, 0.042, 0.025, 1.2, "#ffffff", false, guide);
    }
    self.gunGhostValid = undefined;
  }
  const ghost = self.gunGhost.root;
  ghost.enabled = true;
  ghost.setPosition(preview.at.x, preview.at.y, preview.at.z);
  ghost.setEulerAngles(0, -preview.baseYaw * pc.math.RAD_TO_DEG, 0);
  if (self.gunGhostValid === preview.valid) return;
  self.gunGhostValid = preview.valid;
  let material = self.previewMaterials.get(preview.valid);
  if (!material) {
    material = new pc.StandardMaterial();
    material.emissive = color(preview.valid ? "#579c8e" : "#bc6152");
    material.opacity = 0.52;
    material.blendType = pc.BLEND_NORMAL;
    material.depthWrite = false;
    material.useLighting = false;
    material.update();
    self.previewMaterials.set(preview.valid, material);
  }
  for (const render of ghost.findComponents("render") as pc.RenderComponent[]) {
    render.material = material;
    render.castShadows = false;
  }
}

export function drawMortarBombs(self: Renderer, g: RenderScene, alpha: number) {
  const bombs = g.mortars?.bombs ?? [];
  const active = new Set(bombs.map((b) => b.id));
  for (const [id, entity] of self.mortarBombs)
    if (!active.has(id)) {
      entity.destroy();
      self.mortarBombs.delete(id);
    }
  for (const bomb of bombs) {
    let entity = self.mortarBombs.get(bomb.id);
    if (!entity) {
      entity = self.joint("mortar bomb", self.app.root);
      const body = self.joint("mortar bomb body", entity);
      body.addComponent("render", { type: "cylinder", material: self.material("#5b5f48") });
      body.setLocalScale(0.09, 0.26, 0.09);
      self.cube("mortar bomb fins", 0, -0.16, 0, 0.13, 0.08, 0.02, "#3c4033", false, entity);
      self.cube("mortar bomb fins", 0, -0.16, 0, 0.02, 0.08, 0.13, "#3c4033", false, entity);
      self.mortarBombs.set(bomb.id, entity);
    }
    const back = (1 - alpha) / 30;
    entity.setPosition(bomb.x - bomb.vx * back, bomb.y - bomb.vy * back, bomb.z - bomb.vz * back);
    // Nose along the flight path.
    const speed = Math.hypot(bomb.vx, bomb.vy, bomb.vz) || 1;
    entity.lookAt(bomb.x + bomb.vx / speed, bomb.y + bomb.vy / speed, bomb.z + bomb.vz / speed);
    entity.rotateLocal(-90, 0, 0);
    // Smoke strung out along the lob, which shows where it came from.
    const at = entity.getPosition(),
      tail = { x: at.x - (bomb.vx / speed) * 0.2, y: at.y - (bomb.vy / speed) * 0.2, z: at.z - (bomb.vz / speed) * 0.2 };
    const { core } = self.battle();
    core.wakes.trail(wakeId.mortar(bomb.id), tail, firedTrail);
    if (self.map.night) core.fuseSpark(tail, bomb.id * 31 + g.tick * 7 + alpha);
  }
}

export function ringMaterial(self: Renderer, refused: boolean) {
  let material = self.ringMaterials.get(refused);
  if (!material) {
    material = new pc.StandardMaterial();
    material.emissive = color(refused ? "#ff4a3a" : "#6ff2ff");
    material.diffuse = color("#000000");
    material.useLighting = false;
    material.opacity = 0.9;
    material.blendType = pc.BLEND_NORMAL;
    material.depthTest = false;
    material.depthWrite = false;
    material.update();
    self.ringMaterials.set(refused, material);
  }
  return material;
}

export function drawMortarRing(self: Renderer, g: RenderScene) {
  const p = g.localPlayer,
    gun = g.drawRules.mountedGun(p);
  if (!gun?.mortar || p.hp <= 0) {
    if (self.mortarRing) self.mortarRing.root.enabled = false;
    return;
  }
  if (!self.mortarRing) {
    const root = self.joint("mortar aim ring", self.app.root);
    const marks = Array.from({ length: 28 }, () => self.cube("mortar ring mark", 0, 0, 0, 0.16, 0.05, 1, "#f2d48a", false, root));
    // A ground cross and a thin post over the aim point, readable from a trench at 80 m.
    const cross = [0, 1, 2].map((i) =>
      self.cube(
        "mortar aim cross",
        0,
        0,
        0,
        i === 1 ? 0.12 : i ? 0.07 : 1.2,
        i === 2 ? 2.4 : 0.05,
        i === 1 ? 1.2 : i ? 0.07 : 0.12,
        "#f2d48a",
        false,
        root,
      ),
    );
    for (const part of [...marks, ...cross]) part.render!.castShadows = false;
    self.mortarRing = { root, marks, cross };
  }
  const ring = self.mortarRing;
  ring.root.enabled = true;
  const aim = g.drawRules.mortarAim(gun),
    radius = mortarSpread(gun),
    refused = g.drawRules.mortarTargetBlocked(aim);
  if (ring.refused !== refused) {
    ring.refused = refused;
    const material = self.ringMaterial(refused);
    for (const part of [...ring.marks, ...ring.cross]) part.render!.material = material;
  }
  // Each mark rides the ground (or parapet) where it falls, so the ring
  // drapes over trench lips. It shows through cover: a mortarman lays the
  // tube from the bottom of a trench.
  const top = (x: number, z: number) => {
    const floor = groundHeight(x, z, g.map);
    return floor + 40 * (1 - self.ray({ x, y: floor + 40, z }, { x, y: floor - 0.02, z })) + 0.07;
  };
  // Stakes grow with range so they read the same size near and far.
  const n = ring.marks.length,
    chord = (2 * Math.PI * radius) / n,
    k = gun.mortar.range / 25;
  ring.marks.forEach((mark, i) => {
    const a = (i / n) * Math.PI * 2,
      x = aim.x + Math.cos(a) * radius,
      z = aim.z + Math.sin(a) * radius;
    // Short stakes rather than a flat line: seen nearly edge-on from the
    // tube, their spread across the view shows the ring's width.
    mark.setPosition(x, top(x, z) + 0.25 * k, z);
    mark.setEulerAngles(0, -a * pc.math.RAD_TO_DEG, 0);
    mark.setLocalScale(0.07 * k, 0.5 * k, chord * 0.45);
  });
  const centre = top(aim.x, aim.z);
  ring.cross.forEach((part, i) => {
    part.setPosition(aim.x, centre + (i === 2 ? 1.2 * k : 0), aim.z);
    if (i === 2) part.setLocalScale(0.05 * k, 2.4 * k, 0.05 * k);
    part.setEulerAngles(0, -gun.yaw * pc.math.RAD_TO_DEG, 0);
  });
}

// Merge a weapon's parts under `source` into one mesh per material, in the
// weapon's own frame. Transforms are chained from `source` down, so a hidden
// (zero-scaled) soldier still bakes correctly.
export function bakeWeapon(self: Renderer, source: pc.Entity, skip: Set<pc.GraphNode>) {
  const groups = new Map<pc.Material, { positions: number[]; normals: number[]; uvs: number[]; colors: number[]; indices: number[] }>();
  const v = new pc.Vec3();
  const visit = (node: pc.GraphNode, parent: pc.Mat4) => {
    if (skip.has(node)) return;
    const entity = node as pc.Entity;
    if (entity.enabled === false || entity.tags?.has("wound-patch")) return;
    const local = node === source ? new pc.Mat4() : new pc.Mat4().mul2(parent, node.getLocalTransform());
    const scale = node.getLocalScale();
    if (node !== source && (scale.x === 0 || scale.y === 0 || scale.z === 0)) return;
    const normalMatrix = local.clone().invert().transpose();
    for (const instance of entity.render?.enabled !== false ? (entity.render?.meshInstances ?? []) : []) {
      if (!instance.mesh || !instance.material) continue;
      let group = groups.get(instance.material);
      if (!group) groups.set(instance.material, (group = { positions: [], normals: [], uvs: [], colors: [], indices: [] }));
      const points: number[] = [],
        ns: number[] = [],
        is: number[] = [],
        uv: number[] = [];
      instance.mesh.getPositions(points);
      instance.mesh.getNormals(ns);
      instance.mesh.getIndices(is);
      instance.mesh.getUvs(0, uv);
      const tint: number[] = [],
        tinted = !!(instance.material as pc.StandardMaterial).diffuseVertexColor;
      if (tinted) instance.mesh.getColors(tint);
      const base = group.positions.length / 3;
      for (let i = 0; i < points.length; i += 3) {
        local.transformPoint(v.set(points[i], points[i + 1], points[i + 2]), v);
        group.positions.push(v.x, v.y, v.z);
        normalMatrix.transformVector(v.set(ns[i] ?? 0, ns[i + 1] ?? 1, ns[i + 2] ?? 0), v).normalize();
        group.normals.push(v.x, v.y, v.z);
        group.uvs.push(uv[(i / 3) * 2] ?? 0.5, uv[(i / 3) * 2 + 1] ?? 0.5);
        if (tinted) for (let c = 0; c < 4; c++) group.colors.push(tint[(i / 3) * 4 + c] ?? 1);
      }
      for (const index of is) group.indices.push(index + base);
    }
    for (const child of node.children) visit(child, local);
  };
  visit(source, new pc.Mat4());
  const out: { mesh: pc.Mesh; material: pc.Material }[] = [];
  for (const [material, d] of groups) {
    if (!d.indices.length) continue;
    const mesh = new pc.Mesh(self.app.graphicsDevice);
    mesh.setPositions(d.positions);
    mesh.setNormals(d.normals);
    mesh.setUvs(0, d.uvs);
    if (d.colors.length) mesh.setColors(d.colors);
    mesh.setIndices(d.indices);
    mesh.setVertexStream(
      pc.SEMANTIC_TANGENT,
      pc.calculateTangents(d.positions, d.normals, d.uvs, d.indices).map((x) => (Number.isFinite(x) ? x : 0)),
      4,
    );
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    mesh.incRefCount();
    out.push({ mesh, material });
  }
  return out;
}

// A crewed gun is built of some 45 small parts, each its own draw in the view
// and in every shadow cascade: 125 to 390 draws a frame on Verdun and Spring
// Offensive (M3 profiles, 2026-12-22). Only its joints move, so the parts that
// ride on one joint become one mesh per material there, with the flat colours
// folded into vertex colours (src/engine/render/tint-folding.ts).
export function mergeGunParts(self: Renderer, gun: EmplacementMesh) {
  if (!self.app.graphicsDevice) return gun;
  const moving = [gun.mounted?.feed, gun.mounted?.cover?.hinge, gun.mounted?.crank?.joint].filter((e) => !!e),
    joints = [gun.root, gun.yaw, gun.barrel, gun.slide, ...moving],
    apart = new Set<pc.GraphNode>(gun.glow ? [...joints, gun.glow] : joints);
  for (const [i, joint] of joints.entries()) {
    const parts = joint.children.filter((c) => !apart.has(c)) as pc.Entity[];
    if (!parts.length) continue;
    const key = `gun|${gun.name}|${i}`;
    let template = self.weaponTemplates.get(key);
    if (!template) {
      self.tintFolding?.fold(parts.flatMap((p) => (p.findComponents("render") as pc.RenderComponent[]).flatMap((r) => r.meshInstances)));
      const skip = new Set(apart);
      skip.delete(joint);
      template = self.bakeWeapon(joint, skip);
      self.weaponTemplates.set(key, template);
    }
    for (const part of parts) part.destroy();
    const merged = new pc.Entity(`${joint.name} parts`);
    merged.addComponent("render", {
      meshInstances: template.map((t) => new pc.MeshInstance(t.mesh, t.material, merged)),
      castShadows: true,
      receiveShadows: true,
    });
    joint.addChild(merged);
  }
  return gun;
}

// The template for a dropped weapon: from the carrier's own model while it
// still holds that weapon, else built from the weapon's design.
export type WeaponCarried = { owner: number; weapon: Pick<DroppedWeapon["weapon"], "kind" | "id"> };
const weaponKey = (drop: WeaponCarried) => `${drop.weapon.kind}|${drop.weapon.id}`;
export function weaponTemplate(self: Renderer, drop: WeaponCarried) {
  const key = weaponKey(drop);
  const cached = self.weaponTemplates.get(key);
  if (cached) return cached;
  let template: { mesh: pc.Mesh; material: pc.Material }[] = [];
  const rig = self.soldiers[drop.owner];
  if (rig && self.actorKits.get(drop.owner)?.endsWith(`-${drop.weapon.kind}-${drop.weapon.id}`)) {
    const skip = new Set<pc.GraphNode>([rig.supportHand, rig.reloadMagazine, rig.heldGrenade].filter(Boolean) as pc.GraphNode[]);
    // Bake it whole: shown, and with its magazine in even if mid-reload.
    const shown = rifleShown(rig),
      magazine = rig.magazine.getLocalScale().clone();
    showRifle(rig, true);
    rig.magazine.setLocalScale(rig.magazineScale);
    template = self.bakeWeapon(rig.rifle, skip);
    showRifle(rig, shown);
    rig.magazine.setLocalScale(magazine);
  }
  if (!template.length) {
    const design = weaponDesign({ weapon: drop.weapon.kind, weaponId: drop.weapon.id });
    const temp = self.joint("weapon bake", self.app.root),
      group = self.batchGroup;
    self.batchGroup = -1;
    try {
      if (design)
        for (const spec of [...design.parts, design.magazine]) {
          const piece = self.riflePart(spec.name, ...spec.at, ...spec.size, spec.tint, temp, spec.shape);
          if (spec.rotation) piece.setLocalEulerAngles(...spec.rotation);
        }
      else {
        self.cube("rifle", 0, 0, 0, 0.07, 0.1, 0.9, "#4b3a2a", false, temp);
        self.cube("barrel", 0, 0.03, -0.55, 0.04, 0.04, 0.4, "#2c3331", false, temp);
      }
      template = self.bakeWeapon(temp, new Set());
    } finally {
      temp.destroy();
      self.batchGroup = group;
    }
  }
  // Only cache what can be drawn again: a template from the carrier counts.
  if (template.length) self.weaponTemplates.set(key, template);
  return template;
}

// One shape for the shadow of every dropped weapon of a kind: a rifle is five or
// so materials, and some 60 shadow draws a frame on Verdun were these (M3
// profiles, 2026-12-22).
export function droppedShape(self: Renderer, drop: WeaponCarried, template = self.weaponTemplate(drop)) {
  const key = weaponKey(drop);
  if (!self.droppedShapes.has(key)) self.droppedShapes.set(key, castingShape(self.app.graphicsDevice, template));
  return self.droppedShapes.get(key);
}

export function drawDroppedWeapons(self: Renderer, g: RenderScene, alpha: number) {
  const list = g.weaponDrops?.list ?? [];
  if (!list.length && !self.droppedWeapons.size) return;
  const live = new Set<number>();
  const eye = self.camera.getPosition();
  const m = new pc.Mat4(),
    q = new pc.Quat();
  const points = [
    { x: 0, y: 0, z: 0 },
    { x: 0, y: 0, z: 0 },
    { x: 0, y: 0, z: 0 },
  ] as DropPoints;
  for (const drop of list) {
    live.add(drop.id);
    let entity = self.droppedWeapons.get(drop.id);
    if (!entity) {
      const template = self.weaponTemplate(drop);
      if (!template.length) continue;
      entity = new pc.Entity(`dropped ${drop.weapon.id}`);
      entity.addComponent("render", {
        meshInstances: template.map((t) => new pc.MeshInstance(t.mesh, t.material, entity)),
        castShadows: true,
        receiveShadows: true,
      });
      // A rifle on the ground throws a shadow a few centimetres wide: the far
      // cascade (texels ~15 cm) drew each one again for nothing (src/detail-budget.ts).
      for (const mi of entity.render!.meshInstances) mi.shadowCascadeMask = nearCascades;
      self.app.root.addChild(entity);
      const shape = droppedShape(self, drop, template);
      if (shape) self.droppedCasters.set(entity, castAs(self.app, entity, shape, self.material("#ffffff"), nearCascades));
      self.droppedWeapons.set(drop.id, entity);
    }
    const c = drop.points[0];
    const near = Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z) < 90;
    entity.enabled = near;
    self.droppedCasters.get(entity)?.(near);
    if (!near) continue;
    const t = drop.resting ? 1 : alpha;
    for (let i = 0; i < 3; i++) {
      const a = drop.previous[i],
        b = drop.points[i];
      points[i].x = a.x + (b.x - a.x) * t;
      points[i].y = a.y + (b.y - a.y) * t;
      points[i].z = a.z + (b.z - a.z) * t;
    }
    const f = dropFrame(points, drop.local),
      d = m.data;
    d[0] = f.x.x;
    d[1] = f.x.y;
    d[2] = f.x.z;
    d[3] = 0;
    d[4] = f.y.x;
    d[5] = f.y.y;
    d[6] = f.y.z;
    d[7] = 0;
    d[8] = f.z.x;
    d[9] = f.z.y;
    d[10] = f.z.z;
    d[11] = 0;
    d[12] = f.origin.x;
    d[13] = f.origin.y;
    d[14] = f.origin.z;
    d[15] = 1;
    entity.setPosition(f.origin.x, f.origin.y, f.origin.z);
    entity.setRotation(q.setFromMat4(m));
  }
  for (const [id, entity] of self.droppedWeapons)
    if (!live.has(id)) {
      entity.destroy();
      self.droppedWeapons.delete(id);
    }
}
