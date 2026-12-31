// Field guns made in Blender (art/field_gun.py), a trial: only with
// `?blender`. Carriage, cradle and barrel sit on the same joints as those made
// in code (src/render/emplacements.ts), whose breech door and round stay.
import * as pc from "playcanvas";
import type { FieldGunModel } from "../field-gun-stats";
import type { GlbPart } from "../glb-read";
import { askForModel, blenderShown, modelHere } from "../model-files";
import type { Renderer } from "../rendering";
import { undustedMaterial } from "./blender-tank";
import { vehicleMaterial } from "./materials";
import type { EmplacementMesh } from "./shared";

/** Puts the made parts in place of `drawn`, now or once they have come; `dressed` is called then. */
export async function fitBlenderFieldGun(
  self: Renderer,
  mesh: EmplacementMesh,
  model: FieldGunModel,
  drawn: pc.Entity[],
  dressed: () => void,
) {
  if (!blenderShown("vehicles") || !self.app.graphicsDevice) return;
  const fit = () => {
    const whole = modelHere(model),
      burst = modelHere(`${model}_wreck`)?.[0];
    // A gun taken away while its model was coming.
    if (!whole || !burst || !mesh.root.parent) return;
    mesh.together?.apart();
    for (const e of drawn) e.destroy();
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
      hang(whole.find((p) => p.group === group)!, on, paint);
    dressed();
    mesh.burst = hang(burst, mesh.root, undustedMaterial(paint));
    mesh.burst.enabled = false;
  };
  if (!modelHere(model) || !modelHere(`${model}_wreck`)) await Promise.all([askForModel(model), askForModel(`${model}_wreck`)]);
  fit();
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
