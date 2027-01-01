import * as pc from "playcanvas";
import { expect, it } from "vitest";
import { installVertexArrays } from "./vertex-arrays";

// A device that keeps vertex arrays as the engine's own does, and remembers which were deleted.
function keepingDevice() {
  const device = new pc.NullGraphicsDevice(),
    deleted: object[] = [],
    arrays = new Map<string, object>();
  const own = Object.assign(device, {
    gl: { deleteVertexArray: (array: object) => void deleted.push(array) },
    _vaoMap: arrays,
    _vertexArrayKey: (buffers: pc.VertexBuffer[]) => buffers.map((b) => (b as unknown as { vaoKeyPart: string }).vaoKeyPart).join(""),
    unbindVertexArray() {},
    createVertexArray(buffers: pc.VertexBuffer[]) {
      const key = buffers.length > 1 ? own._vertexArrayKey(buffers) : "",
        array = arrays.get(key) ?? {};
      if (key) arrays.set(key, array);
      return array;
    },
  });
  installVertexArrays(device);
  const buffer = () => new pc.VertexBuffer(device, pc.VertexFormat.getDefaultInstancingFormat(device), 1);
  return { own, deleted, arrays, buffer };
}

it("lets a vertex array go with the first of its buffers, and no other", () => {
  const { own, deleted, arrays, buffer } = keepingDevice(),
    [shape, other, places, more] = [buffer(), buffer(), buffer(), buffer()],
    first = own.createVertexArray([shape, places]),
    second = own.createVertexArray([shape, more]),
    third = own.createVertexArray([other, places]);
  // Drawn again, it is the same one.
  expect(own.createVertexArray([shape, places])).toBe(first);
  shape.destroy();
  expect(deleted).toEqual([first, second]);
  expect([...arrays.values()]).toEqual([third]);
  places.destroy();
  more.destroy();
  other.destroy();
  expect(deleted).toEqual([first, second, third]);
  expect(arrays.size).toBe(0);
});

it("deletes the array of a shape drawn by itself", () => {
  const { own, deleted, buffer } = keepingDevice(),
    shape = buffer(),
    { impl } = shape as unknown as { impl: { vao?: object | null } };
  impl.vao = own.createVertexArray([shape]);
  const array = impl.vao;
  shape.destroy();
  expect(deleted).toEqual([array]);
  expect(impl.vao).toBeNull();
});
