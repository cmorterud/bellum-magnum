import * as pc from "playcanvas";
import { expect, it } from "vitest";
import { destroyBuffer } from "./give-back";
import { installLateUpload } from "./late-upload";

// A device that remembers which buffers reached the card, and which it drew with.
function countingDevice() {
  const device = new pc.NullGraphicsDevice(),
    sent: object[] = [];
  const impl = () => ({
    initialized: false,
    unlock(buffer: object) {
      this.initialized = true;
      sent.push(buffer);
    },
    destroy() {},
  });
  Object.assign(device, { createVertexBufferImpl: impl, createIndexBufferImpl: impl, vertexBuffers: [], setBuffers() {} });
  installLateUpload(device);
  const draw = (mesh: pc.Mesh) => {
    const own = device as unknown as { vertexBuffers: pc.VertexBuffer[]; setBuffers(indices: pc.IndexBuffer): void };
    own.vertexBuffers = [mesh.vertexBuffer];
    own.setBuffers(mesh.indexBuffer[0]);
  };
  return { device, sent, draw };
}
const triangle = (device: pc.GraphicsDevice) => {
  const mesh = new pc.Mesh(device);
  mesh.setPositions([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  mesh.setIndices([0, 1, 2]);
  mesh.update();
  return mesh;
};

it("sends a shape with its first draw, once", () => {
  const { device, sent, draw } = countingDevice(),
    mesh = triangle(device);
  expect(sent).toEqual([]);
  draw(mesh);
  draw(mesh);
  expect(sent).toEqual([mesh.vertexBuffer, mesh.indexBuffer[0]]);
  // From then on a change goes at once, as before.
  mesh.vertexBuffer.unlock();
  expect(sent).toHaveLength(3);
});

it("counts no graphics memory for a shape that went without being drawn", () => {
  const { device, draw } = countingDevice(),
    count = (device as unknown as { _vram: { vb: number; ib: number } })._vram,
    before = { ...count };
  triangle(device).destroy();
  const mesh = triangle(device);
  destroyBuffer(mesh.vertexBuffer);
  destroyBuffer(mesh.indexBuffer[0]);
  expect(count).toEqual(before);
  const drawn = triangle(device);
  draw(drawn);
  drawn.destroy();
  expect(count).toEqual(before);
});

it("leaves another device's buffers alone", () => {
  countingDevice();
  const plain = new pc.NullGraphicsDevice(),
    mesh = triangle(plain);
  expect(() => mesh.destroy()).not.toThrow();
});
