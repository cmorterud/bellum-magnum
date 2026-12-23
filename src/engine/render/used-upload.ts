import type * as pc from "playcanvas";

// Effects and instanced props are drawn from buffers with room for the busiest
// moment, and mostly fill a small part of it. The engine's own calls
// (setData, Mesh.update) send the whole room to the graphics chip each time:
// on Verdun 5 MB a frame, nearly all of it unused. These send what is in use.

type Buffer = Pick<pc.VertexBuffer, "numVertices" | "format" | "unlock">;

/** Sends the first `count` vertices of a buffer whose memory has been written. */
export function uploadUsed(buffer: Buffer, count: number) {
  if (count <= 0) return;
  if (count >= buffer.numVertices) return buffer.unlock();
  const { interleaved, elements, size } = buffer.format;
  if (interleaved) return buffer.unlock(0, count * size);
  // All positions, then all normals and so on: each has a stretch of its own.
  for (const { offset, stride } of elements) buffer.unlock(offset, count * stride);
}

/** Sends the first `count` instances of `data`, which stays the buffer's memory. */
export function uploadInstances(buffer: pc.VertexBuffer, data: Float32Array, count: number) {
  // The first time, and when the array was replaced, the buffer takes it whole.
  if (buffer.storage !== (data as unknown)) buffer.setData(data as unknown as ArrayBuffer);
  else uploadUsed(buffer, count);
}

/** Writes the first `count` vertices of each stream into a mesh made with room for more, and sends only those. */
export function refillMesh(mesh: pc.Mesh, streams: Record<string, Float32Array | Uint8Array>, count: number) {
  const buffer = mesh.vertexBuffer!,
    memory = buffer.lock() as ArrayBuffer;
  for (const { name, offset, stride } of buffer.format.elements) {
    const stream = streams[name];
    if (!stream) continue;
    new Uint8Array(memory, offset, count * stride).set(new Uint8Array(stream.buffer, stream.byteOffset, count * stride));
    if (count < buffer.numVertices) buffer.unlock(offset, count * stride);
  }
  if (count >= buffer.numVertices) buffer.unlock();
}
