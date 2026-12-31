// A trial (`?blender`): the British rifle in the player's own hands, modelled
// in Blender (art/smle.py) in place of the one put together from the shapes in
// src/rifle-geometry.ts. Only what the player holds changes. The rifle on the
// soldier, the sights' line and every rule stay as they are.
import * as pc from "playcanvas";
import { readGlb, type GlbPart } from "../glb-read";
import { publicAsset } from "../public-assets";
import type { Renderer } from "../rendering";
import type { V3 } from "../engine/vec";
import type { FactionId } from "../loadouts";
import type { FirstPersonRig, SoldierRig } from "./shared";

export const blenderAsked = () => typeof location !== "undefined" && new URLSearchParams(location.search).has("blender");

/** Where this gun differs from the one the game's designs describe. */
export interface OwnGun {
  /** The line the bolt turns about, and how much higher the bore runs than the old one's. */
  axis: V3;
  knob: [number, number, number];
  trigger: [number, number, number];
  bore: number;
  /** How much higher the left hand holds it. */
  grip: V3;
  /** The bayonet's rise from the old barrel to this one. */
  rise: number;
}
interface Gun extends OwnGun {
  file: string;
  weapons: string[];
}
const guns: Gun[] = [
  {
    file: "models/smle.glb",
    weapons: ["SMLE Mk III"],
    axis: { x: 0, y: 0.066, z: 0.13 },
    knob: [0.058 - 0.036, 0 - 0.045, 0.0105],
    trigger: [0, -0.008, 0.14],
    bore: 0.066,
    grip: { x: 0.004, y: 0.058, z: 0 },
    rise: 0.041,
  },
];
const loaded = new Map<string, GlbPart[]>();
const asked = new Map<string, Promise<void>>();

/** The gun for this weapon once it has come. Until then the player holds the usual one. */
function gunFor(self: Renderer, weapon: string | undefined, again: () => void) {
  const gun = guns.find((g) => weapon && g.weapons.includes(weapon));
  if (!gun || !self.app.graphicsDevice) return undefined;
  const parts = loaded.get(gun.file);
  if (parts) return { gun, parts };
  if (!asked.has(gun.file))
    asked.set(
      gun.file,
      fetch(publicAsset(gun.file))
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(Error(`${gun.file}: ${r.status}`))))
        .then((file) => void loaded.set(gun.file, readGlb(file))),
    );
  asked.get(gun.file)!.then(again, () => {});
  return undefined;
}

const edgeRoom = 1.45;
/** The game's own weapon surface, with the shade and wear Blender painted on the vertices. */
function paintedMaterial(self: Renderer, tint: string) {
  const key = `blender-${tint}`;
  let m = self.materials.get(key) as pc.StandardMaterial | undefined;
  if (!m) {
    const plain = (self.materials.get(`rifle-material-${tint}`) ?? self.weaponMaterial(tint, "#2c2f33")) as pc.StandardMaterial;
    m = plain.clone();
    m.diffuseVertexColor = true;
    // The paint's plain level is 1 / 1.45, so that edges can go brighter (art/finish.py).
    m.diffuse = new pc.Color(plain.diffuse.r * edgeRoom, plain.diffuse.g * edgeRoom, plain.diffuse.b * edgeRoom);
    m.update();
    self.materials.set(key, m);
  }
  return m;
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
): OwnGun | undefined {
  if (!blenderAsked()) return undefined;
  const found = gunFor(self, self.activeGame?.localPlayer?.weaponId, () => {
    // It came after the rig was made.
    if (self.firstPersonRig?.root === root) self.createFirstPersonRig(faction);
  });
  if (!found) return undefined;
  const { gun, parts } = found;
  const bolt = rifle.findByName("bolt") as pc.Entity,
    magazine = rifle.findByName("weapon magazine") as pc.Entity;
  for (const child of [...rifle.children] as pc.Entity[]) {
    if (child.name.startsWith("bayonet ") && child.name !== "bayonet lug") {
      child.translateLocal(0, gun.rise, 0);
      continue;
    }
    if (!keep.has(child) && child.render) child.destroy();
  }
  for (const child of [...bolt.children] as pc.Entity[]) child.destroy();
  const at = { body: [0, 0, 0], bolt: source.design?.actionOrigin ?? [0, 0, 0], magazine: magazine.getLocalPosition().toArray() };
  const size = magazine.getLocalScale().clone();
  for (const part of parts) {
    const group = part.group as keyof typeof at,
      origin = at[group],
      by = group === "magazine" ? [size.x, size.y, size.z] : [1, 1, 1];
    const mesh = self.modelMesh(`${gun.file}:${group}:${part.material}`, () => ({
      ...part,
      positions: part.positions.map((v, i) => (v - origin[i % 3]) / by[i % 3]),
      normals: part.normals.map((v, i) => v * by[i % 3]),
      colors: part.colors,
    }));
    const instance = new pc.MeshInstance(mesh, paintedMaterial(self, part.material));
    if (group === "magazine") {
      magazine.render!.meshInstances = [instance];
      continue;
    }
    const e = new pc.Entity(`blender ${group} ${part.material}`);
    e.addComponent("render", { meshInstances: [instance], castShadows: false });
    (group === "bolt" ? bolt : rifle).addChild(e);
  }
  const hand = rifle.findByName("left hand grip") as pc.Entity;
  hand.translateLocal(gun.grip.x, gun.grip.y, gun.grip.z);
  return gun;
}

const spin = new pc.Vec3();
/** The game turns a bolt about its handle's root. This one turns about its own middle, inside the receiver. */
export function turnOnAxis(rig: Pick<FirstPersonRig, "bolt" | "own">, origin: readonly [number, number, number]) {
  const own = rig.own;
  if (!own) return;
  const ax = own.axis.x - origin[0],
    ay = own.axis.y - origin[1];
  rig.bolt.getLocalRotation().transformVector(spin.set(ax, ay, 0), spin);
  const at = rig.bolt.getLocalPosition();
  rig.bolt.setLocalPosition(at.x + ax - spin.x, at.y + ay - spin.y, at.z);
}
