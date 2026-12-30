import type * as pc from "playcanvas";
import { nearCascades, soldierPartCastsShadow } from "../detail-budget";

// Full rigs cast into the near shadow cascades only, and their small kit
// casts none (src/detail-budget.ts). Run on the parts before they batch.
export function settleSoldierShadows(root: pc.Entity) {
  for (const render of root.findComponents("render") as pc.RenderComponent[]) {
    render.shadowCascadeMask = nearCascades;
    if (!soldierPartCastsShadow(render.entity.name)) render.castShadows = false;
  }
}
