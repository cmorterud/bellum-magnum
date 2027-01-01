import * as pc from "playcanvas";
import { takeOffCount } from "./give-back";

// The engine sends a buffer to the graphics card as soon as it is filled. But
// scenery is made piece by piece and then merged into batches, and each piece's
// own buffers went too, never to be drawn: 38,000 buffers of 490 MB on Nimy, 575 MB
// on Verdun. Here a buffer is sent with the first draw that uses it. The shader
// warm-up draws the whole map behind the cover, so none is left for the battle.

type Buffer = pc.VertexBuffer | pc.IndexBuffer;
type Device = pc.GraphicsDevice & {
  gl?: WebGL2RenderingContext;
  vertexBuffers: pc.VertexBuffer[];
  setBuffers?(indices?: pc.IndexBuffer): void;
};

const late = new WeakSet<pc.GraphicsDevice>();
const onCard = (buffer: Buffer) => (buffer as unknown as { impl: { initialized: boolean } }).impl.initialized;
let send: ((buffer: Buffer) => void) | undefined;

export function installLateUpload(graphicsDevice: pc.GraphicsDevice) {
  const device = graphicsDevice as Device,
    { setBuffers } = device;
  if (!setBuffers || late.has(device)) return;
  late.add(device);
  send ??= holdBack();
  device.setBuffers = function (indices) {
    for (const buffer of this.vertexBuffers) if (!onCard(buffer)) send!(buffer);
    if (indices && !onCard(indices)) send!(indices);
    setBuffers.call(this, indices);
  };
}

/** Sends a buffer that is to lose the page's copy, if no draw has done so yet. */
export function sendNow(buffer: Buffer) {
  if (late.has(buffer.device) && !onCard(buffer)) send!(buffer);
}

// The engine's own `unlock` sends a buffer whole the first time, whichever part it is told of.
function holdBack() {
  const { unlock: sendVertices } = pc.VertexBuffer.prototype,
    { unlock: sendIndices } = pc.IndexBuffer.prototype;
  for (const kind of [pc.VertexBuffer.prototype, pc.IndexBuffer.prototype] as Buffer[]) {
    const { unlock, destroy } = kind;
    kind.unlock = function (from, bytes) {
      if (!late.has(this.device) || onCard(this)) unlock.call(this, from, bytes);
    };
    kind.destroy = function () {
      if (late.has(this.device) && !onCard(this)) takeOffCount(this);
      destroy.call(this);
    };
  }
  return (buffer: Buffer) => (buffer instanceof pc.VertexBuffer ? sendVertices : sendIndices).call(buffer as never);
}
