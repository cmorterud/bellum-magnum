import * as pc from "playcanvas";
import { expect, it, vi } from "vitest";
import { drawQuads, FxQuads } from "./fx-quads";
import { uploadInstances, uploadUsed } from "./used-upload";

const device = () => new pc.NullGraphicsDevice();

it("sends only the instances in use, and the whole buffer when its memory changes", () => {
  const gpu = device(),
    buffer = new pc.VertexBuffer(gpu, pc.VertexFormat.getDefaultInstancingFormat(gpu), 100, { usage: pc.BUFFER_DYNAMIC }),
    unlock = vi.spyOn(buffer, "unlock"),
    data = new Float32Array(1600);
  uploadInstances(buffer, data, 3);
  expect(buffer.storage).toBe(data);
  expect(unlock).toHaveBeenLastCalledWith();
  uploadInstances(buffer, data, 3);
  expect(unlock).toHaveBeenLastCalledWith(0, 3 * 64);
  uploadInstances(buffer, data, 100);
  expect(unlock).toHaveBeenLastCalledWith();
  unlock.mockClear();
  uploadUsed(buffer, 0);
  expect(unlock).not.toHaveBeenCalled();
});

it("puts a frame's quads in the mesh, sends each stream's used part, and draws no more", () => {
  const gpu = device(),
    quads = new FxQuads(50),
    mesh = new pc.Mesh(gpu);
  mesh.setPositions(quads.positions);
  mesh.setNormals(new Float32Array(quads.capacity * 12));
  mesh.setUvs(0, quads.uvs);
  mesh.setColors32(quads.colors);
  mesh.setIndices(quads.indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  const buffer = mesh.vertexBuffer!,
    unlock = vi.spyOn(buffer, "unlock");
  const frame = (n: number) => {
    unlock.mockClear();
    quads.begin([0, 0, 0], [1, 0, 0], [0, 1, 0]);
    for (let i = 0; i < n; i++) quads.sprite(i, 2, 3, 1, 1, 0.3, i, 0.5, 0.6, 0.7, 0.8);
    quads.end();
    drawQuads(mesh, quads);
    return unlock.mock.calls.reduce((sum, [, bytes]) => sum + (bytes ?? buffer.numBytes), 0);
  };
  // Four corners a quad: position 12 bytes, atlas place 8, colour 4. The normals never change.
  expect(frame(7)).toBe(7 * 4 * 24);
  expect(mesh.primitive[0].count).toBe(42);
  const read = (semantic: string, size: number) => {
    const out = new Float32Array(200 * size);
    mesh.getVertexStream(semantic, out);
    return out.subarray(0, 28 * size);
  };
  expect(read(pc.SEMANTIC_POSITION, 3)).toEqual(quads.positions.subarray(0, 84));
  expect(read(pc.SEMANTIC_TEXCOORD0, 2)).toEqual(quads.uvs.subarray(0, 56));
  // An empty frame draws one quad folded to a point.
  expect(frame(0)).toBe(4 * 24);
  expect(mesh.primitive[0].count).toBe(6);
  expect(
    read(pc.SEMANTIC_POSITION, 3)
      .subarray(0, 12)
      .every((v) => v === 0),
  ).toBe(true);
  expect(frame(50)).toBe(buffer.numBytes);
  expect(mesh.primitive[0].count).toBe(300);
});
