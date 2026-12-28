import * as pc from "playcanvas";
import { expect, it } from "vitest";
import { destroyBuffer, giveBack } from "./give-back";
import { multiDrawDevice } from "./still-casters.fixture";

it("empties an array's memory at once, and leaves nothing to a second call", () => {
  const array = new Float32Array(100);
  giveBack(array);
  expect(array.buffer.byteLength).toBe(0);
  expect(array.length).toBe(0);
  expect(() => giveBack(array)).not.toThrow();
  expect(() => giveBack(undefined)).not.toThrow();
});

it("destroys a buffer and its copy on the page", () => {
  const device = multiDrawDevice(),
    format = new pc.VertexFormat(device, [{ semantic: pc.SEMANTIC_POSITION, components: 3, type: pc.TYPE_FLOAT32 }]),
    buffer = new pc.VertexBuffer(device, format, 10),
    copy = buffer.lock() as ArrayBuffer;
  expect(copy.byteLength).toBeGreaterThan(0);
  destroyBuffer(buffer);
  expect(copy.byteLength).toBe(0);
});

it("leaves the graphics memory count where it was, whether or not a buffer reached the card", () => {
  const device = multiDrawDevice(),
    count = (device as unknown as { _vram: { vb: number; ib: number } })._vram,
    format = new pc.VertexFormat(device, [{ semantic: pc.SEMANTIC_POSITION, components: 3, type: pc.TYPE_FLOAT32 }]),
    before = { ...count };
  for (const sent of [false, true]) {
    const buffers = [new pc.VertexBuffer(device, format, 10), new pc.IndexBuffer(device, pc.INDEXFORMAT_UINT16, 12)];
    for (const buffer of buffers) {
      if (sent) buffer.unlock();
      destroyBuffer(buffer);
    }
    expect(count).toEqual(before);
  }
});
