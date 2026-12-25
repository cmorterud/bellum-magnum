import { shapedBox } from "./box-shape";
import { addDestructible, applyCoverChanges, recordShapes, type DestructionChange, type Point } from "./destruction";
import { groundHeight, type Box, type MapDefinition } from "./map";

/** A piece as it lies on the ground there now. */
export const laidPiece = (map: MapDefinition, box: Box): Box => shapedBox({ ...box, baseY: groundHeight(box.x, box.z, map) - 0.05 });

/** Brings pieces down at once and lays others on the ground: a landmark's fall. */
export function layPieces(map: MapDefinition, fallen: string[], at: Point, laid: Box[]): DestructionChange {
  const state = map.destruction!,
    objects: DestructionChange["objects"] = fallen.map((id) => ({ id, hp: 0, stage: 2 }));
  const collapses = applyCoverChanges(map, objects, at, undefined, [], false);
  for (const box of laid) {
    const original = laidPiece(map, box),
      hp = box.maxHp ?? 180;
    addDestructible(state, { id: box.id!, original, hp, maxHp: hp, stage: 0, lining: false });
    map.boxes.push(shapedBox(original));
    objects.push({ id: box.id!, hp, stage: 0 });
  }
  state.revision++;
  const change = { revision: state.revision, kind: "landmark", collapses, at: { ...at }, crater: null, terrain: [], objects, patches: [] };
  recordShapes(map, change);
  return change;
}
