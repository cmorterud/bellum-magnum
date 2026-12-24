// Memory a buffer leaves behind is only collected with the next clean-up of the
// whole page, and until then it counts: a shelled Verdun left 970 MB in 55 s,
// most of it scenery and ground made again, and clearing it held two pictures up
// for 42 and 35 ms on a laptop (2026-12-24). An array that nothing reads any more
// can give its memory back at once instead.

/** Empties an array's memory for good: only for one that nothing else reads. */
export function giveBack(memory: ArrayBuffer | ArrayBufferView | null | undefined) {
  const buffer = ArrayBuffer.isView(memory) ? memory.buffer : memory;
  // Given back already: asking again would throw.
  if (!buffer?.byteLength) return;
  // Not in browsers from before 2024: there it waits for the clean-up.
  (buffer as { transfer?(bytes: number): ArrayBuffer }).transfer?.(0);
}

/** Destroys a vertex or index buffer, with the page's copy of it. */
export function destroyBuffer(buffer: { lock(): unknown; destroy(): void } | null | undefined) {
  if (!buffer) return;
  const copy = buffer.lock() as ArrayBuffer | ArrayBufferView | null;
  // The engine reads its size once more.
  buffer.destroy();
  giveBack(copy);
}
