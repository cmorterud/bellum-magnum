// Field guns made in Blender (art/field_gun.py, src/render/vehicle-models.ts).
// Carriage, cradle and barrel sit on the same joints as those made in code
// (src/render/emplacements.ts), whose breech door and round stay.
import * as pc from "playcanvas";
import type { FieldGunModel } from "../field-gun-stats";
import type { GlbPart } from "../glb-read";
import type { Renderer } from "../rendering";
import { undustedMaterial } from "./blender-tank";
import { vehicleMaterial } from "./materials";
import type { EmplacementMesh } from "./shared";
import { vehicleModel } from "./vehicle-models";

/** Hangs the parts on the gun's joints, where they aren't made in code. */
export function hangBlenderFieldGun(self: Renderer, mesh: EmplacementMesh, model: FieldGunModel) {
  const own = self.app.graphicsDevice && vehicleModel(model);
  if (!own) return;
  const hang = (part: GlbPart, on: pc.Entity, material: pc.Material) => {
    const e = new pc.Entity(part.group);
    on.addChild(e);
    e.addComponent("render", {
      meshInstances: [
        new pc.MeshInstance(
          self.modelMesh(`blender-${model}-${part.group}`, () => part, true),
          material,
          e,
        ),
      ],
      castShadows: true,
      receiveShadows: false,
    });
    return e;
  };
  const paint = vehicleMaterial(self);
  for (const [group, on] of [
    ["carriage", mesh.tilt!],
    ["cradle", mesh.barrel],
    ["slide", mesh.slide],
  ] as const)
    hang(own.whole.get(group)!, on, paint);
  mesh.burst = hang(own.wreck, mesh.root, undustedMaterial(paint));
  mesh.burst.enabled = false;
}

/** The burst gun in the whole one's place, lying as the ground does, or back again. False while there is none. */
export function showBurst(mesh: EmplacementMesh, down: boolean) {
  if (!mesh.burst) return false;
  if (mesh.burst.enabled !== down) {
    mesh.burst.enabled = down;
    mesh.yaw.enabled = !down;
  }
  return down;
}
