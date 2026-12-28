import type * as pc from "playcanvas";
import { drawTogether } from "../engine/render/drawn-together";
import { groundHeight } from "../map";
import type { Renderer } from "../rendering";
import type { RenderScene } from "./scene";

/** The crates a flamethrower man fills up from, where they lie. */
export function drawFlameKits(self: Renderer, g: RenderScene) {
  for (const kit of g.flames?.kits ?? []) {
    let marker = self.flamePickups.get(kit.id);
    if (!marker) {
      marker = self.joint("flame supply kit", self.app.root);
      self.cube("supply crate", 0, 0.25, 0, 0.7, 0.5, 0.6, "#535d42", false, marker);
      self.cube("fuel label", 0, 0.52, 0, 0.4, 0.02, 0.3, "#c4a86a", false, marker);
      const parts = marker.findComponents("render") as pc.RenderComponent[];
      if (self.tintFolding?.fold(parts.flatMap((r) => r.meshInstances))) drawTogether(self.app, marker, parts);
      self.flamePickups.set(kit.id, marker);
    }
    marker.enabled = !!kit.at;
    if (kit.at) marker.setPosition(kit.at.x, groundHeight(kit.at.x, kit.at.z, g.map), kit.at.z);
  }
}
