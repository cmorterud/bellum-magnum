import * as pc from "playcanvas";
import { expect, test } from "vitest";
import { installPlainCylinders } from "./plain-cylinders";

function app(name: string) {
  const options = new pc.AppOptions(),
    made = new pc.AppBase({ id: name } as unknown as HTMLCanvasElement);
  options.graphicsDevice = new pc.NullGraphicsDevice();
  options.componentSystems = [pc.RenderComponentSystem];
  options.devtools = false;
  made.init(options);
  return made;
}
function cylinder(of: pc.AppBase) {
  const e = new pc.Entity("log", of);
  e.addComponent("render", { type: "cylinder" });
  return e.render!.meshInstances[0].mesh!;
}
/** Every corner with its place, normal and both sets of texture coordinates, and the corners of the triangles. */
function shapeOf(mesh: pc.Mesh) {
  const read = (semantic: string, size: number) => {
      const all: number[] = [];
      mesh.getVertexStream(semantic, all);
      return Array.from({ length: all.length / size }, (_, i) =>
        all.slice(i * size, (i + 1) * size).map((n) => Math.round(n * 1e4) / 1e4 + 0),
      );
    },
    indices: number[] = [];
  mesh.getIndices(indices);
  const parts = [
    read(pc.SEMANTIC_POSITION, 3),
    read(pc.SEMANTIC_NORMAL, 3),
    read(pc.SEMANTIC_TEXCOORD0, 2),
    read(pc.SEMANTIC_TEXCOORD1, 2),
  ];
  return { corners: parts[0].map((_, i) => parts.flatMap((p) => p[i])), indices };
}

test("the engine's cylinder keeps its shape with a third of the triangles", () => {
  const usual = shapeOf(cylinder(app("usual"))),
    changed = app("changed"),
    early = cylinder(changed);
  installPlainCylinders(changed);
  const mesh = cylinder(changed),
    plain = shapeOf(mesh);
  // Those made before have it too.
  expect(mesh).toBe(early);
  expect(usual.indices).toHaveLength(236 * 3);
  expect(plain.indices).toHaveLength(76 * 3);
  expect(mesh.primitive[0].count).toBe(76 * 3);
  // No spare room left in the buffers: a batch copies all of it.
  expect(mesh.vertexBuffer.numVertices).toBe(plain.corners.length);
  // Each corner is one of the old ones, and all of those at the two ends are left.
  const keys = (corners: number[][]) => new Set(corners.map(String));
  expect([...keys(plain.corners)].sort()).toEqual([...keys(usual.corners.filter((c) => Math.abs(c[1]) === 0.5))].sort());
  // As much inside, its faces turned out.
  const volumeOf = ({ corners, indices }: typeof plain) => {
    let volume = 0;
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new pc.Vec3(corners[indices[i + k]].slice(0, 3)));
      volume += a.dot(new pc.Vec3().cross(b, c)) / 6;
    }
    return volume;
  };
  expect(volumeOf(plain)).toBeCloseTo(volumeOf(usual), 3);
  expect(volumeOf(plain)).toBeGreaterThan(0.7);
});
