import { expect, test } from "vitest";
import * as pc from "playcanvas";
import { modelScene } from "../tools/model-scene";
import { idle } from "./command";
import { factions } from "./loadouts";
import { refitSoldier } from "./render/soldier-build";
import type { Soldier } from "./sim-types";

// The player's soldier draws in a batch with every other soldier. Making that
// batch again froze the game for 100 to 300 ms at each weapon change.
function batched(p: Soldier) {
  const scene = modelScene("french"),
    { r } = scene,
    batcher = new pc.BatchManager(r.app.graphicsDevice, r.app.root, r.app.scene);
  r.app._batcher = batcher;
  r.actorBatches = [batcher.addGroup("soldiers", true, 200).id];
  r.weaponBatches = [batcher.addGroup("weapons", true, 200).id];
  r.takenBatches = [batcher.addGroup("taken", true, 200).id];
  let made: (number[] | undefined)[] = [];
  const dirty = (batcher as unknown as { _dirtyGroups: number[] })._dirtyGroups;
  batcher.generate = (groups) => {
    made.push(groups);
    dirty.length = 0;
  };
  r.people[0].destroy();
  r.people = [];
  r.soldiers = [];
  r.batchGroup = r.actorBatches[0];
  r.createSoldier(p);
  r.batchGroup = -1;
  batcher.generate();
  r.createFirstPersonRig(p.faction);
  made = [];
  return { ...scene, dirty, made: () => made };
}
const view = (r: { firstPersonRig: { root: pc.Entity } }) =>
  (r.firstPersonRig.root.findComponents("render") as pc.RenderComponent[])
    .map((c) => {
      const mesh = c.meshInstances[0]?.mesh;
      return [c.entity.name, mesh?.vertexBuffer?.numVertices, ...[...c.entity.getWorldTransform().data].map((v) => +v.toFixed(4))].join(
        " ",
      );
    })
    .sort();

test("the player changes weapon without any soldier batch being made again, and holds it like one built with it", () => {
  const rifleman = modelScene("french").p;
  rifleman.command = { ...idle(), firstPerson: true };
  const pistolman = { ...rifleman, weapon: "pistol" as const, weaponId: factions.french.pistol } as Soldier;
  const draw = (r: ReturnType<typeof batched>["r"], p: Soldier, from: number) => {
    for (let tick = from; tick < from + 10; tick++) {
      r.animateSoldier(p, 0, 0, 1 / 60, tick);
      r.drawFirstPerson(p, tick, 1 / 60);
    }
  };
  const swaps = [
    [pistolman, 200],
    [rifleman, 300],
  ] as const;
  const built = swaps.map(([p, tick]) => {
    const scene = batched(p);
    try {
      draw(scene.r, p, tick);
      return view(scene.r);
    } finally {
      scene.destroy();
    }
  });
  const swapped = batched(rifleman);
  try {
    // Building the view from the soldier leaves the batches alone too.
    expect(swapped.dirty).toEqual([]);
    draw(swapped.r, rifleman, 100);
    for (const [i, [p, tick]] of swaps.entries()) {
      swapped.r.swapWeapon(p);
      swapped.r.createFirstPersonRig(p.faction);
      expect(swapped.made()).toEqual([]);
      expect(swapped.dirty).toEqual([]);
      draw(swapped.r, p, tick);
      expect(view(swapped.r)).toEqual(built[i]);
    }
  } finally {
    swapped.destroy();
  }
}, 30_000);

// A rifleman who took a fallen man's machine gun was dressed again as a
// gunner, which made the batch of every soldier again (0.15 to 0.25 s).
test("a rifleman who takes up a machine gun keeps the kit he wears until his next life", () => {
  const rifleman = { ...modelScene("french").p, loadout: "rifleman" as const, scavenged: false } as Soldier,
    gunner = { ...rifleman, loadout: "support" as const, weapon: "machineGun" as const, weaponId: factions.french.support! },
    { r, made, dirty, destroy } = batched(rifleman),
    all = [r.actorBatches[0], r.weaponBatches[0]],
    model = r.people[0];
  const worn = () => r.soldiers[0].upper.tags.list().find((t: string) => t.startsWith("model-near:"));
  try {
    r.actorKits = new Map();
    refitSoldier(r, rifleman, rifleman);
    const kit = worn();
    refitSoldier(r, { ...gunner, scavenged: true }, { ...gunner, scavenged: true });
    expect(r.soldiers[0].weaponKey).toContain("machineGun");
    expect(r.people[0]).toBe(model);
    expect(worn()).toBe(kit);
    expect(made()).toEqual([r.takenBatches]);
    // Back to his own weapon and to the gun again: both were set aside.
    for (const p of [rifleman, { ...gunner, scavenged: true }]) refitSoldier(r, p, p);
    // Others he takes push out only the guns he took before.
    for (const weaponId of [factions.british.support!, factions.german.support!, factions.british.support!])
      refitSoldier(r, { ...gunner, weaponId, scavenged: true }, { ...gunner, weaponId, scavenged: true });
    expect(new Set(made().flat())).toEqual(new Set(r.takenBatches));
    expect(dirty).not.toContain(r.weaponBatches[0]);
    expect(r.soldiers[0].spareWeapons.size).toBe(3);
    // Sent out as a gunner, he is dressed as one.
    refitSoldier(r, gunner, gunner);
    expect(r.people[0]).not.toBe(model);
    expect(worn()).toContain("-gunner-");
    expect(made().at(-1)).toEqual(all);
  } finally {
    destroy();
  }
}, 30_000);
