import { applyCoverChanges, layPiece, recordShapes, type DestructionChange, type Point } from "./destruction";
import type { Box, MapDefinition } from "./map";

/** Brings pieces down at once and lays others on the ground: a landmark's fall. `fell` is its plan's id (src/moment-plan.ts). */
export function layPieces(map: MapDefinition, fell: string, fallen: string[], at: Point, laid: Box[]): DestructionChange {
  const state = map.destruction!,
    objects: DestructionChange["objects"] = fallen.map((id) => ({ id, hp: 0, stage: 2 }));
  const collapses = applyCoverChanges(map, objects, at, undefined, [], false);
  for (const box of laid) {
    const hp = box.maxHp ?? 180;
    layPiece(map, box, hp);
    objects.push({ id: box.id!, hp, stage: 0 });
  }
  (state.fell ??= {})[fell] = true;
  state.revision++;
  const change = {
    revision: state.revision,
    kind: "landmark",
    fell,
    collapses,
    at: { ...at },
    crater: null,
    terrain: [],
    objects,
    patches: [],
  };
  recordShapes(map, change);
  return change;
}

/** Throws pieces down where they stand, away from `at`: a wood round a great blast. */
export function layLow(map: MapDefinition, ids: string[], at: Point): DestructionChange {
  const state = map.destruction!,
    objects: DestructionChange["objects"] = ids.map((id) => ({ id, hp: 0, stage: 2 }));
  const collapses = applyCoverChanges(map, objects, at);
  state.revision++;
  const change = { revision: state.revision, kind: "mine", collapses, at: { ...at }, crater: null, terrain: [], objects, patches: [] };
  recordShapes(map, change);
  return change;
}
