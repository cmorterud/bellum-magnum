import type * as pc from "playcanvas";

// For tests: gives a device a graphics card that keeps the bytes it was sent,
// as the WebGL one does, so that what is drawn can be told from the page's copy.

type Held = { bytes: Uint8Array };
type Sent = { impl: { bufferId: Held | null }; storage: ArrayBuffer | ArrayBufferView; numBytes: number };

const bytesOf = (from: ArrayBuffer | ArrayBufferView) =>
  ArrayBuffer.isView(from) ? new Uint8Array(from.buffer, from.byteOffset, from.byteLength) : new Uint8Array(from);

export function withCard<T extends pc.GraphicsDevice>(device: T): T {
  let bound: Held;
  const gl = {
    ARRAY_BUFFER: 1,
    bindBuffer: (_: number, held: Held) => void (bound = held),
    bufferSubData: (_: number, at: number, part: ArrayBufferView) => bound.bytes.set(bytesOf(part), at),
  };
  const impl = () => ({
    bufferId: null as Held | null,
    get initialized() {
      return !!this.bufferId;
    },
    unlock({ storage }: Sent, at = 0, length = storage.byteLength - at) {
      const from = bytesOf(storage);
      if (this.bufferId) this.bufferId.bytes.set(from.subarray(at, at + length), at);
      else this.bufferId = { bytes: from.slice() };
    },
    loseContext() {
      this.bufferId = null;
    },
    destroy() {
      this.bufferId = null;
    },
  });
  return Object.assign(device, { gl, createVertexBufferImpl: impl, createIndexBufferImpl: impl });
}

/** What the card holds of a buffer. */
export const onCard = (buffer: pc.VertexBuffer | pc.IndexBuffer) => (buffer as unknown as Sent).impl.bufferId!.bytes.buffer as ArrayBuffer;
