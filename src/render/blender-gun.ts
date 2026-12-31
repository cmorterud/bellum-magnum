// The guns made in Blender (art/), in the player's own hands in place of the
// ones put together from the shapes in src/rifle-geometry.ts, which stay for
// when a model can't be had. Only what the player holds changes. The gun on
// the soldier, the sights' line and every rule stay as they are.
import * as pc from "playcanvas";
import type { FactionId } from "../loadouts";
import { askForModel, blenderShown, modelHere } from "../model-files";
import type { GlbPart } from "../glb-read";
import type { Renderer } from "../rendering";
import { type BlenderGun, blenderGun, gunFiles } from "./blender-guns";
import { type GunSurface, joined, metalPeak, shifted, surfaceOf } from "./blender-join";
import type { FirstPersonRig, SoldierRig } from "./shared";

export type { OwnGun } from "./blender-guns";

/** The gun for this weapon once it has come. Until then the player holds the usual one. */
function gunFor(self: Renderer, weapon: string | undefined, again: () => void) {
  const gun = blenderGun(weapon);
  if (!gun || !self.app.graphicsDevice) return undefined;
  const files = gunFiles(weapon);
  if (files.every(modelHere)) return { gun, parts: modelHere(gun.file)!, fitted: gun.fitted?.[weapon!] };
  void Promise.all(files.map(askForModel)).then((came) => came.every(Boolean) && again());
  return undefined;
}

const edgeRoom = 1.45;
/** The game's own weapon surface, with the shade and wear Blender painted on the vertices. */
function paintedMaterial(self: Renderer, tint: GunSurface) {
  const key = `blender-${tint}`;
  let m = self.materials.get(key) as pc.StandardMaterial | undefined;
  if (!m) {
    const plain = (self.materials.get(`rifle-material-${tint}`) ?? self.weaponMaterial(tint, "#2c2f33")) as pc.StandardMaterial;
    m = plain.clone();
    m.diffuseVertexColor = true;
    // The paint's plain level is 1 / 1.45, so that edges can go brighter (art/finish.py).
    // A material's colour is raised to 2.2 on its way to the shader, a corner's is not.
    const [r, g, b] = tint === "steel" ? metalPeak.map((v) => v ** (1 / 2.2)) : [1, 1, 1];
    m.diffuse = new pc.Color(plain.diffuse.r * edgeRoom * r, plain.diffuse.g * edgeRoom * g, plain.diffuse.b * edgeRoom * b);
    if (tint === "steel") {
      // Blued steel is dark, and lives by what it mirrors: a sharp light along every edge.
      m.specular = new pc.Color(0.3, 0.31, 0.33);
      m.gloss = 0.8;
    } else {
      m.gloss = 0.78;
      m.bumpiness = 0.7;
      m.specular = new pc.Color(0.24, 0.21, 0.18);
    }
    m.update();
    self.materials.set(key, m);
  }
  return m;
}

/** The parts of one group as they hang under a joint that lies at `at` in the gun's frame (or lies in it as the matrix says). */
function hang(self: Renderer, key: string, group: string, all: readonly GlbPart[], parent: pc.Entity, at?: pc.Mat4) {
  const parts = all.filter((part) => part.group === group),
    surfaces = [...new Set(parts.map((part) => surfaceOf(part.material)))];
  if (!parts.length) return false;
  const back = at?.clone().invert(),
    across = at?.clone().transpose();
  const instances = surfaces.map((surface) => {
    const mesh = self.modelMesh(`${key}:${group}:${surface}`, () => {
      const piece = joined(parts.filter((part) => surfaceOf(part.material) === surface));
      if (!back || !across) return piece;
      const { positions, normals } = piece,
        v = new pc.Vec3();
      for (let i = 0; i < positions.length; i += 3) {
        back.transformPoint(v.set(positions[i], positions[i + 1], positions[i + 2]), v);
        positions[i] = v.x;
        positions[i + 1] = v.y;
        positions[i + 2] = v.z;
        across.transformVector(v.set(normals[i], normals[i + 1], normals[i + 2]), v).normalize();
        normals[i] = v.x;
        normals[i + 1] = v.y;
        normals[i + 2] = v.z;
      }
      return piece;
    });
    return new pc.MeshInstance(mesh, paintedMaterial(self, surface));
  });
  if (parent.render) parent.render.meshInstances = instances;
  else parent.addComponent("render", { meshInstances: instances });
  parent.render!.castShadows = false;
  parent.render!.batchGroupId = -1;
  return true;
}
const clear = (joint: pc.Entity) => {
  for (const child of [...joint.children] as pc.Entity[]) child.destroy();
};

/** Six rounds in a revolver's loader, a pistol's clip, a loose round: what goes in along the gun. */
function hangLoader(self: Renderer, gun: BlenderGun, parts: GlbPart[], root: pc.Entity) {
  clear(root);
  for (const [group, name] of [
    ["loader", "loader"],
    ["rounds", "clip rounds"],
  ]) {
    const e = new pc.Entity(name);
    if (hang(self, gun.file, group, parts, e)) root.addChild(e);
    else e.destroy();
  }
}

/** The clip a hand brings, or the one standing in the guides: the same names and frame as the one made in code. */
function hangClip(self: Renderer, gun: BlenderGun, parts: GlbPart[], root: pc.Entity) {
  if (!parts.some((p) => p.group === "rounds")) return;
  clear(root);
  for (const [group, name] of [
    ["clip", "clip bridge"],
    ["rounds", "brass cartridge"],
  ]) {
    const e = new pc.Entity(name);
    root.addChild(e);
    hang(self, gun.file, group, parts, e);
  }
}

/** Puts the Blender gun in the view rig's place. Returns what the hands need to know, or undefined to leave the rig as it is. */
export function fitBlenderGun(
  self: Renderer,
  {
    root,
    rifle,
    keep,
    source,
    faction,
  }: { root: pc.Entity; rifle: pc.Entity; keep: Set<pc.GraphNode>; source: SoldierRig; faction?: FactionId },
): BlenderGun | undefined {
  if (!blenderShown("held")) return undefined;
  const found = gunFor(self, self.activeGame?.localPlayer?.weaponId, () => {
    // It came after the rig was made.
    if (self.firstPersonRig?.root === root) self.createFirstPersonRig(faction);
  });
  if (!found) return undefined;
  const { gun, parts, fitted } = found;
  const bolt = rifle.findByName("bolt") as pc.Entity,
    magazine = rifle.findByName("weapon magazine") as pc.Entity,
    origin = source.design?.actionOrigin ?? [0.05, 0.045, 0.13];
  for (const child of [...rifle.children] as pc.Entity[]) {
    if (!keep.has(child) && child.render) child.destroy();
  }
  for (const child of [...bolt.children] as pc.Entity[]) if (child !== magazine) child.destroy();
  clear(magazine);
  // The design places the magazine and turns it: the hand and the reload move it from there.
  const joint = new pc.Mat4().setTranslate(...origin),
    seat = magazine.getLocalTransform().clone();
  if (magazine.parent === bolt) seat.mul2(joint, seat);
  if (!hang(self, gun.file, "magazine", parts, magazine, seat)) magazine.render!.enabled = false;
  hang(self, gun.file, "bolt", parts, bolt, joint);
  if (gun.toggle) {
    // The Luger's knee: the front link hangs on the rear one, the breech block on the front one.
    const { knee, pin } = gun.toggle,
      link = new pc.Entity("Luger toggle front link"),
      block = new pc.Entity("breech block");
    link.setLocalPosition(knee[0] - origin[0], knee[1] - origin[1], knee[2] - origin[2]);
    block.setLocalPosition(pin[0] - knee[0], pin[1] - knee[1], pin[2] - knee[2]);
    hang(self, gun.file, "link", parts, link, new pc.Mat4().setTranslate(...knee));
    hang(self, gun.file, "block", parts, block, new pc.Mat4().setTranslate(...pin));
    link.addChild(block);
    bolt.addChild(link);
  }
  const lid = rifle.findByName("feed cover") as pc.Entity | null;
  if (lid) {
    clear(lid);
    const cover = new pc.Entity("blender cover");
    hang(self, gun.file, "cover", parts, cover, lid.getLocalTransform().clone());
    lid.addChild(cover);
  }
  // What is fixed to the gun is drawn with it: a telescope, the bayonet.
  const more = (file: string | undefined, y = 0, z = 0) => ((file && modelHere(file)) || []).map((part) => shifted(part, y, z));
  const body = new pc.Entity("blender body"),
    whole = [...parts, ...more(fitted), ...more(gun.bayonet, gun.bore, gun.muzzle ?? source.design?.muzzle ?? -0.7)];
  hang(self, `${gun.file}+${fitted}`, "body", whole, body);
  rifle.addChild(body);
  for (const name of ["stripper clip", "seated clip"]) {
    const clip = root.findByName(name) as pc.Entity | null;
    if (clip) hangClip(self, gun, parts, clip);
  }
  const loader = rifle.findByName("view loader") as pc.Entity | null;
  if (loader) hangLoader(self, gun, parts, loader);
  const hand = rifle.findByName("left hand grip") as pc.Entity;
  if (gun.grip) hand.translateLocal(gun.grip.x, gun.grip.y, gun.grip.z);
  return gun;
}

const spin = new pc.Vec3();
/** The game turns a bolt about its handle's root. This one turns about its own middle, inside the receiver (and a revolver about its own hinge). */
export function turnOnAxis(rig: Pick<FirstPersonRig, "bolt" | "own">, origin: readonly [number, number, number]) {
  const axis = rig.own?.axis;
  if (!axis) return;
  if (rig.own?.toggle) {
    rig.bolt.setLocalPosition(...origin);
    // The front link leans the other way, and the block stays level.
    rig.bolt.findByName("breech block")?.setLocalRotation(rig.bolt.getLocalRotation());
  }
  const ax = axis.x - origin[0],
    ay = axis.y - origin[1],
    az = axis.z - origin[2];
  rig.bolt.getLocalRotation().transformVector(spin.set(ax, ay, az), spin);
  const at = rig.bolt.getLocalPosition();
  rig.bolt.setLocalPosition(at.x + ax - spin.x, at.y + ay - spin.y, at.z + az - spin.z);
}

/** One piece of a held model under a joint of its own, if the file has come. */
export function hangPiece(self: Renderer, file: string, group: string, parent: pc.Entity): pc.Entity | undefined {
  const parts = blenderShown("held") && self.app.graphicsDevice ? modelHere(file) : undefined;
  if (!parts) return undefined;
  const e = new pc.Entity(`blender ${group}`);
  if (!hang(self, file, group, parts, e)) return undefined;
  parent.addChild(e);
  return e;
}

/** The club or the knife in the player's own fist, in the place of the shapes made in code. */
export function fitBlenderMelee(self: Renderer, joint: pc.Entity, group: "club" | "knife") {
  if (!blenderShown("held") || !self.app.graphicsDevice) return;
  const put = (parts: GlbPart[]) => {
    clear(joint);
    const e = new pc.Entity(`blender ${group}`);
    hang(self, "melee", group, parts, e);
    joint.addChild(e);
  };
  const here = modelHere("melee");
  if (here) return put(here);
  // The hands may have been made again meanwhile, and this joint with them.
  void askForModel("melee").then((parts) => parts && joint.parent && put(parts));
}
