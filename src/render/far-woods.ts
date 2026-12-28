// The silhouettes beyond a battlefield, and its far woods in leaf: a third of a second of work,
// which a background worker does while the page builds what is near (src/surface-bake.ts).
import type { Work } from "../engine/sliced-work";
import { farCrownArrays, isFarCrown, type FarCrowns } from "../foliage";
import type { Quality } from "../graphics-quality";
import type { Renderer } from "../rendering";
import type { SurfaceBaker } from "../surface-bake";
import { fieldScenery } from "../field-scenery";

type Scenery = ReturnType<typeof fieldScenery>;
interface FarWoods {
  scenery: Scenery;
  /** Low keeps the woods' solid shapes. */
  leafy: Scenery["boxes"];
  made?: Promise<FarCrowns | undefined>;
}
const asked = new WeakMap<Renderer, FarWoods>();

function survey(self: Renderer, quality: Quality): FarWoods {
  const scenery = fieldScenery(self.map);
  return { scenery, leafy: quality === "low" ? [] : scenery.boxes.filter(isFarCrown) };
}
export function askForWoods(self: Renderer, baker: SurfaceBaker, quality: Quality) {
  if (!self.map.backdrop) return;
  const woods = survey(self, quality);
  if (woods.leafy.length) woods.made = baker.make<FarCrowns>({ type: "crowns", boxes: woods.leafy });
  asked.set(self, woods);
}
/** What stands on the land beyond, and its crowns where it has any. */
export function* farWoods(self: Renderer): Work<{ scenery: Scenery; leafy: Scenery["boxes"]; crowns?: FarCrowns }> {
  const { scenery, leafy, made } = asked.get(self) ?? survey(self, self.quality);
  asked.delete(self);
  yield "backdrop";
  let crowns: FarCrowns | undefined;
  if (made) yield made.then((sent) => (crowns = sent));
  if (leafy.length) crowns ??= farCrownArrays(leafy);
  return { scenery, leafy, crowns };
}
