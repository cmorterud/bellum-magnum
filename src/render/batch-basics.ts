import type * as pc from "playcanvas";
import { installLazyBatchBounds } from "../engine/render/batch-bounds";
import { installBatchIds } from "../engine/render/batch-ids";
import { installBatchMemory } from "../engine/render/batch-memory";
import { installDroppedMaterials } from "../engine/render/dropped-materials";
import { shareLayerListeners } from "../engine/render/layer-listeners";
import { installOneProgram, writeAlikeOnEveryCard } from "../engine/render/one-program";
import { installShaderVersions } from "../engine/render/shader-versions";
import { installVertexArrays } from "../engine/render/vertex-arrays";

/** What every map's batches get, before anything that can be switched off. */
export function installBatchBasics(app: pc.AppBase) {
  shareLayerListeners(app);
  installOneProgram();
  writeAlikeOnEveryCard(app.graphicsDevice);
  installShaderVersions((app as unknown as { renderer: object }).renderer, app.scene);
  installVertexArrays(app.graphicsDevice);
  installDroppedMaterials();
  installBatchMemory(app.batcher!);
  installBatchIds(app.batcher!);
  installLazyBatchBounds(app.batcher!);
}
