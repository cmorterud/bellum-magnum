// Materials that take their colour from a mesh's corners.
import * as pc from "playcanvas";
import type { Renderer } from "../rendering";
import type { RevetmentStyle } from "../trench-dressing";

export function sandbagMaterial(self: Renderer) {
  return paleRevetment(self, "sandbags", "sandbag", (material) => {
    // Sun-bleached hessian: the revetment's bags are dark with trench damp.
    material.diffuse = new pc.Color(1.75, 1.75, 1.75);
  });
}

/** A trench wall's own finish (src/revetment-surfaces.ts), each sheet or slab its own shade of it. */
export const paleRevetment = (
  self: Renderer,
  key: string,
  style: Exclude<RevetmentStyle, "timber">,
  dress?: (material: pc.StandardMaterial) => void,
) => {
  if (!self.materials.has(key)) {
    const material = (self.revetmentMaterial(style) as pc.StandardMaterial).clone();
    material.diffuseVertexColor = true;
    dress?.(material);
    material.update();
    self.materials.set(key, material);
  }
  return self.materials.get(key)!;
};

/** The wood of posts and planks, the one their colours fold into (src/engine/render/tint-folding.ts), so that they draw together. */
export function paleWood(self: Renderer) {
  const key = "pale-wood";
  if (!self.materials.has(key)) {
    const own = self.surfaceMaterial("wood", "#ffffff");
    let material = self.tintFolding?.familyMaterial("surface-wood");
    if (!material) {
      material = (own as pc.StandardMaterial).clone();
      material.diffuseVertexColor = true;
      material.update();
    }
    self.materials.set(key, material);
  }
  return self.materials.get(key)!;
}
