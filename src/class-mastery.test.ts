import { expect, it } from "vitest";
import { ammoBoxRules, boxInReach, topUp } from "./ammo-box";
import { fitsKit, masteryIds, masteryOffered, masteryRules, readMasteries, supplyReach, type MasteryId } from "./class-mastery";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { CoopRoom } from "./coop/room";
import { readClientMessage } from "./coop/protocol";
import { DeedWatch } from "./mastery-deeds";
import { addDeeds, isEarned, pickMastery, readMastery } from "./mastery-record";
import { masteryWords } from "./mastery-words";
import type { Loadout } from "./loadouts";
import { rifleGrenadeReady } from "./rifle-grenade";
import { bigChargeExplosionProfile, chargeExplosionProfile } from "./sapper";
import { saveKeys } from "./save-store";
import type { Event } from "./sim-types";
import { Game } from "./simulation";
import { battlefields } from "./battlefields";
import { weaponProfile } from "./weapons";
import { scopeAimTicks } from "./weapon-handling";

const map = battlefields.find((m) => m.id === "railhead")!;
const battle = (kit: Loadout, ...picked: MasteryId[]) => {
  const g = new Game(new WorldCollision(map), true, 9000, 1, undefined, { map, teamSize: 12 }),
    p = g.localPlayer;
  g.selectMasteries(p, picked);
  g.selectLoadout(p, kit);
  return { g, p };
};
const store = (raw?: string) => {
  const kept = new Map<string, string>(raw === undefined ? [] : [[saveKeys.mastery, raw]]);
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
};

it("gives each class what its choice says, and takes what it says", () => {
  const carried = (kit: Loadout, ...picked: MasteryId[]) => {
    const { p } = battle(kit, ...picked);
    return [p.grenades, p.smokes, p.rifleGrenades, Math.round((p.reserve / weaponProfile(p).reserve) * 100)];
  };
  expect(carried("rifleman")).toEqual([4, 1, 3, 100]);
  expect(carried("rifleman", "bomber")).toEqual([7, 1, 0, 100]);
  expect(carried("assault")).toEqual([3, 1, 0, 100]);
  expect(carried("assault", "smokeMan")).toEqual([1, 3, 0, 100]);
  expect(carried("medic", "smokeBearer")).toEqual([0, 3, 0, 50]);
  expect(carried("support", "supplyMan")).toEqual([2, 1, 0, 67]);
  expect(carried("sapper", "bigCharge")).toEqual([1, 1, 0, 100]);
  // Another class's choice does nothing to this one.
  expect(carried("rifleman", "smokeMan", "bigCharge")).toEqual([4, 1, 3, 100]);
});

it("comes with the next life when picked in a battle", () => {
  const { g, p } = battle("rifleman");
  g.step(idle());
  g.selectMasteries(p, ["bomber"]);
  expect(p.mastery).toBeUndefined();
  g.respawn(p);
  expect([p.mastery, p.grenades, p.rifleGrenades]).toEqual(["bomber", 7, 0]);
  Object.assign(p.command, { aim: true });
  expect(rifleGrenadeReady(p, { aim: true, smoke: false })).toBe(false);
});

it("leaves missions and the bots their own kit", () => {
  const { g } = battle("rifleman", "bomber");
  expect(g.players.slice(1).every((q) => !q.mastery)).toBe(true);
  expect(masteryOffered(map)).toBe(true);
  expect(masteryOffered({ ...map, mission: {} } as never)).toBe(false);
});

it("reaches further with the supply man's box and fills nobody past what he carries", () => {
  const { g, p } = battle("support"),
    friend = g.players.find((q) => q.team === p.team && q.id !== p.id && q.loadout === "rifleman")!;
  for (const q of g.players) if (q !== p && q !== friend) q.hp = 0;
  Object.assign(friend, { x: p.x + (ammoBoxRules.reach + supplyReach) / 2, y: p.y, z: p.z });
  expect(boxInReach(g, friend)).toBeUndefined();
  p.mastery = "supplyMan";
  expect(boxInReach(g, friend)).toBe(p);
  Object.assign(friend, { mastery: "bomber", grenades: 7, rifleGrenades: 0, grenadeResupplyAt: 0 });
  expect(topUp(g, friend).grenade).toBe(false);
});

it("brings the light scope up sooner and never kills with a hit to the stomach", () => {
  expect(scopeAimTicks({ mastery: "lightScope" })).toBeLessThan(scopeAimTicks({}));
  const { g, p } = battle("marksman", "lightScope"),
    enemy = g.players.find((q) => q.team !== p.team)!;
  const damage = () =>
    g.projectileDamage(
      { actor: p.id, team: p.team, weapon: p.weapon, weaponId: p.weaponId } as never,
      { x: enemy.x, y: enemy.y + 1, z: enemy.z },
      enemy,
    );
  expect(damage()).toBeLessThan(100);
  p.mastery = undefined;
  expect(damage()).toBeGreaterThanOrEqual(100);
});

it("throws one charge that opens far more", () => {
  const { g, p } = battle("sapper", "bigCharge");
  g.commandOverride = (_, q) => (q === p ? undefined : idle());
  p.pitch = 0.3;
  for (let i = 0; i < 40 && !g.grenades.length; i++) g.step({ ...idle(), pitch: 0.3, yaw: p.yaw, grenade: i === 30 });
  expect(g.grenades[0]).toMatchObject({ kind: "charge", big: true });
  expect(p.grenades).toBe(0);
  while (g.grenades.length) {
    g.step(idle());
    const burst = g.events.find((e) => e.type === "grenadeExplosion");
    if (burst) expect(burst).toMatchObject({ radius: bigChargeExplosionProfile.radius });
  }
  expect(bigChargeExplosionProfile.structuralRadius).toBeGreaterThan(chargeExplosionProfile.structuralRadius);
});

it("reads only known picks, one for each class", () => {
  expect(readMasteries(["bomber", "wizard", 3, "lightScope"])).toEqual(["bomber", "lightScope"]);
  expect(readMasteries("bomber")).toBeUndefined();
  expect(readMasteries(Array(50).fill("bomber"))).toBeUndefined();
  for (const id of masteryIds) expect(masteryWords[id].deed).toBeTruthy();
  expect(fitsKit("lightScope", "periscope")).toBe(false);
});

it("keeps deeds and picks, and gives nothing that is not earned", () => {
  const s = store();
  expect(addDeeds("bomber", 1, s)).toBe(false);
  expect(pickMastery("rifleman", "bomber", s)).toEqual([]);
  expect(addDeeds("bomber", 5, s)).toBe(true);
  expect(addDeeds("bomber", 1, s)).toBe(false);
  expect(readMastery(s).done.bomber).toBe(masteryRules.bomber.need);
  expect(pickMastery("rifleman", "bomber", s)).toEqual(["bomber"]);
  expect(pickMastery("medic", undefined, s)).toEqual(["bomber"]);
  expect(pickMastery("rifleman", undefined, s)).toEqual([]);
  for (const broken of ["", "null", "[]", '{"done":7,"picked":{}}', '{"done":{"bomber":-2,"x":3},"picked":["bomber"]}']) {
    const record = readMastery(store(broken));
    expect(record).toEqual({ done: {}, picked: [] });
    expect(isEarned(record, "bomber")).toBe(false);
  }
});

it("counts a class's own work and nobody else's", () => {
  const { g, p } = battle("rifleman"),
    watch = new DeedWatch(),
    hear = (e: object) => watch.event(g, { id: 1, tick: 1, ...e } as Event, p.id);
  const death = (kind: string, killer: number = p.id) => hear({ type: "death", actor: 15, killer, report: { kind } });
  expect(death("grenade")).toEqual([{ id: "bomber", count: 1 }]);
  expect(death("bullet")).toEqual([]);
  expect(death("grenade", 3)).toEqual([]);
  g.selectLoadout(p, "marksman");
  expect(death("bullet")).toEqual([{ id: "lightScope", count: 1 }]);
  g.selectLoadout(p, "assault");
  p.captures++;
  expect(hear({ type: "capture", sector: "a", team: p.team })).toEqual([{ id: "smokeMan", count: 1 }]);
  expect(hear({ type: "capture", sector: "b", team: p.team })).toEqual([]);
  expect(hear({ type: "resupplied", actor: 4, by: p.id })).toEqual([{ id: "supplyMan", count: 1 }]);
  expect(hear({ type: "resupplied", actor: p.id, by: 4 })).toEqual([]);
  g.selectLoadout(p, "medic");
  expect(hear({ type: "revived", actor: 4, rescuer: p.id })).toEqual([{ id: "smokeBearer", count: 1 }]);
  g.selectLoadout(p, "sapper");
  const broken = (kind: string) => hear({ type: "destruction", actor: p.id, change: { kind, objects: [], breaks: { ids: ["a"] } } });
  expect(broken("grenade")).toEqual([{ id: "bigCharge", count: 1 }]);
  expect(broken("artillery")).toEqual([]);
});

it("reaches an online room with the player's inputs: at once for a life not begun, then with the next", () => {
  const room = new CoopRoom(["rifleman", "marksman"]);
  room.game.commandOverride = () => idle();
  let sequence = 0;
  const p = room.game.players[0];
  const send = (masteries: unknown, now: number) => {
    const message = readClientMessage(JSON.stringify({ type: "input", round: 1, sequence: ++sequence, command: { ...idle(), masteries } }));
    if (message?.type !== "input") throw new Error("refused");
    room.input(0, message, now);
    room.step(now);
  };
  room.step(33);
  send(["bomber"], 66);
  expect([p.masteries, p.mastery, p.grenades]).toEqual([["bomber"], "bomber", 7]);
  send([], 100);
  expect(p.mastery).toBe("bomber");
  room.game.respawn(p);
  expect([p.mastery, p.grenades]).toEqual([undefined, 4]);
  send(["bomber"], 133);
  room.leave(0);
  room.game.respawn(p);
  expect(p.mastery).toBeUndefined();
});
