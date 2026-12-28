// Bakes surface textures, and shapes and paints a battlefield's ground, off
// the main thread (src/surface-bake.ts). Several run at once.
import { groundSurfacePixels } from "./ground-surface";
import { GroundShaper } from "./ground-work";
import { bakeSurface, type BakeAnswer, type BakeRequest } from "./surface-bake";

let field: Extract<BakeRequest, { type: "ground" }> | undefined, shaper: GroundShaper | undefined;

function answer(message: Exclude<BakeRequest, { type: "ground" }>): BakeAnswer {
  if (message.type === "patches") {
    shaper ??= new GroundShaper(field!.ground, field!.cuts);
    return message.keys.map((key, i) => shaper!.shape(key, message.craters[i]));
  }
  return message.kind === "ground-atlas" ? groundSurfacePixels(field!.map) : bakeSurface(message.kind);
}

self.onmessage = (e: MessageEvent<BakeRequest>) => {
  if (e.data.type === "ground") {
    field = e.data;
    return;
  }
  const made = answer(e.data),
    arrays = (Array.isArray(made) ? made : [made]).flatMap((part) => Object.values(part).filter((v) => ArrayBuffer.isView(v)));
  (self as unknown as Worker).postMessage(
    made,
    arrays.map((a) => a.buffer as ArrayBuffer),
  );
};
