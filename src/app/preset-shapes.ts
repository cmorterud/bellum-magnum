// The shapes of walls that break in ways made ahead (src/wall-presets.ts), for a
// battle that has them. It never waits for them: what broke before they came
// stands as plain blocks, and is drawn again when they are here.
import { askForModel } from "../model-files";
import { presetWallsModels, usePresetWalls } from "../preset-walls";
import type { Renderer } from "../rendering";

export async function fetchPresetShapes(renderer: Renderer) {
  usePresetWalls(await Promise.all(presetWallsModels.map(askForModel)));
  for (const { id, stage, original } of Object.values(renderer.map.destruction!.objects)) {
    if (stage === 2 || !original.architecture?.preset) continue;
    renderer.objectStates.delete(id);
    renderer.pieceWork.waiting.add(id);
  }
}
