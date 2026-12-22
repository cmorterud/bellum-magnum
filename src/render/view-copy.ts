import type * as pc from "playcanvas";
import { spareTag } from "./soldier-build";

// A copy of a part of the player's world model, for the view. The part draws
// in a soldier batch; its copy must never join it, not even for a moment, or
// every soldier's batched model is made again (100 to 300 ms, a freeze).
export function viewCopy(part: pc.Entity) {
  const copy = part.clone() as pc.Entity;
  for (const render of copy.findComponents("render") as pc.RenderComponent[]) render.batchGroupId = -1;
  // The weapon he has set aside is not in his hands.
  for (const spare of copy.findByTag(spareTag)) (spare as pc.Entity).destroy();
  return copy;
}
