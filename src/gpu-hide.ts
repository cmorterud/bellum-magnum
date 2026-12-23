// ?gpuhide=soldiers,terrain: leave whole groups out of the main camera's scene
// pass (shadow passes keep drawing them), so `npm run profile -- --ab
// "gpuhide=soldiers;gpuhide=transparent"` says how much of the GPU's scene
// time each group costs. Profiling only: the picture is wrong on purpose.
//   soldiers     soldier rigs, their batches, stand-ins and fallen bodies
//   terrain      ground blocks
//   scenery      every other opaque draw in the world (batches, props, wire)
//   transparent  every draw in a transparent sub-layer (smoke, fx, water, glass)
//   lines        opaque draws made of lines: wire and cable, the far belts too
//   sky          the sky layer
//   all          nothing at all (what the passes cost with no draws)
import type * as pc from "playcanvas";
import { drawGroupName } from "./engine/render/draw-breakdown";

export type GpuHideGroup = "soldiers" | "terrain" | "scenery" | "lines" | "transparent" | "sky" | "all";
const groups: GpuHideGroup[] = ["soldiers", "terrain", "scenery", "lines", "transparent", "sky", "all"];

export function gpuHideGroups(search = typeof location === "undefined" ? "" : location.search): Set<GpuHideGroup> {
  const raw = new URLSearchParams(search).get("gpuhide") ?? "";
  return new Set(raw.split(",").filter((g): g is GpuHideGroup => (groups as string[]).includes(g)));
}

// The group of one opaque draw, from the names the draw breakdown uses.
export function gpuHideGroupOf(name: string, layerName: string): GpuHideGroup {
  if (/sky/i.test(layerName)) return "sky";
  if (/^(batch: )?soldier|^fallen soldier|^soldier stand-ins/.test(name)) return "soldiers";
  if (/terrain block/.test(name)) return "terrain";
  return "scenery";
}

type Renderer = {
  renderForwardLayer: (camera: pc.Camera, rt: unknown, layer: pc.Layer | null, transparent: boolean, ...rest: unknown[]) => void;
  renderForward: (camera: pc.Camera, rt: unknown, drawCalls: pc.MeshInstance[], ...rest: unknown[]) => void;
};
type Batcher = { _batchList: { meshInstance: pc.MeshInstance | null; origMeshInstances: pc.MeshInstance[] }[] };

export function installGpuHide(app: pc.AppBase, camera: pc.Camera, hide = gpuHideGroups(), names: Set<string> = new Set()) {
  if (!hide.size) return false;
  const renderer = (app as unknown as { renderer: Renderer }).renderer,
    batcher = (app as unknown as { batcher?: Batcher }).batcher;
  const forwardLayer = renderer.renderForwardLayer,
    forward = renderer.renderForward;
  let layerName = "",
    transparent = false,
    batchFor = new WeakMap<pc.MeshInstance, string>(),
    batchList: unknown = undefined,
    batchCount = -1;
  const nameOf = (m: pc.MeshInstance) => {
    const list = batcher?._batchList;
    if (list && (list !== batchList || list.length !== batchCount)) {
      batchList = list;
      batchCount = list.length;
      batchFor = new WeakMap();
      for (const b of list)
        if (b.meshInstance) batchFor.set(b.meshInstance, `batch: ${drawGroupName(b.origMeshInstances[0]?.node ?? null, app.root)}`);
    }
    return batchFor.get(m) ?? drawGroupName(m.node, app.root);
  };
  const keep = (m: pc.MeshInstance) => {
    if (hide.has("all")) return false;
    if (transparent) return !hide.has("transparent");
    // Every primitive between points (0) and triangles (4) is a kind of line.
    const kind = m.mesh?.primitive[0].type ?? 4;
    if (hide.has("lines") && kind > 0 && kind < 4) return false;
    const name = nameOf(m);
    return !names.has(name) && !hide.has(gpuHideGroupOf(name, layerName));
  };
  renderer.renderForwardLayer = function (cam, rt, layer, isTransparent, ...rest) {
    layerName = layer?.name ?? "";
    transparent = !!isTransparent;
    return forwardLayer.call(this, cam, rt, layer, isTransparent, ...rest);
  };
  renderer.renderForward = function (cam, rt, drawCalls, ...rest) {
    const list = cam === camera ? drawCalls.filter(keep) : drawCalls;
    return forward.call(this, cam, rt, list, ...rest);
  };
  return true;
}

// The same as a switch: leaves out what was last given, nothing for []. Besides
// the groups above it takes the names the draw breakdown gives.
export function gpuHideSwitch(app: pc.AppBase, camera: pc.Camera) {
  const hidden = new Set<GpuHideGroup>(["all"]),
    names = new Set<string>();
  installGpuHide(app, camera, hidden, names);
  hidden.clear();
  return (leave: string[]) => {
    hidden.clear();
    names.clear();
    for (const g of leave) (groups as string[]).includes(g) ? hidden.add(g as GpuHideGroup) : names.add(g);
  };
}
