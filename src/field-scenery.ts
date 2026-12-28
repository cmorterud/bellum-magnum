import { type BackdropBox, backdropScenery } from "./backdrop";
import type { MapDefinition } from "./map";
import { dressed } from "./map-traits";
import { verdunBackdropScenery } from "./verdun-backdrop";

const known = new WeakMap<MapDefinition, { boxes: readonly BackdropBox[]; lines: readonly number[] }>();
/** What stands on the land around this battlefield, worked out once: the picture and the gunners both ask. */
export function fieldScenery(map: MapDefinition) {
  let scenery = known.get(map);
  if (!scenery) known.set(map, (scenery = dressed(map, "verdun-backdrop") ? verdunBackdropScenery(map) : backdropScenery(map)));
  return scenery;
}
