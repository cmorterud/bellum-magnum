// The soldier's clothes made in Blender (art/soldier_parts.py), in place of the
// shapes of the same names in character-geometry.ts: same unit box, same
// joints, so nothing else about a soldier changes.
import type { CharacterShape } from "./character-geometry";
import type { FigureMesh } from "./figure-geometry";
import { askForModel, blenderShown, modelHere } from "./model-files";

const file = "soldier_parts";
const pieces: Partial<Record<CharacterShape, string>> = {
  coat: "coat",
  ankleBoot: "boot",
  sleeve: "sleeve",
  foresleeve: "foresleeve",
  breech: "breech",
  trouser: "trouser",
  puttee: "puttee",
  coatHem: "hem",
};

/** Before the soldiers are built. If the clothes can't be had, those made in code stay. */
export const soldierClothes = () => (blenderShown("clothes") ? askForModel(file) : undefined);

export function blenderShape(shape: CharacterShape, detail: "near" | "far"): FigureMesh | undefined {
  const piece = blenderShown("clothes") && pieces[shape],
    made = piece && modelHere(file)?.find((p) => p.group === `${piece}-${detail}`);
  if (!made) return undefined;
  return {
    positions: Array.from(made.positions),
    normals: Array.from(made.normals),
    indices: Array.from(made.indices),
    uvs: Array.from(made.uvs),
    shade: Array.from({ length: made.colors.length / 4 }, (_, i) => made.colors[i * 4]),
  };
}
