import * as pc from "playcanvas";

// A material keeps its colours and figures in a small buffer on the card, and
// the engine lists every such buffer until it is destroyed. A new battle paints
// its props, flags and weather anew and simply forgets the materials of the last
// one, so each battle left 50 to 110 of these behind (January 2027). Here the
// buffer goes once the browser has cleared its material away.

type UniformBuffer = { device: object; destroy(): void };
type Kept = { _uniformBuffer: UniformBuffer | null; _uniformBufferBindGroup?: { destroy(): void } | null };
type Left = { buffer: UniformBuffer; group: { destroy(): void } | null | undefined };
type Prepared = { _prepareUniformBuffer(device: pc.GraphicsDevice): unknown };

let listening = false;

export function installDroppedMaterials() {
  if (listening) return;
  listening = true;
  const left = new FinalizationRegistry<Left>(({ buffer, group }) => {
      const device = buffer.device as { buffers?: Set<unknown> };
      // Destroyed with its material already, or replaced by another layout's.
      if (!device.buffers?.has(buffer)) return;
      group?.destroy();
      buffer.destroy();
    }),
    prototype = pc.Material.prototype as unknown as Prepared,
    { _prepareUniformBuffer: prepare } = prototype;
  prototype._prepareUniformBuffer = function (this: Kept, device) {
    const before = this._uniformBuffer,
      answer = prepare.call(this as unknown as Prepared, device),
      buffer = this._uniformBuffer;
    if (buffer && buffer !== before) {
      left.unregister(this);
      left.register(this, { buffer, group: this._uniformBufferBindGroup }, this);
    }
    return answer;
  };
}
