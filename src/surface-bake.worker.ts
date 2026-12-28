// Bakes surface textures, and shapes and paints a battlefield's ground, off
// the main thread (src/surface-bake.ts). Several run at once.
import { churnOf, groundSurfacePixels } from "./ground-surface";
import { GroundShaper } from "./ground-work";
import { skyCubemapFaces } from "./sky";
import { viewHandGeometry } from "./view-hand";
import { bakeSurface, type BakeAnswer, type BakeRequest } from "./surface-bake";

let field: Extract<BakeRequest, { type: "ground" }> | undefined, shaper: GroundShaper | undefined;

function answer(message: Exclude<BakeRequest, { type: "ground" }>): BakeAnswer {
  if (message.type === "patches") {
    shaper ??= new GroundShaper(field!.ground, field!.cuts);
    return message.keys.map((key, i) => shaper!.shape(key, message.craters[i]));
  }
  if (message.type === "sky") return message.scales.map(({ size, scale }) => skyCubemapFaces(message.look, message.sun, size, scale));
  if (message.type === "hands") return message.poses.map(([side, pose]) => viewHandGeometry(side, pose));
  if (message.kind !== "ground-atlas") return bakeSurface(message.kind);
  return { ...groundSurfacePixels(field!.map), churn: churnOf(field!.map) };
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
