import * as pc from "playcanvas";
import type { Renderer } from "../rendering";
import { color } from "./shared";

// How the night maps look close to: black water that mirrors the sky, and the glow in the air round a lamp.

/** By night still water is black but for what it reflects: the moon, her clouds, a lamp, a flare. */
export function moonlitWater(material: pc.StandardMaterial) {
  material.diffuse = color("#0b0f12");
  material.emissive = color("#000000");
  material.specular = color("#a9b4bd");
  material.gloss = 0.88;
}

/** A round glow that only adds light, even to its edge. */
export function lampHazeMaterial(self: Renderer) {
  const size = 64,
    glow = self.texture(
      "lamp haze",
      size,
      size,
      () => {
        const out = new Uint8Array(size * size * 4);
        for (let i = 0; i < size * size; i++) {
          const r = Math.hypot((i % size) + 0.5 - size / 2, Math.floor(i / size) + 0.5 - size / 2) / (size / 2),
            a = Math.max(0, 1 - r) ** 2.4;
          out.fill(Math.round(a * 255), i * 4, i * 4 + 4);
        }
        return out;
      },
      false,
    ),
    m = new pc.StandardMaterial();
  m.diffuse = color("#000000");
  m.emissive = color("#ffa552");
  m.useLighting = false;
  m.useSkybox = false;
  m.opacityMap = glow;
  m.opacityMapChannel = "a";
  m.blendType = pc.BLEND_ADDITIVEALPHA;
  m.depthWrite = false;
  m.cull = pc.CULLFACE_NONE;
  m.update();
  return m;
}
