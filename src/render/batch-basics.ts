import type * as pc from "playcanvas";
import { installLazyBatchBounds } from "../engine/render/batch-bounds";
import { installBatchIds } from "../engine/render/batch-ids";
import { installBatchMemory } from "../engine/render/batch-memory";
import { installDroppedMaterials } from "../engine/render/dropped-materials";
import { shareLayerListeners } from "../engine/render/layer-listeners";
import { installOneProgram, writeAlikeOnEveryCard } from "../engine/render/one-program";
import { installShaderVersions } from "../engine/render/shader-versions";
import { installVertexArrays } from "../engine/render/vertex-arrays";
import type { MapDefinition } from "../map";
import { hasSwitch } from "../visual-switches";

/**
 * Whether anything but the sun ever lights a battlefield: lamps and flares by night, the fort's and the airship's own.
 * By day a burst lights the ground another way (src/burst-light.ts).
 */
export const hasLamps = (map: Pick<MapDefinition, "night" | "hold" | "fort" | "zeppelin">) =>
  !!(map.night || map.hold || map.fort || map.zeppelin);

/** What every map's batches get, before anything that can be switched off. */
export function installBatchBasics(app: pc.AppBase, map: MapDefinition) {
  shareLayerListeners(app);
  installOneProgram();
  writeAlikeOnEveryCard(app.graphicsDevice);
  // No lamp, flare or muzzle flash casts a shadow, only the sun, which this leaves alone. The code for it was a third of
  // the driver's work on every lit program: 10 s of them in Firefox became 6.4 (Zeppelin, Windows, 2027-01-01).
  app.scene.lighting.shadowsEnabled = false;
  // Without lamps every lit program goes without the code for them, a quarter of the driver's work on all a map's programs
  // (Verdun 8.0 s, then 6.1, the same machine); ?lamps=1 keeps it. The engine can't turn it on again, so it is a page's choice.
  if (!hasLamps(map) && !hasSwitch("lamps")) app.scene.clusteredLightingEnabled = false;
  installShaderVersions((app as unknown as { renderer: object }).renderer, app.scene);
  installVertexArrays(app.graphicsDevice);
  installDroppedMaterials();
  installBatchMemory(app.batcher!);
  installBatchIds(app.batcher!);
  installLazyBatchBounds(app.batcher!);
}
