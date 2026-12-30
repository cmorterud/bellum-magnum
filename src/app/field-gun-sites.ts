import { WorldCollision } from "../collision-world";
import { runtimeMap } from "../destruction";
import type { Work } from "../engine/sliced-work";
import { findFieldGunSites } from "../field-guns";
import type { MapDefinition } from "../map";
import { supportsTanks } from "../tanks";

/** Where the field guns stand, found in slices: the first battle on a map would look for them in one go, a seventh of a second. */
export function* prepareFieldGunSites(map: MapDefinition): Work {
  if (!supportsTanks(map)) return;
  const world = new WorldCollision(runtimeMap(map));
  yield* findFieldGunSites(world.map, (a, b) => world.ray(a, b), map);
}
