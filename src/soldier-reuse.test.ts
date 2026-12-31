import { factions } from "./loadouts";
import { it, expect } from "vitest";
import { Entity } from "playcanvas";
import { Renderer, standInKit } from "./rendering";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import type { Soldier } from "./sim-types";
import { trenchMap } from "./ypres-map";
import { verdunMap } from "./verdun-map";
import { fortVauxMap } from "./fort-vaux-map";
import { zeppelinMap } from "./zeppelin-map";

// The briefing's shader warm-up deploys a stand-in match (src/main.ts), and
// Begin keeps each of its soldiers whose kit the real match deploys again.
it("deploys the same soldier kits in the warm-up stand-in as in the match", () => {
  for (const map of [trenchMap, verdunMap, fortVauxMap, zeppelinMap]) {
    const standIn = new Game(new WorldCollision(map), true, 30, 12345, undefined, { map, humanPlayerIds: [0], ambientArtillery: false });
    standIn.selectLoadout(standIn.players[0], "rifleman");
    for (const [settings, humans] of [
      [{ difficulty: "veteran" }, [0]],
      [{ difficulty: "regular" }, []],
    ] as const) {
      const match = new Game(new WorldCollision(map), true, 14400, 12345, settings, { map, humanPlayerIds: [...humans] });
      match.selectLoadout(match.players[0], "rifleman");
      expect(match.players.map(standInKit), map.id).toEqual(standIn.players.map(standInKit));
    }
  }
});

type Harness = {
  app: { root: Entity };
  camera: Entity;
  map: typeof trenchMap;
  people: Entity[];
  soldiers: { magazine: Entity; gasMask?: Entity; [key: string]: unknown }[];
  cube: Renderer["cube"];
  ray(): number;
  createSoldier(p: Soldier): void;
  reuseSoldier(p: Soldier, root: Entity, rig: Harness["soldiers"][number]): void;
  animateSoldier(p: Soldier, x: number, z: number, dt: number, tick: number): void;
};
function harness() {
  const r = Object.create(Renderer.prototype) as Harness;
  r.app = { root: new Entity("test world") };
  Object.assign(r.app.root, { _enabledInHierarchy: true });
  r.camera = new Entity("test camera");
  r.app.root.addChild(r.camera);
  r.map = trenchMap;
  r.ray = () => 1;
  r.people = [];
  r.soldiers = [];
  r.cube = (name, x, y, z, w, h, d, _color, _solid, parent, rotation = 0) => {
    const e = new Entity(name);
    (parent ?? r.app.root).addChild(e);
    e.setLocalPosition(x, y, z);
    e.setLocalScale(w, h, d);
    e.setLocalEulerAngles(0, 0, rotation);
    return e;
  };
  return r;
}
const pose = (root: Entity) => root.find(() => true).map((e) => [...e.getWorldTransform().data].map((v) => +v.toFixed(5)));

it("poses a reused warm-up soldier exactly like a freshly built one", () => {
  const g = new Game(new WorldCollision(trenchMap), false),
    p = g.players[0];
  Object.assign(p, { vx: 3, vz: 0 });
  // The warm-up soldier: built, run about, masked and posed before Begin.
  const warm = harness();
  warm.createSoldier(p);
  for (let tick = 1; tick < 40; tick++) warm.animateSoldier(p, p.x + tick * 0.1, p.z, 1 / 30, tick);
  warm.soldiers[0].gasMask?.setLocalScale(1, 1, 1);
  warm.soldiers[0].magazine.setLocalScale(0, 0, 0);
  const [root] = warm.people,
    [rig] = warm.soldiers;
  warm.people = [];
  warm.soldiers = [];
  warm.reuseSoldier(p, root, rig);
  expect(warm.people[0]).toBe(root);
  expect(warm.soldiers[0]).not.toBe(rig);

  const fresh = harness();
  fresh.createSoldier(p);
  const { bounds: _a, ...reused } = warm.soldiers[0],
    { bounds: _b, ...built } = fresh.soldiers[0];
  expect(Object.keys(reused).sort()).toEqual(Object.keys(built).sort());
  for (const key of [
    "maskShown",
    "forward",
    "sideways",
    "deathAt",
    "remnantCreated",
    "x",
    "z",
    "phase",
    "motion",
    "sprint",
    "crouch",
    "alive",
  ])
    expect(reused[key], key).toEqual(built[key]);
  Object.assign(p, { vx: 0, vz: 0 });
  for (let tick = 40; tick < 46; tick++) {
    warm.animateSoldier(p, p.x, p.z, 1 / 30, tick);
    fresh.animateSoldier(p, p.x, p.z, 1 / 30, tick);
  }
  expect(pose(root)).toEqual(pose(fresh.people[0]));
});

// A weapon change swaps only the carried weapon (Renderer.swapWeapon): the
// soldier then poses exactly like one built with that weapon from the start.
it("poses a soldier whose weapon was swapped exactly like one built with it", () => {
  const g = new Game(new WorldCollision(trenchMap), false, 3000, 12345, undefined, { map: trenchMap }),
    p = g.players[0];
  const stub = (r: Harness) =>
    Object.assign(r, { app: Object.assign(r.app, { batcher: { generate: () => {} } }), weaponBatches: [7], actorBatches: [3] });
  const swapped = stub(harness()) as unknown as Harness & { swapWeapon(p: Soldier): void };
  swapped.createSoldier(p);
  for (let tick = 1; tick < 20; tick++) swapped.animateSoldier(p, p.x, p.z, 1 / 30, tick);
  const pistol = { ...p, weapon: "pistol" as const, weaponId: undefined };
  swapped.swapWeapon(pistol);
  const fresh = stub(harness());
  fresh.createSoldier(pistol);
  for (let tick = 20; tick < 30; tick++) {
    swapped.animateSoldier(pistol, p.x, p.z, 1 / 30, tick);
    fresh.animateSoldier(pistol, p.x, p.z, 1 / 30, tick);
  }
  // The rifle is set aside (scaled away, tagged) for a swap back.
  const set = (e: Entity) => {
    for (let node: Entity | null = e; node; node = node.parent as Entity | null) if (node.tags?.has("spare-weapon")) return true;
    return false;
  };
  const named = (root: Entity) =>
    root
      .find((e) => !set(e as Entity))
      .map((e) => `${e.name} ${pose(e as Entity)[0]}`)
      .sort();
  expect(named(swapped.people[0])).toEqual(named(fresh.people[0]));
  const rig = swapped.soldiers[0] as Record<string, unknown>;
  expect(swapped.people[0].findByName("pistol grip")).toBeTruthy();
  expect(swapped.people[0].find((e) => e.name === "rifle" && !set(e as Entity))).toEqual([]);
  expect((rig.rifle as Entity).parent).toBeTruthy();

  // Swapping back takes the rifle up again without regenerating the batch,
  // and the soldier still poses like one built with the rifle.
  let generated = 0;
  (swapped.app as unknown as { batcher: { generate(): void } }).batcher.generate = () => generated++;
  swapped.swapWeapon(p);
  expect(generated).toBe(0);
  const rifleFresh = stub(harness());
  rifleFresh.createSoldier(p);
  for (let tick = 30; tick < 40; tick++) {
    swapped.animateSoldier(p, p.x, p.z, 1 / 30, tick);
    rifleFresh.animateSoldier(p, p.x, p.z, 1 / 30, tick);
  }
  expect(named(swapped.people[0])).toEqual(named(rifleFresh.people[0]));
  expect(swapped.people[0].find((e) => e.name === "pistol grip" && !set(e as Entity))).toEqual([]);
});

// The sidearm is built with the soldier and set aside: the first draw of the
// pistol takes it up without regenerating the weapon batch.
it("draws a sidearm built in advance exactly like one built with the soldier", () => {
  const g = new Game(new WorldCollision(verdunMap), true, 30, 12345, undefined, {
      map: verdunMap,
      humanPlayerIds: [],
      ambientArtillery: false,
    }),
    p = { ...g.players.find((s) => s.weapon !== "pistol")!, id: 0 };
  let generated = 0;
  const stub = (r: Harness) =>
    Object.assign(r, {
      app: Object.assign(r.app, { batcher: { generate: () => generated++ } }),
      weaponBatches: [7],
      actorBatches: [3],
      batchGroup: 3,
      // Another soldier is the human's, whose own weapon parts stay separate.
      activeGame: { localPlayerId: 1 },
    });
  expect(p.weapon).not.toBe("pistol");
  const swapped = stub(harness()) as unknown as Harness & { swapWeapon(p: Soldier): void };
  swapped.createSoldier(p);
  for (let tick = 1; tick < 20; tick++) swapped.animateSoldier(p, p.x, p.z, 1 / 30, tick);
  const pistol = { ...p, weapon: "pistol" as const, weaponId: factions[p.faction!].pistol };
  swapped.swapWeapon(pistol);
  expect(generated).toBe(0);
  const fresh = stub(harness());
  fresh.createSoldier(pistol);
  for (let tick = 20; tick < 30; tick++) {
    swapped.animateSoldier(pistol, p.x, p.z, 1 / 30, tick);
    fresh.animateSoldier(pistol, p.x, p.z, 1 / 30, tick);
  }
  const kept = (e: Entity) => {
    for (let node: Entity | null = e; node; node = node.parent as Entity | null) if (node.tags?.has("spare-weapon")) return false;
    return true;
  };
  const named = (root: Entity) =>
    root
      .find((e) => kept(e as Entity))
      .map((e) => `${e.name} ${pose(e as Entity)[0]}`)
      .sort();
  expect(named(swapped.people[0])).toEqual(named(fresh.people[0]));
  expect(swapped.people[0].find((e) => e.name === "rifle" && kept(e as Entity))).toEqual([]);
});
