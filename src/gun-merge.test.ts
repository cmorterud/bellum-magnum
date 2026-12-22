import * as pc from "playcanvas";
import { expect, test } from "vitest";
import { modelScene } from "../tools/model-scene";
import { TintFolding } from "./engine/render/tint-folding";
import { emplacementParts, mergeGunParts } from "./render/emplacements";
import type { EmplacementMesh } from "./render/shared";

type Triangle = { colour: string; at: number[] };

// Every triangle drawn, in the world, with the linear colour or the material it takes.
function triangles(gun: EmplacementMesh, folded: pc.Material) {
  const list: Triangle[] = [],
    v = new pc.Vec3();
  let draws = 0;
  for (const render of gun.root.findComponents("render") as pc.RenderComponent[]) {
    if (render.entity === gun.glow) continue;
    for (const mi of render.meshInstances) {
      draws++;
      const at: number[] = [],
        index: number[] = [],
        tint: number[] = [],
        world = mi.node.getWorldTransform(),
        m = mi.material as pc.StandardMaterial;
      mi.mesh!.getPositions(at);
      mi.mesh!.getIndices(index);
      if (m === folded) mi.mesh!.getColors(tint);
      const own = [m.diffuse.r, m.diffuse.g, m.diffuse.b].map((c) => c ** 2.2);
      const colour = (i: number) =>
        m === folded || m.name === "flat"
          ? (tint.length ? tint.slice(i * 4, i * 4 + 3) : own).map((c) => Math.fround(c).toFixed(5)).join(",")
          : `material ${m.id}`;
      for (let i = 0; i < index.length; i += 3) {
        const corners = [0, 1, 2].flatMap((k) => {
          const c = index[i + k] * 3;
          world.transformPoint(v.set(at[c], at[c + 1], at[c + 2]), v);
          return [v.x, v.y, v.z];
        });
        list.push({ colour: colour(index[i]), at: corners });
      }
    }
  }
  return { draws, list };
}

// How many of `a` have no triangle of their own in `b`, to a hundredth of a millimetre.
function missing(a: Triangle[], b: Triangle[]) {
  const left = new Map<string, Triangle[]>();
  for (const t of b) left.has(t.colour) ? left.get(t.colour)!.push(t) : left.set(t.colour, [t]);
  return a.filter((t) => {
    const near = left.get(t.colour) ?? [],
      i = near.findIndex((o) => o.at.every((n, k) => Math.abs(n - t.at[k]) < 1e-5));
    if (i >= 0) near.splice(i, 1);
    return i < 0;
  }).length;
}

test.each(["Vickers", "MG 08", "Hotchkiss M1914", "Garland trench mortar", "Granatenwerfer 16"])(
  "%s draws the same triangles and colours in a few meshes, and its joints still move them",
  (name) => {
    const { r, destroy } = modelScene();
    r.tintFolding = new TintFolding(r.app.graphicsDevice);
    r.weaponTemplates = new Map();
    const pose = (gun: EmplacementMesh) => {
      gun.root.setPosition(3, 1, -2);
      gun.yaw.setLocalEulerAngles(0, 20, 0);
      gun.barrel.setLocalEulerAngles(-8, 0, 0);
      gun.slide.setLocalPosition(0, 0, 0.05);
    };
    const apart = emplacementParts(r, name);
    for (const [key, m] of r.materials) if (key.startsWith("#")) m.name = "flat";
    pose(apart);
    const folded = r.tintFolding.familyMaterial("flat"),
      before = triangles(apart, folded);
    // The first of a kind is baked; the second takes the same meshes.
    for (let i = 0; i < 2; i++) {
      const gun = mergeGunParts(r, emplacementParts(r, name));
      pose(gun);
      const after = triangles(gun, folded);
      expect(after.list).toHaveLength(before.list.length);
      expect(missing(before.list, after.list)).toBe(0);
      expect(after.draws).toBeLessThanOrEqual(8);
      expect(after.draws).toBeLessThan(before.draws / 2);
      gun.root.destroy();
    }
    r.tintFolding.destroy();
    destroy();
  },
);
