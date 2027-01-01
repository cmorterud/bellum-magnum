import * as pc from "playcanvas";
import { expect, it } from "vitest";
import { fineFace } from "./fine-faces";
import { multiDrawDevice } from "./still-casters.fixture";
import { type Element, fineFacePacked, packMesh } from "./packed-corners";

function corner(normal: number[]) {
  const mesh = new pc.Mesh(multiDrawDevice());
  mesh.setPositions([1, 2, 300]);
  mesh.setNormals(normal);
  mesh.setUvs(0, [0.3, 7]);
  mesh.setVertexStream(pc.SEMANTIC_TANGENT, [1, 0, 0, -1], 4);
  mesh.setVertexStream(pc.SEMANTIC_COLOR, [0, 1, 0.2, fineFace], 4);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  return mesh;
}
const held = ({ vertexBuffer }: pc.Mesh) =>
  Object.fromEntries(
    (vertexBuffer.format.elements as unknown as Element[]).map(({ name, dataType, numComponents, offset }) => [
      name,
      [...new pc.typedArrayTypes[dataType](vertexBuffer.lock() as ArrayBuffer, offset, numComponents)],
    ]),
  );

it("keeps directions and colours in a byte or two a number, and places as they are", () => {
  const mesh = corner([0, -0.8, 0.5]);
  packMesh(mesh);
  const { POSITION, NORMAL, TEXCOORD0, TANGENT, COLOR } = held(mesh);
  expect(POSITION).toEqual([1, 2, 300]);
  expect(TEXCOORD0).toEqual([Math.fround(0.3), 7]);
  expect(NORMAL).toEqual([0, -26214, 16384, 0]);
  expect(TANGENT).toEqual([127, 0, 0, -127]);
  expect(COLOR).toEqual([0, 255, 51, fineFacePacked]);
  // It was 64.
  expect(mesh.vertexBuffer.numBytes).toBeLessThanOrEqual(40);
});

it("packs a direction the batcher left longer than one, and leaves what is none", () => {
  const mesh = corner([0, 83, 0]);
  packMesh(mesh);
  expect(held(mesh).NORMAL).toEqual([0, 32767, 0, 0]);
  const broken = corner([0, Number.NaN, 0]);
  packMesh(broken);
  expect(held(broken).NORMAL).toEqual([0, Number.NaN, 0]);
  expect(held(broken).COLOR[1]).toBe(255);
});
