import * as pc from "playcanvas";
import { stream } from "./moving-casters";
import { plainCaster } from "./shadow-proxies";
import { leaveOutPartUnder } from "./too-small";

// A thing of many rigid parts that turn and slide on each other, such as a
// tank's guns or a field gun, drawn as one mesh a material instead of one a
// part, and as a single mesh in the shadow maps, which only need its shape.
// Each part cost a draw in the picture and another in every shadow map: the
// field guns and tanks in view made some 150 of Spring Offensive's 520 draws a
// frame (2026-12-28). The parts keep their nodes and are posed as before; the
// engine's batcher takes each one's place from its node.

type Skin = pc.SkinInstance & {
  bones: pc.GraphNode[];
  constructor: new (device: pc.GraphicsDevice, bones: pc.GraphNode[], root: pc.GraphNode) => Skin;
};
type Drawn = pc.MeshInstance & { mesh: pc.Mesh };
export type Together = {
  /** Gives the parts back to be drawn one by one, to be painted anew. Destroying the root does the rest by itself. */
  apart(): void;
};

let made = 0;

/** `renders` are the parts below `root`, all of them in their places. They are drawn together from here on. */
export function drawTogether(app: pc.AppBase, root: pc.Entity, renders: readonly pc.RenderComponent[]): Together {
  const batcher = app.batcher!;
  // A group no other thing joins, so this one can be painted anew or go without touching the rest.
  const group = batcher.addGroup(`${root.name} ${++made}`, true, 200)!;
  for (const render of renders) render.batchGroupId = group.id;
  // Now rather than in the next frame, so it is part of what builds the thing.
  batcher.generate([group.id]);
  const { _batchList } = batcher as unknown as {
      _batchList: { batchGroupId: number; meshInstance: pc.MeshInstance | null; origMeshInstances: pc.MeshInstance[] }[];
    },
    drawn = _batchList.flatMap((b) => (b.batchGroupId === group.id && b.meshInstance?.mesh ? [b.meshInstance as Drawn] : [])),
    caster = shareSkin(app, drawn) && shadowOf(app, drawn),
    layers = group.layers.flatMap((id) => app.scene.layers.getLayerById(id) ?? []);
  // The breech lever of a gun across the field is no draw.
  for (const { batchGroupId, meshInstance, origMeshInstances: parts } of _batchList) {
    if (batchGroupId !== group.id || !meshInstance) continue;
    const bounds = parts[0].aabb.clone();
    for (const part of parts) bounds.add(part.aabb);
    leaveOutPartUnder(meshInstance, root, bounds.halfExtents.length(), 3);
  }
  if (caster) for (const layer of layers) layer.addShadowCasters([caster]);

  let together = true;
  const end = () => {
    together = false;
    root.off("destroy", end);
    if (caster) {
      for (const layer of layers) layer.removeShadowCasters([caster]);
      // The bones are the batches' own, and go with them.
      caster.skinInstance = null as unknown as pc.SkinInstance;
      caster.destroy();
    }
    // The engine looks for the group's parts through every node of the scene, 10 ms a time on a big battlefield. They are all below `root`.
    const search = batcher as unknown as { rootNode: pc.GraphNode },
      { rootNode } = search;
    search.rootNode = root;
    batcher.removeGroup(group.id);
    search.rootNode = rootNode;
  };
  root.once("destroy", end);
  return {
    apart() {
      if (!together) return;
      for (const render of renders) render.batchGroupId = -1;
      end();
    },
  };
}

// One set of bones for all the meshes, sent to the graphics chip once a frame rather than once a mesh.
function shareSkin(app: pc.AppBase, drawn: Drawn[]) {
  if (drawn.length < 2 || !drawn.every((m) => stream(m.mesh, pc.SEMANTIC_BLENDINDICES, 1) && stream(m.mesh, pc.SEMANTIC_POSITION, 3)))
    return false;
  const own = drawn.map((m) => m.skinInstance as Skin);
  let before = 0;
  for (const [i, { mesh }] of drawn.entries()) {
    if (before) {
      const bone = stream(mesh, pc.SEMANTIC_BLENDINDICES, 1)!,
        numbers = new Float32Array(mesh.vertexBuffer.lock() as ArrayBuffer);
      for (let v = bone.at; v < numbers.length; v += bone.stride) numbers[v] += before;
      mesh.vertexBuffer.unlock();
    }
    before += own[i].bones.length;
  }
  const shared = new own[0].constructor(
    app.graphicsDevice,
    own.flatMap((s) => s.bones),
    app.root,
  );
  for (const instance of drawn) instance.skinInstance = shared;
  for (const skin of own) skin.destroy();
  return true;
}

// The shapes of all the meshes that cast a plain shadow, for the shadow maps alone.
function shadowOf(app: pc.AppBase, drawn: Drawn[]) {
  const sources = drawn.filter((m) => plainCaster(m) && m.shadowCascadeMask === drawn[0].shadowCascadeMask);
  if (sources.length < 2) return undefined;
  const points: number[] = [],
    indices: number[] = [];
  for (const { mesh } of sources) {
    const numbers = new Float32Array(mesh.vertexBuffer.lock() as ArrayBuffer),
      place = stream(mesh, pc.SEMANTIC_POSITION, 3)!,
      bone = stream(mesh, pc.SEMANTIC_BLENDINDICES, 1)!,
      first = points.length / 4,
      own: number[] = [];
    for (let v = 0; v < mesh.vertexBuffer.numVertices; v++) {
      const p = place.at + v * place.stride;
      points.push(numbers[p], numbers[p + 1], numbers[p + 2], numbers[bone.at + v * bone.stride]);
    }
    mesh.getIndices(own);
    for (const i of own) indices.push(first + i);
  }
  const mesh = new pc.Mesh(app.graphicsDevice);
  mesh.setVertexStream(
    pc.SEMANTIC_POSITION,
    points.filter((_, i) => i % 4 < 3),
    3,
  );
  mesh.setVertexStream(
    pc.SEMANTIC_BLENDINDICES,
    points.filter((_, i) => i % 4 === 3),
    1,
    undefined,
    pc.TYPE_FLOAT32,
  );
  mesh.setIndices(indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES, false);
  const caster = new pc.MeshInstance(mesh, casterMaterial(), new pc.GraphNode("drawn together"));
  caster.batching = true;
  caster.skinInstance = drawn[0].skinInstance;
  caster.castShadow = true;
  caster.receiveShadow = false;
  caster.shadowCascadeMask = drawn[0].shadowCascadeMask;
  for (const source of sources) source.castShadow = false;
  // As far as the batches reach, which the batcher measures.
  (caster as unknown as { _updateAabbFunc(box: pc.BoundingBox): pc.BoundingBox })._updateAabbFunc = (box) => {
    box.copy(sources[0].aabb);
    for (let i = 1; i < sources.length; i++) box.add(sources[i].aabb);
    return box;
  };
  return caster;
}

let plain: pc.StandardMaterial | undefined;
function casterMaterial() {
  if (plain) return plain;
  plain = new pc.StandardMaterial();
  // Some plates have no thickness. What faces the sun is nearest to it either way.
  plain.cull = pc.CULLFACE_NONE;
  plain.update();
  return plain;
}
