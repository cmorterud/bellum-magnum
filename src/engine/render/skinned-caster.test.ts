import * as pc from "playcanvas";
import { expect, it } from "vitest";
import { castThrough, castingSkin } from "./skinned-caster";

it("casts through a plainer mesh on the same bones, only while the body is there to be seen", () => {
  const device = new pc.NullGraphicsDevice(),
    scene = new pc.Scene(device),
    layer = new pc.Layer({ id: pc.LAYERID_WORLD });
  scene.layers = new pc.LayerComposition();
  scene.layers.pushOpaque(layer);
  const ball = new pc.SphereGeometry({ radius: 0.1, latitudeBands: 24, longitudeBands: 24 }),
    mesh = new pc.Mesh(device),
    corners = ball.positions!.length / 3;
  mesh.setPositions(ball.positions!);
  mesh.setIndices(ball.indices!);
  // The upper half hangs on the second bone.
  const bones = Array.from({ length: corners }, (_, i) => [ball.positions![i * 3 + 1] > 0 ? 1 : 0, 0, 0, 0]).flat();
  mesh.setVertexStream(pc.SEMANTIC_BLENDINDICES, bones, 4, undefined, pc.TYPE_UINT8);
  mesh.setVertexStream(pc.SEMANTIC_BLENDWEIGHT, Array.from({ length: corners }, () => [1, 0, 0, 0]).flat(), 4);
  mesh.skin = new pc.Skin(device, [new pc.Mat4(), new pc.Mat4()], ["low", "high"]);
  mesh.update();
  const shape = castingSkin(device, mesh, 0.05),
    points: number[] = [],
    hung: number[] = [];
  shape.getPositions(points);
  shape.getVertexStream(pc.SEMANTIC_BLENDINDICES, hung);
  expect(shape.primitive[0].count).toBeLessThan(mesh.primitive[0].count / 2);
  expect(shape.skin).toBe(mesh.skin);
  for (let i = 0; i < points.length / 3; i++)
    if (Math.abs(points[i * 3 + 1]) > 0.03) expect(hung[i * 4]).toBe(points[i * 3 + 1] > 0 ? 1 : 0);

  const entity = new pc.Entity("body"),
    body = new pc.MeshInstance(mesh, new pc.StandardMaterial(), entity),
    skin = new pc.SkinInstance(mesh.skin!);
  Object.assign(entity, { _enabledInHierarchy: true });
  skin.bones = [new pc.Entity("low"), new pc.Entity("high")];
  body.skinInstance = skin;
  body.castShadow = true;
  body.shadowCascadeMask = 3;
  layer.addShadowCasters([body]);
  castThrough({ graphicsDevice: device, scene } as unknown as pc.AppBase, entity, body, shape);
  expect(layer.shadowCasters).toHaveLength(1);
  const caster = layer.shadowCasters[0],
    seen = { frustum: { containsAabb: () => true } } as unknown as pc.Camera;
  expect([caster.mesh, caster.skinInstance, caster.shadowCascadeMask, body.castShadow]).toEqual([shape, skin, 3, false]);
  expect(caster.isVisibleFunc!(seen)).toBe(true);
  Object.assign(entity, { _enabledInHierarchy: false });
  expect(caster.isVisibleFunc!(seen)).toBe(false);
  entity.fire("destroy", entity);
  expect(layer.shadowCasters).toHaveLength(0);
  // The next body of his kind casts through the same shape.
  expect(shape.vertexBuffer).toBeTruthy();
});

it("casts a thing smaller than a cell as it is, rather than fail on an empty mesh", () => {
  const device = new pc.NullGraphicsDevice(),
    mesh = new pc.Mesh(device);
  mesh.setPositions([0, 0, 0, 0.001, 0, 0, 0, 0.001, 0]);
  mesh.setIndices([0, 1, 2]);
  mesh.setVertexStream(pc.SEMANTIC_BLENDINDICES, Array(12).fill(0), 4, undefined, pc.TYPE_UINT8);
  mesh.setVertexStream(pc.SEMANTIC_BLENDWEIGHT, [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4);
  mesh.update();
  expect(castingSkin(device, mesh, 0.025).primitive[0].count).toBe(3);
});
