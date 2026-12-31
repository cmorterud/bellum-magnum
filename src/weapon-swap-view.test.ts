import { expect, test } from "vitest";
import * as pc from "playcanvas";
import { modelScene } from "../tools/model-scene";
import { idle } from "./command";
import { factions } from "./loadouts";
import { leanToggle } from "./render/first-person";
import { refitSoldier } from "./render/change-clothes";
import type { Soldier } from "./sim-types";

// The player's soldier draws in a batch with every other soldier. Making that
// batch again froze the game for 100 to 300 ms at each weapon change.
function batched(p: Soldier, players = true) {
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
  // Someone else's soldier, as every bot is.
  if (!players) r.activeGame = { localPlayerId: 7 };
  r.batchGroup = r.actorBatches[0];
  r.createSoldier(p);
  r.batchGroup = -1;
  batcher.generate();
  if (players) r.createFirstPersonRig(p.faction);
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
    // In a group of his own: what he had on stays in the batch of all.
    expect(made().at(-1)).toEqual(r.takenBatches);
    for (const id of all) expect(dirty).not.toContain(id);
  } finally {
    destroy();
  }
}, 30_000);

// Each time a bot spy changed clothes the batch of all 80 soldiers was made again: 100 to 200 ms, five
// times in three minutes of Mons (2026-12-31).
test("a spy's coat is put on and taken off without the soldiers' batch being made again", () => {
  const spy = {
      ...modelScene("british").p,
      loadout: "spy" as const,
      weapon: "pistol" as const,
      weaponId: factions.british.pistol,
    } as Soldier,
    coated = { ...spy, faction: "german" as const, coat: { own: "british" as const, at: 0 } } as Soldier,
    rifleman = { ...spy, loadout: "rifleman" as const, weapon: "serviceRifle" as const, weaponId: factions.british.rifle } as Soldier,
    parts = (root: pc.Entity) =>
      (root.findComponents("render") as pc.RenderComponent[])
        .filter((c) => c.entity.enabled)
        .map((c) => `${c.entity.name} ${c.meshInstances[0]?.mesh?.vertexBuffer?.numVertices} ${c.batchGroupId >= 0}`)
        .sort();
  const scene = batched(rifleman, false),
    { r, made, dirty } = scene,
    [own] = r.people as pc.Entity[];
  Object.assign(r, { drawCount: 0, actorKits: new Map() });
  /** Frames until he has changed. */
  const change = (p: Soldier) => {
    for (let frame = 1; frame < 40; frame++) {
      const before = r.people[0];
      r.drawCount++;
      const waiting = refitSoldier(r, p, p);
      expect(dirty).toEqual([]);
      if (r.people[0] !== before) return frame;
      expect(waiting).toBe(r.soldiers[0].deathAt !== null);
    }
    throw Error("never dressed");
  };
  try {
    refitSoldier(r, rifleman, rifleman);
    // He fell a rifleman and comes back a spy.
    r.soldiers[0].deathAt = 5;
    expect(change(spy)).toBeGreaterThan(3);
    const plain = r.people[0] as pc.Entity;
    expect(own.getLocalScale().x).toBe(0);
    // In the coat, over some frames, with his own tunic on until then.
    expect(change(coated)).toBeGreaterThan(3);
    const coat = r.people[0] as pc.Entity;
    expect(r.actorKits.get(0)).toMatch(/^german-rifleman-pistol/);
    expect(new Set(made().flat())).toEqual(new Set(r.takenBatches));
    // From then on he only changes from one to the other.
    const times = made().length;
    expect(change(spy)).toBe(1);
    expect(r.people[0]).toBe(plain);
    expect(change(coated)).toBe(1);
    expect(r.people[0]).toBe(coat);
    expect(change(rifleman)).toBe(1);
    expect(r.people[0]).toBe(own);
    expect(own.getLocalScale().x).toBe(1);
    expect(r.soldiers[0].weaponKey).toContain("serviceRifle");
    expect(made()).toHaveLength(times);
    // Made over several frames he is put together as one made at once.
    const once = batched({ ...coated, loadout: "rifleman" }, false);
    try {
      expect(parts(coat)).toEqual(parts(once.r.people[0]));
    } finally {
      once.destroy();
    }
  } finally {
    scene.destroy();
  }
}, 30_000);

// Two players met this on 31 December 2026: the Luger in view, made as its model arrived, while the soldier still held a rifle.
test("a Luger comes into view a frame before the soldier holds his", () => {
  const { app } = modelScene("german").r;
  const bolt = (toggle: boolean) => {
    const b = new pc.Entity("bolt", app);
    if (toggle) b.addChild(new pc.Entity("Luger toggle front link", app));
    return b;
  };
  const view = bolt(true),
    luger = bolt(true),
    lean = () => Math.round(view.children[0].getLocalEulerAngles().x);
  expect(() => leanToggle(view, bolt(false))).not.toThrow();
  expect(lean()).toBe(0);
  luger.children[0].setLocalEulerAngles(-30, 0, 0);
  leanToggle(view, luger);
  expect(lean()).toBe(-30);
  expect(() => leanToggle(bolt(false), luger)).not.toThrow();
});
