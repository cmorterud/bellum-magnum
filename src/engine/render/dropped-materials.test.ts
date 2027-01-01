import * as pc from "playcanvas";
import { afterEach, expect, it, vi } from "vitest";
import { installDroppedMaterials } from "./dropped-materials";

type Inside = { _prepareUniformBuffer(device: pc.GraphicsDevice): unknown; _uniformBuffer: { destroy(): void } | null };

afterEach(() => void vi.unstubAllGlobals());

it("gives back the card's buffer of a material the page has forgotten", () => {
  // The browser's clean-up, when the test says so.
  const gone = new Map<object, () => void>();
  vi.stubGlobal(
    "FinalizationRegistry",
    class {
      constructor(private clear: (left: unknown) => void) {}
      register(material: object, left: unknown) {
        gone.set(material, () => this.clear(left));
      }
      unregister(material: object) {
        gone.delete(material);
      }
    },
  );
  installDroppedMaterials();
  const device = new pc.NullGraphicsDevice(),
    { buffers } = device as unknown as { buffers: Set<unknown> },
    [forgotten, destroyed, kept] = [1, 2, 3].map(() => {
      const material = new pc.StandardMaterial();
      (material as unknown as Inside)._prepareUniformBuffer(device);
      return { material, buffer: (material as unknown as Inside)._uniformBuffer! };
    });
  for (const { buffer } of [forgotten, destroyed, kept]) expect(buffers.has(buffer)).toBe(true);
  gone.get(forgotten.material)!();
  expect(buffers.has(forgotten.buffer)).toBe(false);
  // Destroyed properly, it is not given back a second time.
  destroyed.material.destroy();
  const again = vi.spyOn(destroyed.buffer, "destroy");
  gone.get(destroyed.material)!();
  expect(again).not.toHaveBeenCalled();
  expect(buffers.has(kept.buffer)).toBe(true);
});
