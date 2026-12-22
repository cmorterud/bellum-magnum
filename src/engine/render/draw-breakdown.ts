// ?profile: where one frame's draw calls and triangles go, by what draws
// them (sectorProfile.breakdown(), `npm run profile` writes it per scenario).
// It wraps the renderer's per-draw matrix upload for one frame, which both
// the scene passes and the shadow passes call once per mesh instance drawn,
// and groups the draws by the scenery or rig they belong to.
import type * as pc from "playcanvas";
import { joinedCorners } from "./draw-runs";

export type DrawGroup = { name: string; draws: number; instances: number; triangles: number; shadowDraws: number; shadowTriangles: number };

type Internals = {
  renderer: {
    setMeshInstanceMatrices: (m: pc.MeshInstance, normal?: boolean) => void;
    shadowRenderer?: { submitCasters: (...a: unknown[]) => void };
  };
  batcher: { _batchList: { meshInstance: pc.MeshInstance | null; origMeshInstances: pc.MeshInstance[] }[] };
};

const clean = (name: string) => name.replace(/[0-9]+/g, "#");

// The group a drawn mesh instance belongs to: its top-level node under the
// scene root and its own node name, with numbers folded.
export function drawGroupName(node: pc.GraphNode | null, root: pc.GraphNode | null) {
  if (!node) return "?";
  let top = node;
  while (top.parent && top.parent !== root && top.parent.parent) top = top.parent;
  return top === node ? clean(node.name) : `${clean(top.name)} / ${clean(node.name)}`;
}

const trianglesOf = (m: pc.MeshInstance) => {
  const p = m.mesh?.primitive?.[m.renderStyle ?? 0];
  if (!p) return 0;
  // Drawn in stretches picked for each camera (src/engine/render/moving-casters.ts): their average.
  const picked = [
      ...((m as unknown as { drawCommands?: Map<number, { count: number; impl: { glCounts?: Int32Array } }> }).drawCommands?.values() ??
        []),
    ],
    count =
      joinedCorners(m) ??
      (picked.length
        ? picked.reduce((sum, c) => sum + (c.impl.glCounts?.subarray(0, c.count).reduce((a, b) => a + b, 0) ?? 0), 0) / picked.length
        : p.count);
  const n = count / (p.type === 4 ? 3 : p.type === 5 || p.type === 6 ? 1 : 2),
    instances = m.instancingData ? m.instancingData.count : 1;
  return Math.round(n * Math.max(0, instances));
};

// Records the next frame. Resolves with the groups, largest triangle count
// first, once that frame has been drawn.
export function recordDrawBreakdown(
  app: pc.AppBase,
  root: pc.GraphNode | null,
): Promise<{ groups: DrawGroup[]; total: DrawGroup; shadowPasses: number[] }> {
  const internals = app as unknown as Internals,
    renderer = internals.renderer,
    shadows = renderer.shadowRenderer;
  const batchNames = new Map<pc.MeshInstance, string>();
  for (const b of internals.batcher?._batchList ?? []) {
    if (!b.meshInstance) continue;
    const parts = new Map<string, number>();
    for (const o of b.origMeshInstances) {
      const k = drawGroupName(o.node, root);
      parts.set(k, (parts.get(k) ?? 0) + 1);
    }
    batchNames.set(b.meshInstance, `batch: ${[...parts].sort((x, y) => y[1] - x[1])[0]?.[0] ?? "?"}`);
  }
  const groups = new Map<string, DrawGroup>();
  let inShadow = false;
  // Shadow draws per caster submission: one per cascade (or light face) drawn.
  const shadowPasses: number[] = [];
  const setMatrices = renderer.setMeshInstanceMatrices,
    submit = shadows?.submitCasters;
  renderer.setMeshInstanceMatrices = function (m, normal) {
    const name = batchNames.get(m) ?? drawGroupName(m.node, root);
    let g = groups.get(name);
    if (!g) groups.set(name, (g = { name, draws: 0, instances: 0, triangles: 0, shadowDraws: 0, shadowTriangles: 0 }));
    const t = trianglesOf(m);
    if (inShadow) {
      shadowPasses[shadowPasses.length - 1]++;
      g.shadowDraws++;
      g.shadowTriangles += t;
    } else {
      g.draws++;
      g.instances += m.instancingData ? Math.max(0, m.instancingData.count) : 1;
      g.triangles += t;
    }
    return setMatrices.call(this, m, normal);
  };
  if (shadows && submit)
    shadows.submitCasters = function (...a: unknown[]) {
      inShadow = true;
      shadowPasses.push(0);
      try {
        return submit.apply(this, a);
      } finally {
        inShadow = false;
      }
    };
  return new Promise((resolve) => {
    app.once("postrender", () => {
      renderer.setMeshInstanceMatrices = setMatrices;
      if (shadows && submit) shadows.submitCasters = submit;
      const list = [...groups.values()].sort((a, b) => b.triangles + b.shadowTriangles - a.triangles - a.shadowTriangles);
      const total = list.reduce(
        (s, g) => ({
          name: "total",
          draws: s.draws + g.draws,
          instances: s.instances + g.instances,
          triangles: s.triangles + g.triangles,
          shadowDraws: s.shadowDraws + g.shadowDraws,
          shadowTriangles: s.shadowTriangles + g.shadowTriangles,
        }),
        { name: "total", draws: 0, instances: 0, triangles: 0, shadowDraws: 0, shadowTriangles: 0 },
      );
      resolve({ groups: list, total, shadowPasses });
    });
    app.renderNextFrame = true;
  });
}
