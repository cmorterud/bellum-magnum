import * as pc from "playcanvas";
import { isShared } from "./buffer-pages";

// Batches of one material whose triangles lie in one buffer (buffer-pages.ts)
// go out as one draw of many stretches. The engine still culls and sorts each
// batch by itself, for the view and for every shadow cascade; only then are
// those that came through joined, so the same triangles are drawn in the same
// shaders. Opaque ones only: they may be drawn in any order.

type Instance = pc.MeshInstance;
type Hidden = { _shaderDefs: number; drawCommands: unknown; parameters: Map<string, unknown> };
type Commands = {
  impl: { add(i: number, count: number, instances: number, from: number): void };
  maxCount: number;
  update(n: number): void;
};
type Calls = { drawCalls: Instance[]; isNewMaterial: boolean[]; shaderInstances: unknown[] };
type Forward = (camera: pc.Camera, calls: Calls, pass: number, callback: unknown, flip: boolean) => void;
type Submit = (casters: Instance[], light: unknown, camera: pc.Camera) => void;
type Internals = { renderer: { renderForwardInternal: Forward; shadowRenderer: { submitCasters: Submit } } };

// What each joined draw stands for, while it is drawn.
const joined = new Map<pc.MeshInstance, Commands>();
/** The triangle corners a joined draw sends, for the profiler; undefined for any other. */
export function joinedCorners(mi: pc.MeshInstance) {
  const run = joined.get(mi) as unknown as { count: number; impl: { glCounts?: Int32Array } } | undefined;
  return run?.impl.glCounts?.subarray(0, run.count).reduce((a, b) => a + b, 0);
}

const hidden = (mi: Instance) => mi as unknown as Hidden;
const joins = (mi: Instance) =>
  mi.renderStyle === 0 &&
  !!mi.mesh?.primitive[0].indexed &&
  isShared(mi.mesh.vertexBuffer) &&
  !hidden(mi).parameters.size &&
  !hidden(mi).drawCommands &&
  !mi.stencilFront &&
  !mi.stencilBack &&
  mi.material!.blendType === pc.BLEND_NONE;
const together = (a: Instance, b: Instance) =>
  a.mesh!.vertexBuffer === b.mesh!.vertexBuffer &&
  // Coarse shadows have triangles of their own (coarse-casters.ts).
  a.mesh!.indexBuffer[0] === b.mesh!.indexBuffer[0] &&
  a.node === b.node &&
  hidden(a)._shaderDefs === hidden(b)._shaderDefs &&
  a.flipFacesFactor === b.flipFacesFactor;

export function installDrawRuns(app: pc.AppBase) {
  const { renderer } = app as unknown as Internals,
    { renderForwardInternal } = renderer,
    { submitCasters } = renderer.shadowRenderer,
    prototype = pc.MeshInstance.prototype as unknown as { getDrawCommands(camera: pc.Camera): unknown },
    { getDrawCommands } = prototype,
    pool: Commands[] = [],
    // For making lists of stretches: the engine gives them out for a mesh instance only.
    maker = new pc.MeshInstance(new pc.Mesh(app.graphicsDevice), new pc.StandardMaterial(), new pc.GraphNode());
  maker.mesh!.indexBuffer[0] = new pc.IndexBuffer(app.graphicsDevice, pc.INDEXFORMAT_UINT32, 1);
  prototype.getDrawCommands = function (this: pc.MeshInstance, camera) {
    return (joined.size && joined.get(this)) || getDrawCommands.call(this, camera);
  };

  // The heads of the material in hand, and what lies with each.
  const heads: Instance[] = [],
    members: Instance[][] = [];
  let open = 0,
    used = 0;
  const lists: Instance[][] = [];
  // True if it goes out with one already sent.
  const absorbed = (mi: Instance) => {
    if (!joins(mi)) return false;
    for (let i = 0; i < open; i++)
      if (together(heads[i], mi)) {
        members[i].push(mi);
        return true;
      }
    heads[open] = mi;
    const list = (lists[open] ??= []);
    list.length = 0;
    list.push(mi);
    members[open++] = list;
    return false;
  };
  const close = () => {
    for (let i = 0; i < open; i++) {
      const list = members[i];
      if (list.length > 1) joined.set(heads[i], stretches(list));
    }
    open = 0;
  };
  const stretches = (list: Instance[]) => {
    const run = commandsFor(used++, list.length);
    list.forEach((mi, i) => {
      const { base, count } = mi.mesh!.primitive[0];
      run.impl.add(i, count, 1, base);
    });
    run.update(list.length);
    return run;
  };
  const commandsFor = (index: number, most: number): Commands => {
    const have = pool[index];
    if (have && have.maxCount >= most) return have;
    // In steps, so a longer run rarely means a new list.
    return (pool[index] = (maker as unknown as { setMultiDraw(c: { camera: { id: number } }, most: number): Commands }).setMultiDraw(
      { camera: { id: index } },
      Math.ceil(most / 32) * 32,
    ));
  };
  const reset = () => {
    joined.clear();
    used = 0;
  };

  const calls: Calls = { drawCalls: [], isNewMaterial: [], shaderInstances: [] };
  renderer.renderForwardInternal = function (camera, all, pass, callback, flip) {
    if (callback) return renderForwardInternal.call(this, camera, all, pass, callback, flip);
    calls.drawCalls.length = calls.isNewMaterial.length = calls.shaderInstances.length = 0;
    for (let i = 0; i < all.drawCalls.length; i++) {
      if (all.isNewMaterial[i]) close();
      if (absorbed(all.drawCalls[i])) continue;
      calls.drawCalls.push(all.drawCalls[i]);
      calls.isNewMaterial.push(all.isNewMaterial[i]);
      calls.shaderInstances.push(all.shaderInstances[i]);
    }
    close();
    renderForwardInternal.call(this, camera, calls, pass, callback, flip);
    reset();
  };

  const casters: Instance[] = [];
  renderer.shadowRenderer.submitCasters = function (all, light, camera) {
    casters.length = 0;
    let material: pc.Material | null = null;
    for (const mi of all) {
      if (mi.material !== material) {
        close();
        material = mi.material;
      }
      if (!mi.material || !absorbed(mi)) casters.push(mi);
    }
    close();
    submitCasters.call(this, casters, light, camera);
    reset();
  };
}
