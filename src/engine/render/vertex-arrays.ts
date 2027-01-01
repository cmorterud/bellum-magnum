import * as pc from "playcanvas";

// A vertex array remembers which buffers a shape is drawn from, and WebGL keeps
// a deleted buffer in the card's memory for as long as one still names it. The
// engine makes them as shapes are drawn and never deletes one: of a shape drawn
// by itself it waits for the browser's clean-up, and of one drawn many times
// over it stays for the whole visit. In a shelled battle, where ground and
// scenery are made again all the time, that added up (January 2027). Here they
// go with the first of their buffers.

type Device = pc.GraphicsDevice & {
  gl?: WebGL2RenderingContext;
  _vaoMap?: Map<string, WebGLVertexArrayObject>;
  _vertexArrayKey(buffers: pc.VertexBuffer[]): string;
  createVertexArray?(buffers: pc.VertexBuffer[]): WebGLVertexArrayObject;
  unbindVertexArray(): void;
};
type Held = { impl: { vao?: WebGLVertexArrayObject | null } };

/** The arrays a buffer shares with others, by the engine's name for them. */
const shared = new WeakMap<pc.VertexBuffer, Set<string>>(),
  installed = new WeakSet<pc.GraphicsDevice>();
let listening = false;

export function installVertexArrays(graphicsDevice: pc.GraphicsDevice) {
  const device = graphicsDevice as Device,
    { createVertexArray } = device;
  if (!createVertexArray || !device._vaoMap || installed.has(device)) return;
  installed.add(device);
  if (!listening) listen();
  // Asked at every draw from more than one buffer, and mostly it has the answer already.
  device.createVertexArray = function (buffers) {
    const before = this._vaoMap!.size,
      made = createVertexArray.call(this, buffers);
    if (this._vaoMap!.size > before) {
      const key = this._vertexArrayKey(buffers);
      for (const buffer of buffers) {
        const keys = shared.get(buffer);
        if (keys) keys.add(key);
        else shared.set(buffer, new Set([key]));
      }
    }
    return made;
  };
}

function listen() {
  listening = true;
  const { destroy } = pc.VertexBuffer.prototype;
  pc.VertexBuffer.prototype.destroy = function () {
    if (installed.has(this.device)) letGo(this.device as Device, this);
    destroy.call(this);
  };
}

function letGo(device: Device, buffer: pc.VertexBuffer) {
  const { impl } = buffer as unknown as Held,
    keys = shared.get(buffer),
    { gl } = device;
  if (!gl || (!impl.vao && !keys)) return;
  device.unbindVertexArray();
  if (impl.vao) gl.deleteVertexArray(impl.vao);
  impl.vao = null;
  shared.delete(buffer);
  for (const key of keys ?? []) {
    // Gone already with another of its buffers, or with the card.
    const array = device._vaoMap!.get(key);
    if (!array) continue;
    gl.deleteVertexArray(array);
    device._vaoMap!.delete(key);
  }
}
