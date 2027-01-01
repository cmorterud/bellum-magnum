import type * as pc from "playcanvas";
import { giveBack, markCardOnly, onCardOnly } from "./give-back";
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

/** Sends a buffer, if it has not gone yet, and gives the page's copy back. `write` fills memory with what the buffer holds. */
export function leaveOnCard(buffer: pc.VertexBuffer, write: (memory: ArrayBuffer) => void) {
  if (onCardOnly(buffer)) return;
  const engine = buffer as unknown as Engine,
    { destroy } = buffer;
  sendNow(buffer);
  giveBack(engine.storage);
  engine.impl.uploadView = null;
  markCardOnly(buffer);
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
  if (!onCardOnly(buffer)) {
    new Uint8Array(buffer.lock() as ArrayBuffer).set(new Uint8Array(part.buffer, part.byteOffset, part.byteLength), at);
    return buffer.unlock(at, part.byteLength);
  }
  const { impl, device } = buffer as unknown as Engine,
    { gl } = device;
  // While the card is away there is nothing to send to: it all goes again once it is back.
  if (!gl || !impl.bufferId) return;
  gl.bindBuffer(gl.ARRAY_BUFFER, impl.bufferId);
  gl.bufferSubData(gl.ARRAY_BUFFER, at, part);
}
