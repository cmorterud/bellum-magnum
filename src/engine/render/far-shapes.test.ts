import * as pc from "playcanvas";
import { expect, test } from "vitest";
import { afar, farShapeRules, installFarShapes, seenFromAfar } from "./far-shapes";
import { multiDrawDevice } from "./still-casters.fixture";

const device = multiDrawDevice();
function eye(x: number, fov = 70, projection: number = pc.PROJECTION_PERSPECTIVE) {
  const node = new pc.GraphNode(),
    camera = new pc.Camera(device);
  node.setPosition(x, 0, 0);
  camera.node = node;
  camera.fov = fov;
  camera.projection = projection;
  camera.aspectRatio = 1;
  node.setLocalEulerAngles(0, 90, 0);
  camera.farClip = 500;
  camera.frustum.setFromMat4(new pc.Mat4().mul2(camera.projectionMatrix, camera.viewMatrix));
  return camera;
}

test("far off is by the edge of the box, nearer through a scope, and never for a shadow", () => {
  const box = new pc.BoundingBox(new pc.Vec3(), new pc.Vec3(10, 2, 2)),
    { from } = farShapeRules;
  expect(afar(eye(10 + from - 1), box)).toBe(false);
  expect(afar(eye(10 + from + 1), box)).toBe(true);
  expect(afar(eye(10 + from + 1, 20), box)).toBe(false);
  expect(afar(eye(500, 70, pc.PROJECTION_ORTHOGRAPHIC), box)).toBe(false);
});

function world(far: number[] | undefined) {
  const root = new pc.Entity(),
    scene = new pc.Scene(device),
    layer = new pc.Layer({ id: pc.LAYERID_WORLD });
  scene.layers = new pc.LayerComposition();
  scene.layers.pushOpaque(layer);
  const batcher = new pc.BatchManager(device, root, scene);
  installFarShapes(device, batcher, () => 720);
  const mesh = pc.Mesh.fromGeometry(device, new pc.BoxGeometry());
  mesh.incRefCount();
  if (far) seenFromAfar(mesh, far);
  const material = new pc.StandardMaterial(),
    group = batcher.addGroup("cell", false, 200).id;
  for (const x of [0, 2]) {
    const node = new pc.Entity();
    root.addChild(node);
    node.setPosition(x, 0, 0);
    Object.assign(node, {
      render: { batchGroupId: group, meshInstances: [new pc.MeshInstance(mesh, material, node)], removeFromLayers: () => {} },
    });
    batcher.insert("render", group, node);
  }
  batcher.generate([group]);
  const drawn = (camera: pc.Camera) =>
    layer.meshInstances.filter((mi) => !mi.isVisibleFunc || mi.isVisibleFunc(camera)).map((mi) => mi.mesh!.primitive[0].count);
  return { drawn, layer };
}

test("a batch is drawn whole near by and with its fewer triangles from afar, one or the other", () => {
  const { drawn, layer } = world([0, 1, 2]);
  expect(layer.meshInstances).toHaveLength(2);
  expect(drawn(eye(12))).toEqual([72]);
  expect(drawn(eye(60))).toEqual([6]);
  // Only the whole casts.
  expect((layer as unknown as { shadowCasters: pc.MeshInstance[] }).shadowCasters.length).toBeLessThanOrEqual(1);
});

test("a batch that names no fewer triangles, or hardly any fewer, is left as it was", () => {
  expect(world(undefined).layer.meshInstances).toHaveLength(1);
  expect(world(Array.from({ length: 30 }, (_, i) => i % 24)).layer.meshInstances).toHaveLength(1);
});
