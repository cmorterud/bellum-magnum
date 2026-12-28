import * as pc from "playcanvas";
import { expect, test } from "vitest";
import { modelScene } from "../tools/model-scene";
import { runtimeMap } from "./destruction";
import { TintFolding } from "./engine/render/tint-folding";
import { testYard } from "./map";
import { villageMap } from "./village-map";
import { warmBreakage } from "./render/destruction";

// The first tree to fall on Verdun and Nimy built a shader mid-battle: it had
// left a batch with its folded tint, and it cast a shadow near the player.
test("the warm-up shows a falling tree's own and folded materials near the camera, then clears them", () => {
  const { r, destroy } = modelScene();
  r.tintFolding = new TintFolding(r.app.graphicsDevice);
  Object.assign(r, { objectVisuals: new Map(), objectStates: new Map(), mapRoot: r.app.root });
  r.map = runtimeMap({
    ...testYard,
    boxes: [{ id: "far-tree", kind: "tree", x: 90, z: -60, w: 0.4, d: 0.4, h: 8, baseY: 2, treeStyle: "bare" }],
  });
  const at = new pc.Vec3(5, 3, 7),
    clear = warmBreakage(r, at);
  const limbs = [...r.objectVisuals.values()]
    .flatMap((root) => root.findComponents("render") as pc.RenderComponent[])
    .filter((c) => c.entity.name === "fine branching limbs");
  const folded = r.tintFolding.familyMaterial("wind-bark");
  expect(limbs.map((c) => c.meshInstances[0].material === folded).sort()).toEqual([false, true]);
  for (const c of limbs) expect(c.entity.getPosition().distance(at)).toBeLessThan(0.01);
  clear();
  expect(r.objectVisuals.size).toBe(0);
  r.tintFolding.destroy();
  destroy();
});

// The railway bridge at Nimy came down with its sandbags, whose shader was then built mid-battle.
test("the warm-up shows a sandbag that falls with the map's great moment, and no other", () => {
  const { r, destroy } = modelScene();
  Object.assign(r, { objectVisuals: new Map(), objectStates: new Map(), mapRoot: r.app.root });
  const bag = { kind: "sandbag" as const, x: 40, z: 9, w: 2, d: 0.6, h: 0.9 };
  r.map = runtimeMap({
    ...testYard,
    boxes: [
      { ...bag, id: "bridge-bags" },
      { ...bag, id: "other-bags", z: 30 },
    ],
  });
  const shown = () => {
    const clear = warmBreakage(r, new pc.Vec3()),
      ids = [...r.objectVisuals.keys()];
    clear();
    return ids;
  };
  expect(shown()).toEqual([]);
  r.map.moment = { ...villageMap.moment!, pieces: "bridge-" };
  expect(shown()).toEqual(expect.arrayContaining(["warm-up-sandbag-bridge-bags"]));
  expect(shown().some((id) => id.includes("other"))).toBe(false);
  destroy();
});
