import * as pc from "playcanvas";
import { expect, test } from "vitest";
import { modelScene } from "../tools/model-scene";
import { runtimeMap, type Destructible } from "./destruction";
import { applyWorldChange } from "./render/destruction";
import { relightRooms } from "./render/relight";
import { relightRules } from "./render/shared";
import { kitVillage as villageMap } from "./kit-village.fixture";

// One shell used to bake every piece of the house it listed in its own frame,
// though most of them only stood in a room that got lighter.
test("a shell rebuilds the pieces it damaged; the rest of the house is lit again after a pause", () => {
  const { r, destroy } = modelScene();
  const map = runtimeMap(villageMap);
  const kit = map.buildings!.find((b) => b.kit)!;
  // A few dozen of its pieces are enough; walls let daylight in.
  const pieces = Object.values(map.destruction!.objects)
    .filter((o) => o.original.architecture?.building === kit.id && !o.original.architecture.roofPitch)
    .sort((a, b) => Number(b.original.architecture!.part === "wall") - Number(a.original.architecture!.part === "wall"))
    .slice(0, 30);
  const batches: number[] = [];
  Object.assign(r, {
    map,
    mapRoot: r.app.root,
    objectVisuals: new Map(),
    objectStates: new Map(),
    terrainWork: new Set(),
    fallingTrees: [],
    boardVisuals: [],
    groundDecor: [],
    relightDue: new Map(),
    relightQueue: [],
    roomRelights: 0,
    activeGame: { tick: 100 },
    queueWorldBatch: (id: number) => batches.push(id),
    // Painting the real walls and floors takes seconds, and nothing here looks at them.
    surfaceMaterial: () => new pc.StandardMaterial(),
  });
  for (const o of pieces) r.buildDestructible(o);
  const drawn = () => new Map<string, pc.Entity>(r.objectVisuals);
  const before = drawn();

  const wall = pieces.find((o) => o.original.architecture!.part === "wall" && o.original.architecture!.level === 0)!;
  wall.stage = 2;
  const change = { kind: "artillery", at: { x: 0, y: 0, z: 0 }, objects: pieces.map((o) => ({ id: o.id, stage: o.stage })), patches: [] };
  applyWorldChange(r, change as never);
  const changed = (was: Map<string, pc.Entity>) => pieces.filter((o: Destructible) => r.objectVisuals.get(o.id) !== was.get(o.id));
  expect(changed(before).map((o) => o.id)).toEqual([wall.id]);
  expect(batches).toHaveLength(1);

  relightRooms(r, 100 + relightRules.settleTicks - 1);
  expect(changed(before)).toHaveLength(1);
  let frames = 0;
  do relightRooms(r, 100 + relightRules.settleTicks);
  while (r.relightQueue.length && ++frames < 1000);
  // Every piece still standing has the new light, painted onto the meshes it
  // had, and nothing is left to do.
  expect(changed(before)).toHaveLength(1);
  expect(r.roomRelights).toBeGreaterThan(20);
  const lit = drawn();
  for (const o of pieces) if (o !== wall) expect(r.buildDestructible(o)).toBe(false);
  expect(changed(lit)).toHaveLength(0);
  // It is what building them anew in that light would have made.
  const look = () =>
    pieces.map((o) =>
      ((r.objectVisuals.get(o.id)?.findComponents("render") ?? []) as pc.RenderComponent[])
        .filter((render) => render.enabled)
        .flatMap(({ meshInstances: [{ mesh }] }) => {
          const colors: number[] = [];
          mesh!.getColors(colors);
          return colors;
        }),
    );
  const painted = look();
  expect(painted.flat().length).toBeGreaterThan(1000);
  for (const o of pieces) if (o !== wall) r.objectStates.set(o.id, "");
  for (const map of [r.architecturalModels, r.pieceModelKeys, r.kitMeshes]) map.clear();
  for (const o of pieces) if (o !== wall) expect(r.buildDestructible(o)).toBe(true);
  expect(look()).toEqual(painted);
  destroy();
});
