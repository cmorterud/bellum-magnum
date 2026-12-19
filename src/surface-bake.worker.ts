// Bakes surface textures off the main thread (src/surface-bake.ts).
import { bakeSurface, type BakeKind } from "./surface-bake";

self.onmessage = (e: MessageEvent<BakeKind>) => {
  const set = bakeSurface(e.data);
  (self as unknown as Worker).postMessage({ kind: e.data, set }, [
    set.diffuse.buffer as ArrayBuffer,
    set.normal.buffer as ArrayBuffer,
    set.gloss.buffer as ArrayBuffer,
  ]);
};
