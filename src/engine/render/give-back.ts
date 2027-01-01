import type * as pc from "playcanvas";

// Memory a buffer leaves behind is only collected with the next clean-up of the
// whole page, and until then it counts: a shelled Verdun left 970 MB in 55 s,
// most of it scenery and ground made again, and clearing it held two pictures up
// for 42 and 35 ms on a laptop (2026-12-24). An array that nothing reads any more
// can give its memory back at once instead.

type Counted = {
  impl?: { initialized?: boolean };
  device: { _vram: object };
  adjustVramSizeTracking?(vram: object, bytes: number): void;
};

/** Empties an array's memory for good: only for one that nothing else reads. */
export function giveBack(memory: ArrayBuffer | ArrayBufferView | null | undefined) {
  const buffer = ArrayBuffer.isView(memory) ? memory.buffer : memory;
  // Given back already: asking again would throw.
  if (!buffer?.byteLength) return;
  // Not in browsers from before 2024: there it waits for the clean-up.
  (buffer as { transfer?(bytes: number): ArrayBuffer }).transfer?.(0);
}

const takenOff = new WeakSet<object>();
/**
 * The engine counts a buffer from when it is made but takes off only one that
 * reached the graphics card. A batch that moves into a shared buffer never does,
 * and a long battle's graphics memory read twice what it was.
 */
export function takeOffCount(buffer: pc.VertexBuffer | pc.IndexBuffer) {
  const copy = buffer.lock() as ArrayBuffer | ArrayBufferView | null,
    counted = buffer as unknown as Counted;
  if (!copy || !counted.impl || counted.impl.initialized || takenOff.has(buffer)) return;
  takenOff.add(buffer);
  counted.adjustVramSizeTracking?.(counted.device._vram, -copy.byteLength);
}

const cardOnly = new WeakSet<object>();
/** Whether the page has no copy of this buffer (card-only.ts): `lock()` then makes a new one each time, and writing to that changes nothing. */
export const onCardOnly = (buffer: object) => cardOnly.has(buffer);
export const markCardOnly = (buffer: object) => void cardOnly.add(buffer);

/** Destroys a vertex or index buffer, with the page's copy of it. */
export function destroyBuffer(buffer: pc.VertexBuffer | pc.IndexBuffer | null | undefined) {
  if (!buffer) return;
  if (onCardOnly(buffer)) return buffer.destroy();
  const copy = buffer.lock() as ArrayBuffer | ArrayBufferView | null;
  takeOffCount(buffer);
  // The engine reads its size once more.
  buffer.destroy();
  giveBack(copy);
}
