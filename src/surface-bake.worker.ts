// Bakes surface textures off the main thread (src/surface-bake.ts).
import { bakeSurface, type BakedSurface } from "./surface-bake";

self.onmessage = (e: MessageEvent<BakedSurface>) => {
  const set = bakeSurface(e.data);
  (self as unknown as Worker).postMessage({ kind: e.data, set }, [
    set.diffuse.buffer as ArrayBuffer,
    set.normal.buffer as ArrayBuffer,
    set.gloss.buffer as ArrayBuffer,
  ]);
};
