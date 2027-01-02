import { expect, it } from "vitest";
import { fittingNear } from "./fitting-near";
import { gunKill } from "./gun-kill";
import { battlefields } from "./battlefields";
import { readPicks, type PlayerPick } from "./class-mastery";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { readClientMessage } from "./coop/protocol";
import { CoopRoom } from "./coop/room";
import { soldierSnapshot } from "./coop/soldier-snapshot";
import { addKill, allPicks, nextFitting, pickFitting, readFittings } from "./fitting-record";
import { fittingWords } from "./fitting-words";
import { fittingsFor, gunTypes, pickOf } from "./gun-fittings";
import { callGunner } from "./gunner-turn";
import type { Loadout } from "./loadouts";
import { scopeFov, sightFov } from "./player-view";
import { saveKeys } from "./save-store";
import { Game } from "./simulation";
import { armWith } from "./weapon-drops";
import { scopeAimTicks, updateAimMotion } from "./weapon-handling";
import { weaponProfile } from "./weapons";

const map = battlefields.find((m) => m.id === "railhead")!;
const battle = (kit: Loadout, ...picked: PlayerPick[]) => {
  const g = new Game(new WorldCollision(map), true, 9000, 1, undefined, { map, teamSize: 12 }),
    p = g.localPlayer;
  g.selectMasteries(p, picked);
  g.selectLoadout(p, kit);
  return { g, p };
};
const store = (raw?: string) => {
  const kept = new Map<string, string>(raw === undefined ? [] : [[saveKeys.fittings, raw]]);
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
};

it("loads a big magazine fuller and slower, on his own gun alone", () => {
  const plain = battle("rifleman").p,
    { g, p } = battle("rifleman", "boltAction:bigMagazine");
  expect(p.ammo).toBe(plain.ammo * 2);
  expect(p.reserve).toBe(plain.reserve);
  expect(weaponProfile(p).reloadTicks).toBe(weaponProfile(plain).reloadTicks * 2);
  // Another type of gun's does nothing to this one.
  expect(battle("rifleman", "lightGun:bigMagazine").p.ammo).toBe(plain.ammo);
  // It reloads to all of it.
  p.ammo = 0;
  g.step({ ...idle(), reload: true });
  for (let i = 0; i < 200 && p.reloadAt; i++) g.step(idle());
  expect(p.ammo).toBe(plain.ammo * 2);
  // Laid down, it is the plain gun again, with every round still there.
  const rounds = p.ammo + p.reserve;
  armWith(g, p, { kind: "serviceRifle", id: "Gewehr 98", ammo: 5, reserve: 10, nextShot: 0, lastShotAt: 0 });
  const laid = g.weaponDrops.list.at(-1)!.weapon;
  expect([laid.ammo, laid.ammo + laid.reserve]).toEqual([plain.ammo, rounds]);
  expect([p.fitting, weaponProfile(p).magazine]).toEqual([undefined, 5]);
});

it("runs faster with a sling and aims slower", () => {
  const pace = (...picked: PlayerPick[]) => {
    const { g, p } = battle("rifleman", ...picked);
    g.commandOverride = (_, q) => (q === p ? undefined : idle());
    let most = 0;
    for (let i = 0; i < 40; i++) {
      g.step({ ...idle(), x: 1, yaw: Math.PI / 2, sprint: true });
      most = Math.max(most, Math.hypot(p.vx, p.vz));
    }
    return most;
  };
  expect(pace("boltAction:sling") / pace()).toBeCloseTo(1.07, 2);
  const raise = (...picked: PlayerPick[]) => {
    const { p } = battle("rifleman", ...picked);
    p.command = { ...idle(), aim: true };
    updateAimMotion(p, 10);
    return p.aimMotion!.duration;
  };
  expect([raise(), raise("boltAction:sling")]).toEqual([6, 12]);
  const sniper = battle("marksman", "scopedRifle:sling", "lightScope").p;
  expect(scopeAimTicks(sniper)).toBe(14);
});

it("brings things nearer down the magnifying sight and leaves the scope as it was", () => {
  expect(sightFov(battle("rifleman").p)).toBeCloseTo(50, 5);
  expect(sightFov(battle("rifleman", "boltAction:closeSight").p)).toBeLessThan(36);
  expect(scopeFov(battle("marksman", "boltAction:closeSight").p)).toBe(scopeFov(battle("marksman").p));
});

it("comes with the next life, and never to a bot, a pistol or a mission", () => {
  const { g, p } = battle("rifleman");
  g.step(idle());
  p.lastShotAt = g.tick;
  g.selectMasteries(p, ["boltAction:sling"]);
  expect(p.fitting).toBeUndefined();
  g.respawn(p);
  expect(p.fitting).toBe("sling");
  expect(g.players.slice(1).every((q) => !q.fitting)).toBe(true);
  expect(weaponProfile({ weapon: "pistol", weaponId: "Webley Mk VI", fitting: "bigMagazine", equippedSlot: "sidearm" }).magazine).toBe(6);
  expect(battle("spy", "boltAction:sling").p.fitting).toBeUndefined();
});

it("leaves the aeroplane's gun plain and gives his own back after it", () => {
  const { g, p } = battle("support", "lightGun:bigMagazine");
  const own = p.ammo;
  callGunner(g, p);
  expect([p.fitting, p.ammo]).toEqual([undefined, weaponProfile({ weapon: "machineGun", weaponId: "Lewis Mk I" }).magazine]);
  expect(g.gunners[0].kept).toMatchObject({ fitting: "bigMagazine", ammo: own });
});

it("goes over the wire with the class choices, known ones only", () => {
  expect(readPicks(["boltAction:sling", "lightScope", "boltAction:closeSight", "scopedRifle:closeSight", "x:y"])).toEqual([
    "lightScope",
    "boltAction:closeSight",
  ]);
  const sent = JSON.stringify({ type: "input", round: 1, sequence: 1, command: { ...idle(), masteries: ["lightGun:sling"] } });
  expect(readClientMessage(sent)).toMatchObject({ command: { masteries: ["lightGun:sling"] } });
  const { g, p } = battle("rifleman", "boltAction:sling");
  expect(soldierSnapshot(p, g.tick).fitting).toBe("sling");
});

it("stays on a gun whose soldier goes to another player in mid-life, until he gets a kit of his own", () => {
  const room = new CoopRoom(["rifleman", "rifleman"]),
    { game } = room,
    p = game.players[1];
  game.selectMasteries(p, ["boltAction:bigMagazine"]);
  game.selectLoadout(p, "rifleman");
  game.tick = 100;
  for (const busy of [true, false]) {
    // At a mounted gun he keeps the rifle he has.
    p.mountedGun = busy ? 1 : undefined;
    room.leave(1);
    room.join(1, "rifleman");
    expect(p.fitting).toBe(busy ? "bigMagazine" : undefined);
    expect(p.ammo).toBe(weaponProfile(p).magazine);
  }
});

it("earns each at its number of kills, and keeps kills and picks", () => {
  const s = store();
  const earned = Array.from({ length: 60 }, () => addKill("boltAction", s));
  expect(earned.flatMap((id, i) => (id ? [[id, i + 1]] : []))).toEqual([
    ["sling", 10],
    ["bigMagazine", 25],
    ["closeSight", 50],
  ]);
  expect(nextFitting(readFittings(s), "boltAction")).toBeUndefined();
  pickFitting("boltAction", "closeSight", s);
  pickFitting("boltAction", "sling", s);
  pickFitting("lightGun", "sling", s);
  expect(allPicks(s)).toEqual(["boltAction:sling"]);
  pickFitting("boltAction", undefined, s);
  expect(allPicks(s)).toEqual([]);
  for (const broken of ["", "null", "[]", '{"kills":7,"picked":{}}', '{"kills":{"boltAction":-4,"x":3},"picked":["boltAction:sling"]}'])
    expect(readFittings(store(broken))).toEqual({ kills: {}, picked: [] });
});

it("counts a kill for the gun that made it, in his own hands", () => {
  const { g, p } = battle("rifleman"),
    foe = g.players.find((q) => q.team !== p.team)!;
  let type: ReturnType<typeof gunKill>;
  foe.protectedUntil = 0;
  g.damage(foe, 500, p.id, p.team, { kind: "bullet", weapon: p.weaponId!, zone: "head" });
  for (const e of g.events) type ??= gunKill(g.players, e, p.id);
  expect(type).toBe("boltAction");
  const death = g.events.find((e) => e.type === "death")!;
  expect(gunKill(g.players, death, p.id + 1)).toBeUndefined();
  p.mountedGun = 1;
  expect(gunKill(g.players, death, p.id)).toBeUndefined();
});

it("says what each gives and takes", () => {
  for (const type of gunTypes)
    for (const { id } of fittingsFor(type)) {
      const { gain, cost } = fittingWords(type, id);
      expect(gain && cost, pickOf(type, id)).toBeTruthy();
    }
  expect(fittingWords("lightGun", "bigMagazine").cost).toContain("half again");
});

it("tells on the death card of one that is nearly earned", () => {
  const { g, p } = battle("rifleman");
  const said = (kills: number) => fittingNear(g.map, p, { kills: { boltAction: kills }, picked: [] });
  expect([said(6), said(60)]).toEqual(["", ""]);
  expect(said(9)).toBe("One more kill with a bolt-action rifle and you earn the sling for it.");
  expect(said(22)).toBe("3 more kills with a bolt-action rifle and you earn the big magazine for it.");
});
