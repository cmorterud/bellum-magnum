import type * as pc from "playcanvas";
import { giveBack } from "./give-back";
import { sendNow } from "./late-upload";

// The engine keeps a copy on the page of every buffer it has sent to the
// graphics card, to change it later or to send it again when the browser has
// taken the card away. On Spring Offensive those copies were 350 MB of the 900
// MB of arrays a battle holds, and Firefox ran out of memory on computers with
// little to spare (December 2026). A buffer left here keeps none: what it
// holds is written anew in the rare case that somebody asks.

type Engine = {
  storage: ArrayBuffer;
  numBytes: number;
  impl: { bufferId?: WebGLBuffer | null; uploadView?: unknown };
  device: { gl?: WebGL2RenderingContext };
};

const left = new WeakSet<pc.VertexBuffer>();

/** Whether the page has no copy of this buffer: `lock()` then makes a new one each time, and writing to that changes nothing. */
export const onCardOnly = (buffer: object) => left.has(buffer as pc.VertexBuffer);

/** Sends a buffer, if it has not gone yet, and gives the page's copy back. `write` fills memory with what the buffer holds. */
export function leaveOnCard(buffer: pc.VertexBuffer, write: (memory: ArrayBuffer) => void) {
  if (left.has(buffer)) return;
  const engine = buffer as unknown as Engine,
    { destroy } = buffer;
  sendNow(buffer);
  giveBack(engine.storage);
  engine.impl.uploadView = null;
  left.add(buffer);
  const made = () => {
    const memory = new ArrayBuffer(engine.numBytes);
    write(memory);
    return memory;
  };
  Object.defineProperty(buffer, "storage", { configurable: true, get: made });
  // The engine asks for its size once more.
  buffer.destroy = function () {
    Object.defineProperty(buffer, "storage", { value: { byteLength: engine.numBytes } });
    destroy.call(this);
  };
}

/** Writes part of a buffer, from byte `at` on, and sends only that. */
export function sendPart(buffer: pc.VertexBuffer, at: number, part: ArrayBufferView) {
  const { storage, impl, device } = left.has(buffer)
    ? { ...pick(buffer), storage: undefined }
    : { ...pick(buffer), storage: (buffer as unknown as Engine).storage };
  if (storage) {
    new Uint8Array(storage).set(new Uint8Array(part.buffer, part.byteOffset, part.byteLength), at);
    buffer.unlock(at, part.byteLength);
  } else if (device.gl && impl.bufferId) {
    device.gl.bindBuffer(device.gl.ARRAY_BUFFER, impl.bufferId);
    device.gl.bufferSubData(device.gl.ARRAY_BUFFER, at, part);
  }
}
const pick = (buffer: pc.VertexBuffer) => {
  const { impl, device } = buffer as unknown as Engine;
  return { impl, device };
};
