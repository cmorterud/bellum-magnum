import { type BackdropBox, backdropScenery } from "./backdrop";
import { runtimeSource } from "./destruction";
import type { MapDefinition } from "./map";
import { dressed } from "./map-traits";
import { verdunBackdropScenery } from "./verdun-backdrop";

const known = new WeakMap<MapDefinition, { boxes: readonly BackdropBox[]; lines: readonly number[] }>();
/** What stands on the land around this battlefield, worked out once for every match on it: the picture and the gunners both ask. */
export function fieldScenery(match: MapDefinition) {
  const map = runtimeSource(match) ?? match;
  let scenery = known.get(map);
  if (!scenery) known.set(map, (scenery = dressed(map, "verdun-backdrop") ? verdunBackdropScenery(map) : backdropScenery(map)));
  return scenery;
}
