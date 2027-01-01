// Weapons lying on the ground. Every weapon of a kind is drawn at once: each was
// five or so draws of its own, 61 of the 400 in a Mons picture for the rifles
// alone (M3 profile, 2026-12-28).
//
// Functions here take the Renderer (src/rendering.ts) as `self`, like the rest of src/render/.
import { seatMagazine } from "./reload-body";
import * as pc from "playcanvas";
import { nearCascades } from "../detail-budget";
import { InstancedCasters } from "../engine/render/instanced-casters";
import { InstancedCopies, type Part, ViewTest } from "../engine/render/instanced-copies";
import { castingShape } from "../engine/render/shape-caster";
import type { Renderer } from "../rendering";
import { type DroppedWeapon, type DropPoints, dropFrame } from "../weapon-drops";
import { weaponDesign } from "../weapon-design";
import type { RenderScene } from "./scene";
import { rifleShown, showRifle } from "./shared";

// The template for a dropped weapon: from the carrier's own model while it
// still holds that weapon, else built from the weapon's design.
export type WeaponCarried = { owner: number; weapon: Pick<DroppedWeapon["weapon"], "kind" | "id"> };
const weaponKey = (drop: WeaponCarried) => `${drop.weapon.kind}|${drop.weapon.id}`;
export function weaponTemplate(self: Renderer, drop: WeaponCarried) {
  const key = weaponKey(drop);
  const cached = self.weaponTemplates.get(key);
  if (cached) return cached;
  let template: Part[] = [];
  const rig = self.soldiers[drop.owner];
  if (rig && self.actorKits.get(drop.owner)?.endsWith(`-${drop.weapon.kind}-${drop.weapon.id}`)) {
    const skip = new Set<pc.GraphNode>([rig.supportHand, rig.reloadMagazine, rig.heldGrenade].filter(Boolean) as pc.GraphNode[]);
    // Bake it whole: shown, and with its magazine in even if mid-reload.
    const shown = rifleShown(rig),
      magazine = rig.magazine.getLocalScale().clone();
    showRifle(rig, true);
    seatMagazine(rig);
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

// One shape for the shadow of every dropped weapon of a kind.
export function droppedShape(self: Renderer, drop: WeaponCarried, template = self.weaponTemplate(drop)) {
  const key = weaponKey(drop);
  if (!self.droppedShapes.has(key)) self.droppedShapes.set(key, castingShape(self.app.graphicsDevice, template));
  return self.droppedShapes.get(key);
}

// Metres from the eye that a weapon is drawn to, and that it casts a shadow to:
// a shadow a few centimetres wide, which the far cascade (texels ~15 cm, from
// some 38 m) has no room for (src/detail-budget.ts).
const range = { drawn: 90, casts: 42 };

type Lying = { parts: Part[]; node: pc.GraphNode; casters: pc.MeshInstance[]; reach: number; still: boolean };

export class DroppedWeapons {
  private lying = new Map<number, Lying>();
  private shown: Lying[] = [];
  private warming: Lying[] = [];
  private copies: InstancedCopies;
  private shadows: InstancedCasters;
  private view = new ViewTest();
  constructor(private self: Renderer) {
    this.copies = new InstancedCopies(self.app, "dropped weapons");
    this.shadows = new InstancedCasters(self.app);
    self.app.on("prerender", this.send, this);
  }

  draw(g: RenderScene, alpha: number) {
    const list = g.weaponDrops?.list ?? [];
    this.shown.length = 0;
    if (!list.length && !this.lying.size) return;
    const live = new Set<number>(),
      eye = this.self.camera.getPosition();
    for (const drop of list) {
      live.add(drop.id);
      let lying = this.lying.get(drop.id);
      if (!lying) {
        const made = this.make(drop);
        if (!made) continue;
        this.lying.set(drop.id, (lying = made));
      }
      const c = drop.points[0];
      if (Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z) >= range.drawn) continue;
      // One that has come to rest stays as it was put.
      if (!lying.still || !drop.resting) place(lying.node, drop, drop.resting ? 1 : alpha);
      lying.still = drop.resting;
      this.shown.push(lying);
    }
    for (const id of this.lying.keys()) if (!live.has(id)) this.take(id);
  }

  /** These weapons at `at`, seen or not, so that their shaders are built. Returns what clears them away. */
  warm(weapons: Iterable<WeaponCarried>, at: pc.Vec3) {
    for (const weapon of weapons) {
      const lying = this.make(weapon);
      if (!lying) continue;
      lying.node.setPosition(at);
      this.warming.push(lying);
    }
    return () => this.drop(this.warming.splice(0));
  }

  destroy() {
    this.self.app.off("prerender", this.send, this);
    this.drop([...this.lying.values(), ...this.warming]);
    this.lying.clear();
    this.copies.destroy();
    this.shadows.destroy();
  }

  // Once the frame's camera stands.
  private send() {
    const camera = this.self.camera,
      eye = camera.getPosition(),
      warming = this.self.warming;
    this.copies.start();
    for (const { parts, node, casters, reach } of warming ? [...this.shown, ...this.warming] : this.shown) {
      this.copies.add(parts, node.getWorldTransform().data, reach);
      if (node.getPosition().distance(eye) < range.casts) for (const caster of casters) this.shadows.add(caster);
    }
    this.copies.flush(warming ? undefined : this.view.look(camera.camera!));
    this.shadows.flush();
  }

  private make(drop: WeaponCarried): Lying | undefined {
    const parts = this.self.weaponTemplate(drop);
    if (!parts.length) return undefined;
    const node = new pc.GraphNode(`dropped ${drop.weapon.id}`),
      shape = droppedShape(this.self, drop, parts),
      casters = (shape ? [{ mesh: shape, material: this.self.material("#ffffff") }] : parts).map(({ mesh, material }) => {
        const caster = new pc.MeshInstance(mesh, material, node);
        caster.shadowCascadeMask = nearCascades;
        return caster;
      }),
      reach = Math.max(...parts.map(({ mesh: { aabb } }) => aabb.center.length() + aabb.halfExtents.length()));
    return { parts, node, casters, reach, still: false };
  }

  private take(id: number) {
    this.drop([this.lying.get(id)!]);
    this.lying.delete(id);
  }

  private drop(gone: Lying[]) {
    for (const { casters } of gone) for (const caster of casters) caster.destroy();
    this.shown = this.shown.filter((lying) => !gone.includes(lying));
  }
}

const turn = new pc.Mat4(),
  facing = new pc.Quat(),
  points = [
    { x: 0, y: 0, z: 0 },
    { x: 0, y: 0, z: 0 },
    { x: 0, y: 0, z: 0 },
  ] as DropPoints;

function place(node: pc.GraphNode, drop: DroppedWeapon, t: number) {
  for (let i = 0; i < 3; i++) {
    const a = drop.previous[i],
      b = drop.points[i];
    points[i].x = a.x + (b.x - a.x) * t;
    points[i].y = a.y + (b.y - a.y) * t;
    points[i].z = a.z + (b.z - a.z) * t;
  }
  const { x, y, z, origin } = dropFrame(points, drop.local);
  turn.data.set([x.x, x.y, x.z, 0, y.x, y.y, y.z, 0, z.x, z.y, z.z, 0, origin.x, origin.y, origin.z, 1]);
  node.setPosition(origin.x, origin.y, origin.z);
  node.setRotation(facing.setFromMat4(turn));
}

export function drawDroppedWeapons(self: Renderer, g: RenderScene, alpha: number) {
  if (!self.droppedWeapons && !g.weaponDrops?.list.length) return;
  (self.droppedWeapons ??= new DroppedWeapons(self)).draw(g, alpha);
}
